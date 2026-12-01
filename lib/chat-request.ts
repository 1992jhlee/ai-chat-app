import { chatError } from "@/lib/chat-errors"
import type { ChatError, ChatMcpServer, ChatTurn } from "@/lib/chat-types"

const MAX_MESSAGES = 40
const MAX_MESSAGE_CHARS = 16_000
const MAX_TOTAL_CHARS = 100_000
const MAX_SERVERS = 30

const invalidRequest = chatError(
  "BAD_REQUEST",
  "요청 형식이 올바르지 않습니다. 다시 시도해 주세요.",
)

const tooLong = chatError(
  "BAD_REQUEST",
  "대화가 너무 깁니다. 새 대화를 시작한 뒤 다시 시도해 주세요.",
)

export function parseChatRequest(
  body: unknown,
):
  | { ok: true; messages: ChatTurn[]; servers: ChatMcpServer[] }
  | { ok: false; error: ChatError } {
  if (!isRecord(body) || !Array.isArray(body.messages)) {
    return { ok: false, error: invalidRequest }
  }

  const servers = readServers(body.servers)
  if (!servers) return { ok: false, error: invalidRequest }

  if (body.messages.length === 0) {
    return { ok: false, error: invalidRequest }
  }

  if (body.messages.length > MAX_MESSAGES) {
    return { ok: false, error: tooLong }
  }

  const messages: ChatTurn[] = []
  let total = 0

  for (const item of body.messages) {
    const turn = readTurn(item)
    if (!turn) return { ok: false, error: invalidRequest }
    if (turn.content.length > MAX_MESSAGE_CHARS) {
      return { ok: false, error: tooLong }
    }

    const previous = messages[messages.length - 1]
    if (previous && previous.role === turn.role) {
      return { ok: false, error: invalidRequest }
    }

    total += turn.content.length
    if (total > MAX_TOTAL_CHARS) return { ok: false, error: tooLong }
    messages.push(turn)
  }

  const first = messages[0]
  const last = messages[messages.length - 1]
  if (first?.role !== "user" || last?.role !== "user") {
    return { ok: false, error: invalidRequest }
  }

  return { ok: true, messages, servers }
}

function readServers(value: unknown): ChatMcpServer[] | null {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_SERVERS) return null

  const servers: ChatMcpServer[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") {
      return null
    }
    const id = item.id.trim()
    const name = item.name.trim().slice(0, 200)
    if (!/^[0-9a-f-]{8,80}$/i.test(id) || !name) return null
    if (seen.has(id)) continue
    seen.add(id)
    servers.push({ id, name })
  }
  return servers
}

function readTurn(value: unknown): ChatTurn | null {
  if (!isRecord(value)) return null
  if (value.role !== "user" && value.role !== "assistant") return null
  if (typeof value.content !== "string") return null

  const content = value.content.trim()
  if (!content) return null

  return { role: value.role, content }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
