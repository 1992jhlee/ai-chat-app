import type { Content, FunctionCall, Part } from "@google/genai"

import type { ChatMcpServer, ChatStreamEvent, ChatToolCall, ChatTurn } from "@/lib/chat-types"
import { geminiErrorStatus, openGeminiStream, openModelStream, toContents } from "@/lib/gemini"
import { bindMcpTools, runBoundTool } from "@/lib/mcp-chat"

const toolInstruction =
  "연결된 MCP 도구가 질문에 필요하면 호출하세요. 도구 결과를 바탕으로 사용자에게 한국어로 최종 답을 작성하세요. 도구가 필요 없으면 바로 답하세요."

const maxToolRounds = 4

export async function* streamMcpChat(
  messages: ChatTurn[],
  servers: ChatMcpServer[],
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const bound = await bindMcpTools(servers)
  if (bound.declarations.length === 0) {
    yield {
      type: "notice",
      message: "연결된 MCP 서버가 없어 도구 없이 답합니다.",
    }
    yield* plainText(messages, signal)
    return
  }

  let contents = toContents(messages)
  let noticeSent = false
  let model: string | undefined
  const tools = [{ functionDeclarations: bound.declarations }]

  for (let round = 0; round < maxToolRounds + 1; round += 1) {
    if (signal.aborted) return
    const useTools = round < maxToolRounds
    let opened: Awaited<ReturnType<typeof openModelStream>>
    try {
      opened = await openModelStream(contents, signal, {
        systemInstruction: toolInstruction,
        ...(useTools ? { tools } : {}),
        ...(model ? { model } : {}),
      })
    } catch (error) {
      if (round === 0 && useTools && geminiErrorStatus(error) === 400) {
        yield {
          type: "notice",
          message: "MCP 도구를 모델에 넘기지 못했습니다. 도구 없이 답합니다.",
        }
        yield* plainText(messages, signal)
        return
      }
      throw error
    }

    model = opened.model
    if (opened.notice && !noticeSent) {
      noticeSent = true
      yield { type: "notice", message: opened.notice }
    }

    const turn = yield* readModelTurn(opened.chunks, signal)
    if (signal.aborted || turn.calls.length === 0 || !useTools) return

    const responses = yield* toolEvents(turn.calls, bound.byName, signal)
    if (signal.aborted) return
    contents = [
      ...contents,
      {
        role: "model",
        parts:
          turn.parts.length > 0
            ? turn.parts
            : turn.calls.map((call) => ({ functionCall: call })),
      },
      { role: "user", parts: responses },
    ]
  }
}

async function* plainText(
  messages: ChatTurn[],
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const opened = await openGeminiStream(messages, signal)
  if (opened.notice) yield { type: "notice", message: opened.notice }
  for await (const text of opened.chunks) {
    if (signal.aborted) return
    yield { type: "delta", text }
  }
}

async function* readModelTurn(
  chunks: AsyncGenerator<{ candidates?: { content?: Content }[] }>,
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent, { calls: FunctionCall[]; parts: Part[] }> {
  const calls: FunctionCall[] = []
  const parts: Part[] = []
  const seen = new Set<string>()

  for await (const chunk of chunks) {
    if (signal.aborted) return { calls, parts }
    for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
      if (part.functionCall?.name) {
        const key = `${part.functionCall.id ?? ""}:${part.functionCall.name}:${JSON.stringify(part.functionCall.args ?? {})}`
        if (seen.has(key)) continue
        seen.add(key)
        calls.push(part.functionCall)
        parts.push(part)
        continue
      }
      parts.push(part)
      if (part.thought || typeof part.text !== "string" || !part.text) continue
      yield { type: "delta", text: part.text }
    }
  }

  return { calls, parts }
}

async function* toolEvents(
  calls: FunctionCall[],
  byName: Awaited<ReturnType<typeof bindMcpTools>>["byName"],
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent, Part[]> {
  const parts: Part[] = []
  for (const call of calls) {
    if (signal.aborted) return parts
    const name = call.name ?? ""
    const args = clipArgs(isRecord(call.args) ? call.args : {})
    const tool = byName.get(name)
    const id = crypto.randomUUID()
    const base: ChatToolCall = {
      id,
      name: tool?.toolName ?? name,
      serverName: tool?.serverName ?? "",
      arguments: args,
      status: "running",
    }
    yield { type: "tool", call: base }
    const executed = tool
      ? await runBoundTool(tool, isRecord(call.args) ? call.args : {})
      : {
          isError: true,
          result: "",
          modelOutput: "요청한 도구를 찾지 못했습니다.",
          images: [] as string[],
          error: "요청한 도구를 찾지 못했습니다.",
        }
    yield {
      type: "tool",
      call: {
        ...base,
        status: executed.isError ? "error" : "done",
        result: executed.result || undefined,
        error: executed.error,
        images: executed.images.length > 0 ? executed.images : undefined,
      },
    }
    parts.push({
      functionResponse: {
        id: call.id,
        name,
        response: executed.isError
          ? { error: executed.modelOutput }
          : { output: executed.modelOutput },
      },
    })
  }
  return parts
}

function clipArgs(args: Record<string, unknown>) {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(args).slice(0, 32)) {
    const text = typeof value === "string" ? value : JSON.stringify(value) ?? ""
    next[key] = text.length > 800 ? `${text.slice(0, 800)}…` : value
  }
  return next
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
