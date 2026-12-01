import { mcpFailure, mcpJson } from "@/lib/mcp-errors"
import { hasValidAccessToken } from "@/lib/require-user"
import {
  parseConnectBody,
  parseDisconnectBody,
} from "@/lib/mcp-request"
import { connectSession, disconnectSession } from "@/lib/mcp-sessions"

export const maxDuration = 60

const LOGIN_REQUIRED = "로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요."

export async function POST(request: Request) {
  if (!(await hasValidAccessToken(request))) {
    return mcpJson({ message: LOGIN_REQUIRED }, 401)
  }

  let input: ReturnType<typeof parseConnectBody>
  try {
    input = parseConnectBody(await request.json())
  } catch (error) {
    return mcpFailure(error)
  }

  try {
    const catalog = await connectSession(input)
    if (request.signal.aborted) {
      await disconnectSession(input.id)
      return new Response(null, { status: 499 })
    }
    return mcpJson(catalog)
  } catch (error) {
    await disconnectSession(input.id)
    if (request.signal.aborted) return new Response(null, { status: 499 })
    return mcpFailure(error)
  }
}

export async function DELETE(request: Request) {
  if (!(await hasValidAccessToken(request))) {
    return mcpJson({ message: LOGIN_REQUIRED }, 401)
  }

  try {
    const ids = parseDisconnectBody(await request.json())
    await Promise.all(ids.map((id) => disconnectSession(id)))
    return mcpJson({ ok: true })
  } catch (error) {
    return mcpFailure(error)
  }
}
