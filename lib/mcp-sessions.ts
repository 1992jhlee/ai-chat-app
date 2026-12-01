import { existsSync } from "node:fs"
import { delimiter, join } from "node:path"

import {
  Client,
  StreamableHTTPClientTransport,
  type Prompt,
  type Resource,
  type ResourceTemplateType,
  type Tool,
} from "@modelcontextprotocol/client"
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio"

import {
  fieldsFromPromptArguments,
  fieldsFromTemplate,
  formFromToolSchema,
} from "@/lib/inspector-arguments"
import { presentMcpResult } from "@/lib/inspector-result"
import type { InspectorCapability, InspectorCatalog } from "@/lib/inspector-types"
import { annotateMcpError, McpRequestError } from "@/lib/mcp-errors"
import type { McpConnectInput, McpInvokeInput } from "@/lib/mcp-request"

type Session = {
  client: Client
  stderr: () => string
}

const storeKey = Symbol.for("ai-chat-app.mcp-sessions")

function sessions() {
  const target = globalThis as typeof globalThis & {
    [storeKey]?: Map<string, Session>
  }
  if (!target[storeKey]) target[storeKey] = new Map()
  return target[storeKey]
}

export async function connectSession(input: McpConnectInput) {
  await disconnectSession(input.id)
  const client = new Client({ name: "ai-chat-app", version: "0.1.0" })
  const opened = openTransport(input)
  const session: Session = { client, stderr: opened.stderr }
  try {
    await client.connect(opened.transport)
    sessions().set(input.id, session)
    return await loadCatalog(client)
  } catch (error) {
    sessions().delete(input.id)
    await opened.transport.close().catch(() => undefined)
    const detail = opened.stderr()
    if (input.transport === "stdio" && isClosed(error)) {
      throw annotateMcpError(
        new McpRequestError(
          "명령을 실행하지 못했습니다. 명령과 인수를 확인한 뒤 다시 시도해 주세요.",
          400,
        ),
        detail,
      )
    }
    throw annotateMcpError(error, detail)
  }
}

export async function disconnectSession(id: string) {
  const session = sessions().get(id)
  if (!session) return
  sessions().delete(id)
  await session.client.close().catch(() => undefined)
}

export async function resumeSession(id: string) {
  const session = sessions().get(id)
  if (!session) return null
  try {
    return await loadCatalog(session.client)
  } catch (error) {
    if (isClosed(error)) {
      await disconnectSession(id)
      return null
    }
    throw error
  }
}

export async function listSessionTools(id: string) {
  const session = sessions().get(id)
  if (!session) return null
  try {
    return (await session.client.listTools()).tools
  } catch (error) {
    if (isClosed(error)) await disconnectSession(id)
    return null
  }
}

export async function invokeSession(input: McpInvokeInput) {
  const session = sessions().get(input.id)
  if (!session) {
    throw new McpRequestError(
      "서버에 연결되어 있지 않습니다. 다시 연결해 주세요.",
      409,
    )
  }

  try {
    if (input.kind === "tools") {
      const result = await session.client.callTool({
        name: input.name,
        arguments: input.arguments,
      })
      return { isError: result.isError === true, ...limitResult(result) }
    }
    if (input.kind === "resources") {
      const result = await session.client.readResource({ uri: input.uri })
      return { isError: false, ...limitResult(result) }
    }
    const result = await session.client.getPrompt({
      name: input.name,
      arguments: input.arguments,
    })
    return { isError: false, ...limitResult(result) }
  } catch (error) {
    if (isClosed(error)) await disconnectSession(input.id)
    throw error
  }
}

async function loadCatalog(client: Client): Promise<InspectorCatalog> {
  const [tools, resources, templates, prompts] = await Promise.all([
    readList(() => client.listTools()),
    readList(() => client.listResources()),
    readList(() => client.listResourceTemplates()),
    readList(() => client.listPrompts()),
  ])
  const lists = [tools, resources, templates, prompts]
  const failure = lists.find((list) => !list.ok)
  if (failure && !failure.ok && lists.every((list) => !list.ok)) throw failure.error

  return {
    tools: tools.ok ? tools.value.tools.map(mapTool) : [],
    resources: [
      ...(resources.ok ? resources.value.resources.map(mapResource) : []),
      ...(templates.ok ? templates.value.resourceTemplates.map(mapTemplate) : []),
    ],
    prompts: prompts.ok ? prompts.value.prompts.map(mapPrompt) : [],
  }
}

