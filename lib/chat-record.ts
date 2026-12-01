import type { StoredLibrary, StoredSession } from "@/lib/chat-db"
import type { ChatMessage } from "@/lib/chat-types"

const MAX_SESSIONS = 30
const MAX_MESSAGES = 40

export function parseLibrary(raw: string | null): StoredLibrary | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.sessions)) return null
    const sessions = parsed.sessions
      .filter(isStoredSession)
      .map(normalizeSession)
      .slice(0, MAX_SESSIONS)
    if (sessions.length === 0) return null
    const activeId =
      typeof parsed.activeId === "string" &&
      sessions.some((session) => session.id === parsed.activeId)
        ? parsed.activeId
        : sessions[0].id
    return { activeId, sessions }
  } catch {
    return null
  }
}

export function parseMessageList(raw: string | null): ChatMessage[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.messages)) return []
    return parsed.messages
      .filter(isChatMessage)
      .map(normalizeMessage)
      .slice(-MAX_MESSAGES)
  } catch {
    return []
  }
}

export function isStoredSession(value: unknown): value is StoredSession {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    Array.isArray(value.messages) &&
    value.messages.every(isChatMessage)
  )
}

export function normalizeSession(session: StoredSession): StoredSession {
  return { ...session, messages: session.messages.map(normalizeMessage) }
}

function normalizeMessage(message: ChatMessage): ChatMessage {
  const tools = normalizeTools(message.tools)
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    ...(message.notice ? { notice: message.notice } : {}),
    ...(tools ? { tools } : {}),
  }
}

function normalizeTools(value: ChatMessage["tools"]) {
  if (!Array.isArray(value)) return undefined
  const tools = value.flatMap((tool) => {
    if (!tool || typeof tool !== "object") return []
    if (typeof tool.id !== "string" || typeof tool.name !== "string") return []
    if (typeof tool.serverName !== "string" || !isRecord(tool.arguments)) return []
    const status = tool.status === "done" || tool.status === "error" ? tool.status : "error"
    return [
      {
        id: tool.id,
        name: tool.name,
        serverName: tool.serverName,
        arguments: tool.arguments,
        status,
        ...(typeof tool.result === "string" ? { result: tool.result } : {}),
        ...(status === "error"
          ? {
              error:
                tool.status === "running"
                  ? "도구 실행이 끝나기 전에 대화가 중단되었습니다."
                  : typeof tool.error === "string"
                    ? tool.error
                    : "도구를 실행하지 못했습니다.",
            }
          : {}),
      },
    ]
  })
  return tools.length > 0 ? tools : undefined
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    (value.role === "user" || value.role === "assistant") &&
    typeof value.content === "string"
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
