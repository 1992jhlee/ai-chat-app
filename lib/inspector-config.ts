import type {
  InspectorServer,
  InspectorServerDraft,
  InspectorTransport,
  KeyValuePair,
} from "@/lib/inspector-types"

type Parsed =
  | { ok: true; servers: InspectorServerDraft[] }
  | { ok: false; error: string }

export function emptyDraft(): InspectorServerDraft {
  return {
    name: "",
    transport: "stdio",
    command: "",
    argsText: "",
    env: [],
    url: "",
    headers: [],
  }
}

export function draftFromServer(server: InspectorServer): InspectorServerDraft {
  return {
    name: server.name,
    transport: server.transport,
    command: server.command,
    argsText: server.argsText,
    env: server.env.map((pair) => ({ ...pair })),
    url: server.url,
    headers: server.headers.map((pair) => ({ ...pair })),
  }
}

export function transportLabel(transport: InspectorTransport) {
  return transport === "stdio" ? "STDIO" : "Streamable HTTP"
}

export function endpointText(server: InspectorServerDraft) {
  if (server.transport === "stdio") {
    const args = splitArgs(server.argsText)
    return [server.command.trim(), ...args].filter(Boolean).join(" ")
  }
  return server.url.trim()
}

export function validateDraft(
  draft: InspectorServerDraft,
  servers: Pick<InspectorServer, "id" | "name">[],
  editingId: string | null,
) {
  const name = draft.name.trim()
  if (!name) return "이름을 입력하세요."
  const duplicate = servers.some(
    (server) => server.id !== editingId && server.name === name,
  )
  if (duplicate) return "같은 이름의 서버가 있습니다."

  if (draft.transport === "stdio") {
    if (!draft.command.trim()) return "명령을 입력하세요."
    return null
  }

  const url = draft.url.trim()
  if (!url) return "URL을 입력하세요."
  if (!isHttpUrl(url)) return "URL은 http 또는 https로 시작해야 합니다."
  return null
}

export function toMcpConnectBody(server: InspectorServer) {
  if (server.transport === "stdio") {
    return {
      id: server.id,
      transport: "stdio" as const,
      command: server.command.trim(),
      args: splitArgs(server.argsText),
      env: pairsToRecord(server.env),
    }
  }

  return {
    id: server.id,
    transport: "http" as const,
    url: server.url.trim(),
    headers: pairsToRecord(server.headers),
  }
}

export function exportMcpConfig(servers: InspectorServer[]) {
  const mcpServers: Record<string, Record<string, unknown>> = {}

  for (const server of servers) {
    if (server.transport === "stdio") {
      const entry: Record<string, unknown> = {
        type: "stdio",
        command: server.command.trim(),
      }
      const args = splitArgs(server.argsText)
      if (args.length > 0) entry.args = args
      const env = pairsToRecord(server.env)
      if (Object.keys(env).length > 0) entry.env = env
      mcpServers[server.name.trim()] = entry
      continue
    }

    const entry: Record<string, unknown> = {
      type: "http",
      url: server.url.trim(),
    }
    const headers = pairsToRecord(server.headers)
    if (Object.keys(headers).length > 0) entry.headers = headers
    mcpServers[server.name.trim()] = entry
  }

  return JSON.stringify({ mcpServers }, null, 2)
}

export function parseMcpConfig(raw: string): Parsed {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ""))
  } catch {
    return { ok: false, error: "JSON 형식이 아닙니다." }
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: "설정은 JSON 객체여야 합니다." }
  }

  const source = "mcpServers" in parsed ? parsed.mcpServers : parsed
  if (!isRecord(source)) {
    return { ok: false, error: "mcpServers 객체가 필요합니다." }
  }

  const names = Object.keys(source)
  if (names.length === 0) {
    return { ok: false, error: "가져올 서버가 없습니다." }
  }

  const servers: InspectorServerDraft[] = []
  for (const name of names) {
    const result = parseServer(name, source[name])
    if (!result.ok) return result
    servers.push(result.server)
  }

  return { ok: true, servers }
}