async function readList<T>(load: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await load() }
  } catch (error) {
    return { ok: false, error }
  }
}

function mapTool(tool: Tool): InspectorCapability {
  return {
    id: `tool:${tool.name}`,
    name: tool.name,
    description: described(tool.title, tool.description),
    meta: tool.title && tool.title !== tool.name ? tool.title : "",
    form: formFromToolSchema(tool.inputSchema),
  }
}

function mapResource(resource: Resource): InspectorCapability {
  const mime = resource.mimeType ? ` (${resource.mimeType})` : ""
  return {
    id: `resource:${resource.uri}`,
    name: resource.name,
    description: `${resource.description ?? ""}${mime}`.trim(),
    meta: resource.uri,
    form: { mode: "uri", value: resource.uri },
  }
}

function mapTemplate(template: ResourceTemplateType): InspectorCapability {
  const fields = fieldsFromTemplate(template.uriTemplate)
  return {
    id: `template:${template.name}:${template.uriTemplate}`,
    name: template.name,
    description: template.description ?? "주소에 들어갈 값을 입력하세요.",
    meta: template.uriTemplate,
    form:
      fields.length > 0
        ? { mode: "fields", fields, template: template.uriTemplate }
        : { mode: "uri", value: template.uriTemplate },
  }
}

function mapPrompt(prompt: Prompt): InspectorCapability {
  const args = prompt.arguments ?? []
  return {
    id: `prompt:${prompt.name}`,
    name: prompt.name,
    description: described(prompt.title, prompt.description),
    meta: args.map((arg) => arg.name).join(", "),
    form:
      args.length > 0
        ? { mode: "fields", fields: fieldsFromPromptArguments(args) }
        : { mode: "none" },
  }
}

function described(title: string | undefined, description: string | undefined) {
  return description || title || ""
}

function openTransport(input: McpConnectInput) {
  if (input.transport === "stdio") {
    const transport = new StdioClientTransport({
      command: resolveCommand(input.command),
      args: input.args,
      env: input.env,
      stderr: "pipe",
    })
    return { transport, stderr: collectStderr(transport) }
  }

  const transport = new StreamableHTTPClientTransport(new URL(input.url), {
    requestInit: { headers: input.headers },
  })
  return { transport, stderr: () => "" }
}

function collectStderr(transport: StdioClientTransport) {
  const chunks: Buffer[] = []
  let size = 0
  const stream = transport.stderr
  stream?.on("data", (chunk: Buffer | string) => {
    if (size > 4000) return
    const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk
    chunks.push(buffer)
    size += buffer.length
  })
  return () => decodeOutput(Buffer.concat(chunks))
}

function decodeOutput(buffer: Buffer) {
  if (buffer.length === 0) return ""
  const utf8 = buffer.toString("utf8")
  if (!utf8.includes("\uFFFD")) return utf8
  try {
    return new TextDecoder("euc-kr").decode(buffer)
  } catch {
    return utf8
  }
}

function resolveCommand(command: string) {
  if (process.platform !== "win32") return command
  if (/[\\/]/.test(command) || /\.[^./\\]+$/.test(command)) return command
  const extensions = (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD")
    .split(";")
    .filter(Boolean)
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue
    for (const ext of extensions) {
      const candidate = join(dir, `${command}${ext}`)
      if (existsSync(candidate)) return candidate
    }
  }
  return command
}

function limitResult(result: unknown) {
  const presented = presentMcpResult(result)
  const text = JSON.stringify(presented.result)
  if (!text || text.length <= 200_000) return presented
  return {
    result: {
      truncated: true,
      preview: `${text.slice(0, 200_000)}…`,
    },
    images: presented.images,
  }
}

function isClosed(error: unknown) {
  const text = error instanceof Error ? error.message : ""
  return /not connected|connection closed/i.test(text)
}
