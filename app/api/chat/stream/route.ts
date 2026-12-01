import { chatError } from "@/lib/chat-errors"
import { hasValidAccessToken } from "@/lib/require-user"
import { parseChatRequest } from "@/lib/chat-request"
import { streamMcpChat } from "@/lib/chat-mcp-stream"
import {
  geminiErrorStatus,
  mapGeminiFailure,
  openGeminiStream,
} from "@/lib/gemini"
import type { ChatStreamEvent } from "@/lib/chat-types"

export const maxDuration = 60

const NO_STORE = { "Cache-Control": "no-store" }

export async function POST(request: Request) {
  if (!(await hasValidAccessToken(request))) {
    return Response.json(
      chatError(
        "UNAUTHORIZED",
        "로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요.",
      ),
      { status: 401, headers: NO_STORE },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json(
      chatError(
        "BAD_REQUEST",
        "요청 형식이 올바르지 않습니다. 다시 시도해 주세요.",
      ),
      { status: 400, headers: NO_STORE },
    )
  }

  const parsed = parseChatRequest(body)
  if (!parsed.ok) {
    return Response.json(parsed.error, { status: 400, headers: NO_STORE })
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false

      const send = (event: ChatStreamEvent) => {
        if (closed) return
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        )
      }

      const close = () => {
        if (closed) return
        closed = true
        controller.close()
      }

      try {
        const events =
          parsed.servers.length > 0
            ? streamMcpChat(parsed.messages, parsed.servers, request.signal)
            : plainEvents(parsed.messages, request.signal)

        let emitted = false
        for await (const event of events) {
          if (request.signal.aborted) break
          if (event.type === "delta" && event.text) emitted = true
          send(event)
        }

        if (request.signal.aborted) {
          close()
          return
        }

        if (!emitted) {
          send({
            type: "error",
            ...chatError(
              "UNKNOWN",
              "응답이 비어 있습니다. 다시 시도해 주세요.",
            ),
          })
        } else {
          send({ type: "done" })
        }
        close()
      } catch (error) {
        if (request.signal.aborted || isAbortError(error)) {
          close()
          return
        }

        const mapped = mapGeminiFailure(error)
        console.error("[chat] request failed", {
          code: mapped.code,
          status: geminiErrorStatus(error) ?? null,
        })
        send({ type: "error", ...mapped })
        close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}

async function* plainEvents(messages: Parameters<typeof openGeminiStream>[0], signal: AbortSignal) {
  const opened = await openGeminiStream(messages, signal)
  if (opened.notice) yield { type: "notice" as const, message: opened.notice }
  for await (const text of opened.chunks) {
    if (signal.aborted) return
    yield { type: "delta" as const, text }
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError"
}
