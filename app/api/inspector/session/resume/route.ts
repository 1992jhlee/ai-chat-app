import { mcpFailure, mcpJson } from "@/lib/mcp-errors"
import { hasValidAccessToken } from "@/lib/require-user"
import { parseDisconnectBody } from "@/lib/mcp-request"
import { resumeSession } from "@/lib/mcp-sessions"

export const maxDuration = 60

export async function POST(request: Request) {
  if (!(await hasValidAccessToken(request))) {
    return mcpJson(
      { message: "로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요." },
      401,
    )
  }

  try {
    const ids = parseDisconnectBody(await request.json())
    const sessions = []
    for (const id of ids) {
      const catalog = await resumeSession(id)
      if (catalog) sessions.push({ id, catalog })
    }
    return mcpJson({ sessions })
  } catch (error) {
    return mcpFailure(error)
  }
}
