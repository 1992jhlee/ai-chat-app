import { authJsonHeaders } from "@/lib/auth-header"
import type { InspectorImage } from "@/lib/inspector-result"
import type { InspectorCatalog, InspectorServer } from "@/lib/inspector-types"
import { toMcpConnectBody } from "@/lib/inspector-config"

export class InspectorApiError extends Error {}

export async function connectInspector(
  server: InspectorServer,
  signal?: AbortSignal,
) {
  return readJson<InspectorCatalog>(
    await fetch("/api/inspector/session", {
      method: "POST",
      headers: await authJsonHeaders(),
      body: JSON.stringify(toMcpConnectBody(server)),
      signal,
    }),
  )
}

export async function resumeInspector(ids: string[], signal?: AbortSignal) {
  if (ids.length === 0) return []
  const body = await readJson<{ sessions: { id: string; catalog: InspectorCatalog }[] }>(
    await fetch("/api/inspector/session/resume", {
      method: "POST",
      headers: await authJsonHeaders(),
      body: JSON.stringify({ ids }),
      signal,
    }),
  )
  return body.sessions
}

export async function disconnectInspector(ids: string[]) {
  if (ids.length === 0) return
  try {
    await fetch("/api/inspector/session", {
      method: "DELETE",
      headers: await authJsonHeaders(),
      body: JSON.stringify({ ids }),
      keepalive: true,
    })
  } catch {
    return
  }
}

export async function invokeInspector(
  id: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
) {
  return readJson<{ isError: boolean; result: unknown; images?: InspectorImage[] }>(
    await fetch("/api/inspector/invoke", {
      method: "POST",
      headers: await authJsonHeaders(),
      body: JSON.stringify({ id, ...body }),
      signal,
    }),
  )
}

async function readJson<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.message === "string"
        ? body.message
        : "MCP 서버와 통신하지 못했습니다. 다시 시도해 주세요."
    throw new InspectorApiError(message)
  }
  return body as T
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
