import type { ChatError, ChatErrorCode } from "@/lib/chat-types"

export const chatErrorMessages: Record<ChatErrorCode, string> = {
  UNAUTHORIZED:
    "API 키가 올바르지 않거나 설정되지 않았습니다. .env.local의 GEMINI_API_KEY를 확인한 뒤 다시 시도해 주세요.",
  FORBIDDEN:
    "이 모델에 접근할 수 없습니다. GEMINI_MODEL 설정을 확인한 뒤 다시 시도해 주세요.",
  RATE_LIMIT: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  UPSTREAM: "Gemini 서버에 문제가 있습니다. 잠시 후 다시 시도해 주세요.",
  BAD_REQUEST:
    "요청을 처리하지 못했습니다. 입력 내용을 확인한 뒤 다시 시도해 주세요.",
  NETWORK: "연결에 실패했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.",
  UNKNOWN: "응답을 받지 못했습니다. 다시 시도해 주세요.",
}

export function chatError(
  code: ChatErrorCode,
  message = chatErrorMessages[code],
): ChatError {
  return { code, message }
}

export function isChatError(value: unknown): value is ChatError {
  if (!value || typeof value !== "object") return false
  const record = value as { code?: unknown; message?: unknown }
  return (
    typeof record.code === "string" &&
    typeof record.message === "string" &&
    Object.prototype.hasOwnProperty.call(chatErrorMessages, record.code)
  )
}
