export type InspectorTransport = "stdio" | "http"

export type InspectorConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error"

export type InspectorTab = "tools" | "resources" | "prompts"

export type KeyValuePair = {
  id: string
  key: string
  value: string
}

export type InspectorServerDraft = {
  name: string
  transport: InspectorTransport
  command: string
  argsText: string
  env: KeyValuePair[]
  url: string
  headers: KeyValuePair[]
}

export type InspectorFieldKind =
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "enum"
  | "list"
  | "json"

export type InspectorField = {
  name: string
  label: string
  description: string
  required: boolean
  kind: InspectorFieldKind
  options?: string[]
  valueType?: "string" | "number"
  itemKind?: "string" | "number"
  defaultValue?: string
}

export type InspectorArgumentForm =
  | { mode: "none" }
  | { mode: "uri"; value: string }
  | { mode: "json" }
  | { mode: "fields"; fields: InspectorField[]; template?: string }

export type InspectorCapability = {
  id: string
  name: string
  description: string
  meta: string
  form: InspectorArgumentForm
}

export type InspectorCatalog = {
  tools: InspectorCapability[]
  resources: InspectorCapability[]
  prompts: InspectorCapability[]
}

export type InspectorServer = InspectorServerDraft & {
  id: string
  status: InspectorConnectionStatus
  error: string | null
  catalog: InspectorCatalog
}

export type InspectorRunState = {
  status: "idle" | "running" | "done" | "error"
  targetId: string | null
  output: string
  images: string[]
  error: string | null
}

export function emptyCatalog(): InspectorCatalog {
  return { tools: [], resources: [], prompts: [] }
}