function parseServer(
  name: string,
  entry: unknown,
): { ok: true; server: InspectorServerDraft } | { ok: false; error: string } {
  const label = name.trim()
  if (!label) return { ok: false, error: "서버 이름이 비어 있습니다." }
  if (!isRecord(entry)) {
    return { ok: false, error: `${label} 설정이 객체가 아닙니다.` }
  }

  const transport = readTransport(entry)
  if (!transport.ok) return { ok: false, error: `${label}: ${transport.error}` }

  if (transport.value === "stdio") {
    const command = readString(entry.command)
    if (!command) {
      return { ok: false, error: `${label}: STDIO 서버에는 command가 필요합니다.` }
    }
    const args = readArgs(entry.args)
    if (!args.ok) return { ok: false, error: `${label}: ${args.error}` }
    const env = readPairs(entry.env, "env")
    if (!env.ok) return { ok: false, error: `${label}: ${env.error}` }
    return {
      ok: true,
      server: {
        name: label,
        transport: "stdio",
        command,
        argsText: args.value.join("\n"),
        env: env.value,
        url: "",
        headers: [],
      },
    }
  }

  const url = readString(entry.url)
  if (!url) {
    return {
      ok: false,
      error: `${label}: Streamable HTTP 서버에는 url이 필요합니다.`,
    }
  }
  if (!isHttpUrl(url)) {
    return {
      ok: false,
      error: `${label}: URL은 http 또는 https로 시작해야 합니다.`,
    }
  }
  const headers = readPairs(entry.headers, "headers")
  if (!headers.ok) return { ok: false, error: `${label}: ${headers.error}` }
  return {
    ok: true,
    server: {
      name: label,
      transport: "http",
      command: "",
      argsText: "",
      env: [],
      url,
      headers: headers.value,
    },
  }
}

function readTransport(
  entry: Record<string, unknown>,
): { ok: true; value: InspectorTransport } | { ok: false; error: string } {
  const raw = readString(entry.type) || readString(entry.transport)
  if (raw) {
    const value = raw.toLowerCase()
    if (value === "stdio") return { ok: true, value: "stdio" }
    if (
      value === "http" ||
      value === "streamable-http" ||
      value === "streamable_http" ||
      value === "streamablehttp"
    ) {
      return { ok: true, value: "http" }
    }
    if (value === "sse" || value === "http+sse") {
      return {
        ok: false,
        error: "SSE는 지원하지 않습니다. STDIO 또는 Streamable HTTP만 가져올 수 있습니다.",
      }
    }
    return { ok: false, error: "지원하지 않는 전송 방식입니다." }
  }

  const hasCommand = Boolean(readString(entry.command))
  const hasUrl = Boolean(readString(entry.url))
  if (hasCommand && !hasUrl) return { ok: true, value: "stdio" }
  if (hasUrl && !hasCommand) return { ok: true, value: "http" }
  if (hasCommand && hasUrl) {
    return { ok: false, error: "command와 url이 함께 있으면 type이 필요합니다." }
  }
  return { ok: false, error: "command 또는 url이 필요합니다." }
}

function readArgs(
  value: unknown,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: [] }
  if (typeof value === "string") {
    return { ok: true, value: splitArgs(value) }
  }
  if (!Array.isArray(value)) {
    return { ok: false, error: "args는 문자열 배열이어야 합니다." }
  }
  const args: string[] = []
  for (const item of value) {
    if (typeof item === "string" || typeof item === "number") {
      const text = String(item).trim()
      if (text) args.push(text)
      continue
    }
    return { ok: false, error: "args는 문자열 배열이어야 합니다." }
  }
  return { ok: true, value: args }
}

function readPairs(
  value: unknown,
  field: string,
): { ok: true; value: KeyValuePair[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: [] }
  if (!isRecord(value)) {
    return { ok: false, error: `${field}는 객체여야 합니다.` }
  }
  const pairs: KeyValuePair[] = []
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string" && typeof entry !== "number") {
      return { ok: false, error: `${field} 값은 문자열이어야 합니다.` }
    }
    const name = key.trim()
    if (!name) continue
    pairs.push({ id: crypto.randomUUID(), key: name, value: String(entry) })
  }
  return { ok: true, value: pairs }
}

function pairsToRecord(pairs: KeyValuePair[]) {
  const record: Record<string, string> = {}
  for (const pair of pairs) {
    const key = pair.key.trim()
    if (!key) continue
    record[key] = pair.value
  }
  return record
}

function splitArgs(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function readString(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
