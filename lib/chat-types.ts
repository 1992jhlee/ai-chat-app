export const CHAT_ERROR_CODES = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "RATE_LIMIT",
  "UPSTREAM",
  "BAD_REQUEST",
  "NETWORK",
  "UNKNOWN",
] as const

export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number]

export type ChatRole = "user" | "assistant"

export type ChatStatus = "idle" | "streaming"

export type ChatMcpServer = {
  id: string
  name: string
}

export type ChatToolCall = {
  id: string
  name: string
  serverName: string
  arguments: Record<string, unknown>
  status: "running" | "done" | "error"
  result?: string
  error?: string
  images?: string[]
}

export type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  notice?: string
  tools?: ChatToolCall[]
}

export type ChatTurn = {
  role: ChatRole
  content: string
}

export type ChatSessionSummary = {
  id: string
  title: string
  updatedAt: string
}

export type ChatError = {
  code: ChatErrorCode
  message: string
}

export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "notice"; message: string }
  | { type: "tool"; call: ChatToolCall }
  | { type: "done" }
  | ({ type: "error" } & ChatError)
