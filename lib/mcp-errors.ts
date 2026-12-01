export class McpRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function mcpJson(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}

export function annotateMcpError(error: unknown, stderr: string) {
  const detail = redact(stderr).trim()
  if (detail && typeof error === "object" && error !== null) {
    Object.defineProperty(error, "mcpStderr", { value: detail })
  }
  return error
}

export function mcpFailure(error: unknown) {
  if (error instanceof McpRequestError) {
    const detail = readStderr(error)
    const message = detail ? `${error.message}\n${detail}` : error.message
    return mcpJson({ message }, error.status)
  }
  const mapped = classify(error)
  const detail = readStderr(error)
  const message = detail ? `${mapped.message}\n${detail}` : mapped.message
  return mcpJson({ message }, mapped.status)
}

function classify(error: unknown) {
  if (isHttpError(error)) {
    if (error.status === 401) {
      return {
        status: 401,
        message: "인증에 실패했습니다. 헤더를 확인한 뒤 다시 시도해 주세요.",
      }
    }
    if (error.status === 403) {
      return {
        status: 403,
        message: "서버가 요청을 거부했습니다. 권한을 확인한 뒤 다시 시도해 주세요.",
      }
    }
    if (error.status === 429) {
      return {
        status: 429,
        message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
      }
    }
    if (error.status >= 500) {
      return {
        status: 502,
        message: "MCP 서버에 문제가 있습니다. 잠시 후 다시 시도해 주세요.",
      }
    }
  }

  const text = error instanceof Error ? error.message : ""
  if (/ENOENT/i.test(text)) {
    return {
      status: 400,
      message:
        "명령을 실행하지 못했습니다. 명령과 인수를 확인한 뒤 다시 시도해 주세요.",
    }
  }
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|network/i.test(text)) {
    return {
      status: 502,
      message:
        "서버에 연결하지 못했습니다. URL과 네트워크를 확인한 뒤 다시 시도해 주세요.",
    }
  }
  if (/not connected|connection closed|AbortError/i.test(text)) {
    return {
      status: 409,
      message: "서버에 연결되어 있지 않습니다. 다시 연결해 주세요.",
    }
  }

  return {
    status: 502,
    message: "MCP 서버와 통신하지 못했습니다. 다시 시도해 주세요.",
  }
}

function readStderr(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "mcpStderr" in error &&
    typeof error.mcpStderr === "string"
  ) {
    return error.mcpStderr
  }
  return ""
}

function isHttpError(error: unknown): error is { status: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  )
}

function redact(value: string) {
  return value
    .replace(/bearer\s+\S+/gi, "bearer [redacted]")
    .replace(
      /(api[_-]?key|token|secret|password|authorization)\s*[:=]\s*\S+/gi,
      "$1=[redacted]",
    )
    .slice(0, 400)
}
