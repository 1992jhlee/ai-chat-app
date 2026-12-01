import {
  ApiError,
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type GenerateContentResponse,
  type Tool,
} from "@google/genai"

import { chatError } from "@/lib/chat-errors"
import { GeminiConfigError, readGeminiConfig } from "@/lib/gemini-config"
import type { ChatError, ChatTurn } from "@/lib/chat-types"

const FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"]

const CANDIDATE_TIMEOUT_MS = 8_000

const busyRetry = {
  attempts: 1,
  httpStatusCodes: [429, 500, 502, 503, 504],
}

export type GeminiStream = {
  notice?: string
  chunks: AsyncGenerator<string>
}

export type ModelRequest = {
  tools?: Tool[]
  systemInstruction?: string
  model?: string
}

export async function openGeminiStream(
  messages: ChatTurn[],
  signal: AbortSignal,
): Promise<GeminiStream> {
  const opened = await openModelStream(toContents(messages), signal)
  return { notice: opened.notice, chunks: readText(opened.chunks) }
}

export function toContents(messages: ChatTurn[]): Content[] {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }))
}

export async function openModelStream(
  contents: Content[],
  signal: AbortSignal,
  request?: ModelRequest,
) {
  const { apiKey, model } = readGeminiConfig()
  const ai = new GoogleGenAI({ apiKey })
  const candidates = request?.model
    ? [request.model]
    : [model, ...FALLBACK_MODELS.filter((item) => item !== model)]
  let lastError: unknown

  for (const candidate of candidates) {
    try {
      const response = await startCandidate(ai, candidate, contents, signal, request)
      return {
        model: candidate,
        notice:
          candidate === model
            ? undefined
            : `선택한 모델이 혼잡해 ${candidate}로 답합니다.`,
        chunks: response,
      }
    } catch (error) {
      if (signal.aborted || isAbortError(error)) throw error
      lastError = error
      if (!isBusy(error)) throw error
    }
  }

  throw lastError
}

class ModelBusyError extends Error {
  constructor() {
    super("model busy")
    this.name = "ModelBusyError"
  }
}

async function startCandidate(
  ai: GoogleGenAI,
  model: string,
  contents: Content[],
  signal: AbortSignal,
  request?: ModelRequest,
) {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, request?.tools?.length ? 20_000 : CANDIDATE_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal.addEventListener("abort", onAbort)

  try {
    return await startStream(ai, model, contents, controller.signal, request)
  } catch (error) {
    if (signal.aborted) throw error
    if (timedOut) throw new ModelBusyError()
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener("abort", onAbort)
  }
}

async function startStream(
  ai: GoogleGenAI,
  model: string,
  contents: Content[],
  signal: AbortSignal,
  request?: ModelRequest,
) {
  try {
    return await ai.models.generateContentStream({
      model,
      contents,
      config: streamConfig(signal, request, ThinkingLevel.LOW),
    })
  } catch (error) {
    if (signal.aborted || !isUnsupportedThinkingLevel(error)) throw error
    return ai.models.generateContentStream({
      model,
      contents,
      config: streamConfig(signal, request),
    })
  }
}

function streamConfig(
  signal: AbortSignal,
  request?: ModelRequest,
  thinkingLevel?: ThinkingLevel,
) {
  return {
    abortSignal: signal,
    httpOptions: { retryOptions: busyRetry },
    ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
    ...(request?.systemInstruction ? { systemInstruction: request.systemInstruction } : {}),
    ...(request?.tools?.length
      ? {
          tools: request.tools,
          toolConfig: {
            functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO },
          },
        }
      : {}),
  }
}

function isUnsupportedThinkingLevel(error: unknown): boolean {
  return (
    geminiErrorStatus(error) === 400 &&
    error instanceof Error &&
    error.message.includes("Thinking level")
  )
}

function isBusy(error: unknown): boolean {
  if (error instanceof ModelBusyError) return true
  const status = geminiErrorStatus(error)
  return (
    status === 404 ||
    status === 408 ||
    status === 429 ||
    (status !== undefined && status >= 500)
  )
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError"
}

export function mapGeminiFailure(error: unknown): ChatError {
  if (error instanceof GeminiConfigError) {
    if (error.code === "BAD_REQUEST") {
      return chatError(
        "BAD_REQUEST",
        "모델이 설정되지 않았습니다. .env.local의 GEMINI_MODEL을 확인한 뒤 다시 시도해 주세요.",
      )
    }
    return chatError("UNAUTHORIZED")
  }

  if (error instanceof TypeError) return chatError("NETWORK")

  const status = geminiErrorStatus(error)
  if (status === 404) {
    return chatError(
      "BAD_REQUEST",
      "모델을 찾지 못했습니다. GEMINI_MODEL 설정을 확인한 뒤 다시 시도해 주세요.",
    )
  }
  if (status === 401) return chatError("UNAUTHORIZED")
  if (status === 403) return chatError("FORBIDDEN")
  if (status === 429) return chatError("RATE_LIMIT")
  if (status === 503) {
    return chatError(
      "UPSTREAM",
      "선택한 모델의 요청이 많습니다. 잠시 후 다시 시도해 주세요.",
    )
  }
  if (status === 400) return chatError("BAD_REQUEST")
  if (status !== undefined && (status >= 500 || status === 408)) {
    return chatError("UPSTREAM")
  }
  if (status !== undefined && status >= 400) return chatError("BAD_REQUEST")
  return chatError("UNKNOWN")
}

export function geminiErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) return error.status
  if (typeof error !== "object" || error === null) return undefined

  const record = error as { name?: unknown; status?: unknown }
  if (record.name === "ApiError" && typeof record.status === "number") {
    return record.status
  }
  return undefined
}

async function* readText(
  response: AsyncGenerator<GenerateContentResponse>,
): AsyncGenerator<string> {
  for await (const chunk of response) {
    const text = textFromChunk(chunk)
    if (text) yield text
  }
}

function textFromChunk(chunk: GenerateContentResponse): string {
  const parts = chunk.candidates?.[0]?.content?.parts ?? []
  let text = ""

  for (const part of parts) {
    if (part.thought) continue
    if (typeof part.text === "string") text += part.text
  }

  return text
}
