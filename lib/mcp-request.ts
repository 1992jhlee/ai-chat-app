import { McpRequestError } from "@/lib/mcp-errors"

export type McpConnectInput =
  | {
      id: string
      transport: "stdio"
      command: string
      args: string[]
      env: Record<string, string>
    }
  | {
      id: string
      transport: "http"
      url: string
      headers: Record<string, string>
    }

export type McpInvokeInput =
  | {
      id: string
      kind: "tools"
      name: string
      arguments: Record<string, unknown>
    }
  | { id: string; kind: "resources"; uri: string }
  | {
      id: string
      kind: "prompts"
      name: string
      arguments: Record<string, string>
    }

export function parseConnectBody(value: unknown): McpConnectInput {
  if (!isRecord(value)) fail("요청 형식이 올바르지 않습니다.")
  const id = readId(value.id)
  const transport = value.transport
  if (transport === "stdio") {
    const command = readText(value.command, "명령을 입력하세요.")
    return {
      id,
      transport,
      command,
      args: readArgs(value.args),
      env: readPairs(value.env, "env"),
    }
  }
  if (transport === "http") {
    const url = readText(value.url, "URL을 입력하세요.")
    if (!isHttpUrl(url)) fail("URL은 http 또는 https로 시작해야 합니다.")
    return {
      id,
      transport,
      url,
      headers: readPairs(value.headers, "headers"),
    }
  }
  fail("지원하지 않는 전송 방식입니다.")
}

export function parseDisconnectBody(value: unknown) {
  if (!isRecord(value)) fail("요청 형식이 올바르지 않습니다.")
  if (Array.isArray(value.ids)) {
    return value.ids.map((id) => readId(id))
  }
  return [readId(value.id)]
}

export function parseInvokeBody(value: unknown): McpInvokeInput {
  if (!isRecord(value)) fail("요청 형식이 올바르지 않습니다.")
  const id = readId(value.id)
  if (value.kind === "tools") {
    return {
      id,
      kind: "tools",
      name: readText(value.name, "도구 이름이 없습니다."),
      arguments: readObject(value.arguments),
    }
  }
  if (value.kind === "resources") {
    return {
      id,
      kind: "resources",
      uri: readText(value.uri, "URI를 입력하세요."),
    }
  }
  if (value.kind === "prompts") {
    return {
      id,
      kind: "prompts",
      name: readText(value.name, "프롬프트 이름이 없습니다."),
      arguments: readStringRecord(value.arguments),
    }
  }
  fail("지원하지 않는 요청입니다.")
}

function readId(value: unknown) {
  if (typeof value !== "string" || !/^[0-9a-f-]{8,80}$/i.test(value)) {
    fail("서버를 찾을 수 없습니다.")
  }
  return value
}

function readText(value: unknown, message: string) {
  if (typeof value !== "string") fail(message)
  const text = value.trim()
  if (!text || /[\r\n]/.test(text)) fail(message)
  if (text.length > 4000) fail("입력이 너무 깁니다.")
  return text
}

function readArgs(value: unknown) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 64) {
    fail("인수는 문자열 배열이어야 합니다.")
  }
  return value.map((item) => {
    if (typeof item !== "string" || item.length > 4000) {
      fail("인수는 문자열 배열이어야 합니다.")
    }
    return item
  })
}

function readPairs(value: unknown, field: string) {
  if (value === undefined) return {}
  if (!isRecord(value)) fail(`${field}는 객체여야 합니다.`)
  const entries = Object.entries(value)
  if (entries.length > 50) fail(`${field} 항목이 너무 많습니다.`)
  const record: Record<string, string> = {}
  for (const [key, entry] of entries) {
    const name = key.trim()
    if (!name || /[\r\n]/.test(name)) continue
    if (typeof entry !== "string" || /[\r\n]/.test(entry) || entry.length > 8000) {
      fail(`${field} 값은 문자열이어야 합니다.`)
    }
    record[name] = entry
  }
  return record
}

function readObject(value: unknown) {
  if (value === undefined) return {}
  if (!isRecord(value)) fail("인수는 JSON 객체여야 합니다.")
  return value
}

function readStringRecord(value: unknown) {
  const record = readObject(value)
  const result: Record<string, string> = {}
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === "string") result[key] = entry
    else if (typeof entry === "number" || typeof entry === "boolean") {
      result[key] = String(entry)
    } else fail("프롬프트 인수는 문자열이어야 합니다.")
  }
  return result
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

function fail(message: string): never {
  throw new McpRequestError(message, 400)
}
