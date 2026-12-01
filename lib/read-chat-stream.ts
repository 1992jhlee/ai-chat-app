import { authJsonHeaders } from "@/lib/auth-header"
import { chatError, isChatError } from "@/lib/chat-errors"
import type {
  ChatError,
  ChatMcpServer,
  ChatStreamEvent,
  ChatToolCall,
  ChatTurn,
} from "@/lib/chat-types"

export async function readChatStream(
  messages: ChatTurn[],
  servers: ChatMcpServer[],
  signal: AbortSignal,
  onDelta: (text: string) => void,
  onNotice?: (message: string) => void,
  onTool?: (call: ChatToolCall) => void,
): Promise<void> {
  let response: Response
  try {
    const headers = await authJsonHeaders()
    response = await fetch("/api/chat/stream", {
      method: "POST",
      headers,
      body: JSON.stringify({ messages, servers }),
      signal,
      cache: "no-store",
    })
  } catch (error) {
    if (signal.aborted || isAbortError(error)) throw error
    if (error instanceof Error && error.message.includes("로그인")) {
      throw chatError("UNAUTHORIZED", error.message)
    }
    throw chatError("NETWORK")
  }

  if (!response.ok) throw await errorFromResponse(response)
  if (!response.body) throw chatError("NETWORK")

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  while (true) {
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch (error) {
      if (signal.aborted || isAbortError(error)) throw error
      throw chatError("NETWORK")
    }

    if (chunk.done) return

    buffer += decoder.decode(chunk.value, { stream: true })
    const parts = buffer.split("\n\n")
    buffer = parts.pop() ?? ""

    for (const part of parts) {
      const event = parseSseData(part)
      if (!event) continue
      if (event.type === "delta" && event.text) onDelta(event.text)
      if (event.type === "notice") onNotice?.(event.message)
      if (event.type === "tool") onTool?.(event.call)
      if (event.type === "error") {
        throw chatError(event.code, event.message)
      }
      if (event.type === "done") return
    }
  }
}

async function errorFromResponse(response: Response): Promise<ChatError> {
  try {
    const body: unknown = await response.json()
    if (isChatError(body)) return body
  } catch {
    // The body is not the unified error payload.
  }

  if (response.status === 401) return chatError("UNAUTHORIZED")
  if (response.status === 403) return chatError("FORBIDDEN")
  if (response.status === 429) return chatError("RATE_LIMIT")
  if (response.status >= 500) return chatError("UPSTREAM")
  if (response.status >= 400) return chatError("BAD_REQUEST")
  return chatError("UNKNOWN")
}

function parseSseData(block: string): ChatStreamEvent | null {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")

  if (!data) return null

  try {
    const parsed: unknown = JSON.parse(data)
    if (!isRecord(parsed) || typeof parsed.type !== "string") return null

    if (parsed.type === "delta" && typeof parsed.text === "string") {
      return { type: "delta", text: parsed.text }
    }
    if (parsed.type === "notice" && typeof parsed.message === "string") {
      return { type: "notice", message: parsed.message }
    }
    if (parsed.type === "tool") {
      const call = readToolCall(parsed.call)
      if (call) return { type: "tool", call }
    }
    if (parsed.type === "done") return { type: "done" }
    if (parsed.type === "error" && isChatError(parsed)) {
      return { type: "error", code: parsed.code, message: parsed.message }
    }
    return null
  } catch {
    return null
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError"
}

function readToolCall(value: unknown): ChatToolCall | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== "string" || typeof value.name !== "string") return null
  if (typeof value.serverName !== "string") return null
  if (value.status !== "running" && value.status !== "done" && value.status !== "error") {
    return null
  }
  if (!isRecord(value.arguments)) return null
  const images = Array.isArray(value.images)
    ? value.images.filter(
        (item): item is string =>
          typeof item === "string" && item.startsWith("data:image/"),
      )
    : undefined
  return {
    id: value.id,
    name: value.name,
    serverName: value.serverName,
    arguments: value.arguments,
    status: value.status,
    ...(typeof value.result === "string" ? { result: value.result } : {}),
    ...(typeof value.error === "string" ? { error: value.error } : {}),
    ...(images && images.length > 0 ? { images } : {}),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
