export class GeminiConfigError extends Error {
  readonly code: "UNAUTHORIZED" | "BAD_REQUEST"

  constructor(code: "UNAUTHORIZED" | "BAD_REQUEST") {
    super(code)
    this.name = "GeminiConfigError"
    this.code = code
  }
}

export function readModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || process.env.LLM_MODEL?.trim() || ""
}

export function readGeminiConfig(): { apiKey: string; model: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? ""
  const model = readModelName()

  if (!apiKey) throw new GeminiConfigError("UNAUTHORIZED")
  if (!model) throw new GeminiConfigError("BAD_REQUEST")

  return { apiKey, model }
}
