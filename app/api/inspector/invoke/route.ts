import { mcpFailure, mcpJson } from "@/lib/mcp-errors"
import { hasValidAccessToken } from "@/lib/require-user"
import { parseInvokeBody } from "@/lib/mcp-request"
import { disconnectSession, invokeSession } from "@/lib/mcp-sessions"

export const maxDuration = 60

export async function POST(request: Request) {
  if (!(await hasValidAccessToken(request))) {
    return mcpJson(
      { message: "로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요." },
      401,
    )
  }

  let input: ReturnType<typeof parseInvokeBody>
  try {
    input = parseInvokeBody(await request.json())
  } catch (error) {
    return mcpFailure(error)
  }

  try {
    return mcpJson(await invokeSession(input))
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (/not connected|connection closed/i.test(message)) {
      await disconnectSession(input.id)
    }
    return mcpFailure(error)
  }
}
