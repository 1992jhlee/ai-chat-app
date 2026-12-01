import { mcpFailure, mcpJson } from "@/lib/mcp-errors"
import { parseDisconnectBody } from "@/lib/mcp-request"
import { resumeSession } from "@/lib/mcp-sessions"

export const maxDuration = 60

export async function POST(request: Request) {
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
