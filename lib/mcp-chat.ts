import type { FunctionDeclaration } from "@google/genai"

import { imageSource, type InspectorImage } from "@/lib/inspector-result"
import { McpRequestError } from "@/lib/mcp-errors"
import { invokeSession, listSessionTools } from "@/lib/mcp-sessions"
import type { ChatMcpServer } from "@/lib/chat-types"

const maxTools = 64
const modelOutputLimit = 12_000
const cardResultLimit = 1_500

export type BoundMcpTool = {
  declarationName: string
  serverId: string
  serverName: string
  toolName: string
}

export async function bindMcpTools(servers: ChatMcpServer[]) {
  const declarations: FunctionDeclaration[] = []
  const byName = new Map<string, BoundMcpTool>()

  for (const server of servers) {
    if (declarations.length >= maxTools) break
    const tools = await listSessionTools(server.id)
    if (!tools) continue

    for (const tool of tools) {
      if (declarations.length >= maxTools) break
      const declarationName = uniqueName(server.id, tool.name, byName)
      const parameters = cleanSchema(tool.inputSchema)
      byName.set(declarationName, {
        declarationName,
        serverId: server.id,
        serverName: server.name,
        toolName: tool.name,
      })
      declarations.push({
        name: declarationName,
        description: describeTool(server.name, tool.name, tool.description || tool.title),
        ...(parameters ? { parametersJsonSchema: parameters } : {}),
      })
    }
  }

  return { declarations, byName }
}

export async function runBoundTool(
  tool: BoundMcpTool,
  args: Record<string, unknown>,
) {
  try {
    const outcome = await invokeSession({
      id: tool.serverId,
      kind: "tools",
      name: tool.toolName,
      arguments: args,
    })
    const output = modelText(outcome.result, outcome.images)
    return {
      isError: outcome.isError,
      result: output.slice(0, cardResultLimit),
      modelOutput: output.slice(0, modelOutputLimit),
      images: outcome.images
        .map((image) => imageSource(image))
        .filter((src): src is string => src !== null)
        .slice(0, 2),
      error: outcome.isError ? output.slice(0, 500) : undefined,
    }
  } catch (error) {
    const message =
      error instanceof McpRequestError
        ? error.message
        : "도구를 실행하지 못했습니다."
    return {
      isError: true,
      result: "",
      modelOutput: message,
      images: [] as string[],
      error: message,
    }
  }
}

function describeTool(serverName: string, toolName: string, summary: string | undefined) {
  const detail = summary?.trim() || toolName
  return `MCP 서버 ${serverName}의 도구 ${toolName}. ${detail}`.slice(0, 1024)
}

function uniqueName(serverId: string, toolName: string, used: Map<string, BoundMcpTool>) {
  const base = toolName.replace(/[^a-zA-Z0-9_.:-]/g, "_").replace(/^[^A-Za-z_]+/, "") || "tool"
  const suffix = serverId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6) || "srv"
  let name = `${base}_${suffix}`.slice(0, 128)
  if (!/^[A-Za-z_]/.test(name)) name = `t_${name}`.slice(0, 128)
  let count = 2
  while (used.has(name)) {
    name = `${base}_${suffix}_${count}`.slice(0, 128)
    count += 1
  }
  return name
}

function cleanSchema(schema: unknown, depth = 0): Record<string, unknown> | undefined {
  if (depth > 6 || !isRecord(schema)) return undefined
  const declared = Array.isArray(schema.type)
    ? schema.type.find((item) => item !== "null")
    : schema.type
  const type = typeof declared === "string" ? declared : undefined
  const next: Record<string, unknown> = {}
  if (type) next.type = type
  if (typeof schema.description === "string" && schema.description.trim()) {
    next.description = schema.description.trim().slice(0, 300)
  }
  if (Array.isArray(schema.enum)) {
    const values = schema.enum
      .filter((item) => ["string", "number", "boolean"].includes(typeof item))
      .slice(0, 32)
    if (values.length > 0) next.enum = values
  }

  if (isRecord(schema.properties)) {
    const properties: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(schema.properties)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
      const child = cleanSchema(value, depth + 1)
      if (child) properties[key] = child
    }
    next.type = "object"
    next.properties = properties
    if (Array.isArray(schema.required)) {
      next.required = schema.required.filter(
        (name): name is string => typeof name === "string" && name in properties,
      )
    }
  } else if (schema.items !== undefined && (type === "array" || type === undefined)) {
    const items = cleanSchema(schema.items, depth + 1)
    if (!items) return undefined
    next.type = "array"
    next.items = items
  }

  return typeof next.type === "string" ? next : undefined
}

function modelText(result: unknown, images: InspectorImage[]) {
  const lines: string[] = []
  const text = textFrom(result)
  if (text) lines.push(text)
  if (isRecord(result) && result.structuredContent !== undefined) {
    const json = JSON.stringify(result.structuredContent)
    if (json && json !== text) lines.push(json)
  }
  if (images.length > 0) lines.push(`이미지 ${images.length}개가 생성되었습니다.`)
  if (lines.length === 0) {
    const json = JSON.stringify(result)
    if (json) lines.push(json)
  }
  return lines.join("\n")
}

function textFrom(result: unknown) {
  if (!isRecord(result) || !Array.isArray(result.content)) return ""
  return result.content
    .map((item) =>
      isRecord(item) && item.type === "text" && typeof item.text === "string" ? item.text : "",
    )
    .filter(Boolean)
    .join("\n")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
