import { mcpFailure, mcpJson } from "@/lib/mcp-errors"
import { parseInvokeBody } from "@/lib/mcp-request"
import { disconnectSession, invokeSession } from "@/lib/mcp-sessions"

export const maxDuration = 60

export async function POST(request: Request) {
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
