import type {
  InspectorArgumentForm,
  InspectorField,
} from "@/lib/inspector-types"

const fieldLimit = 32

export function formFromToolSchema(schema: unknown): InspectorArgumentForm {
  const fields = fieldsFromSchema(schema)
  if (fields === null) return { mode: "json" }
  if (fields.length === 0) return { mode: "none" }
  return { mode: "fields", fields }
}

export function fieldsFromPromptArguments(
  args: readonly {
    name: string
    description?: string
    required?: boolean
  }[],
): InspectorField[] {
  return args
    .filter((arg) => arg.name.trim().length > 0)
    .map((arg) => ({
      name: arg.name,
      label: arg.name,
      description: arg.description ?? "",
      required: arg.required === true,
      kind: "string",
    }))
}

export function fieldsFromTemplate(template: string): InspectorField[] {
  const names = [
    ...template.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g),
  ].map((match) => match[1] ?? "")
  return [...new Set(names.filter(Boolean))].map((name) => ({
    name,
    label: name,
    description: "",
    required: true,
    kind: "string",
  }))
}

export function initialArgumentValues(form: InspectorArgumentForm) {
  if (form.mode === "uri") return { uri: form.value }
  if (form.mode === "json") return { json: "" }
  if (form.mode !== "fields") return {}
  return Object.fromEntries(
    form.fields.map((field) => [
      field.name,
      field.kind === "boolean"
        ? field.defaultValue === "true"
          ? "true"
          : "false"
        : (field.defaultValue ?? ""),
    ]),
  )
}

export function previewTemplate(
  template: string,
  values: Record<string, string>,
) {
  return template.replace(
    /\{([A-Za-z_][A-Za-z0-9_]*)\}/g,
    (token, name: string) => {
      const text = (values[name] ?? "").trim()
      return text ? encodeURIComponent(text) : token
    },
  )
}

export function buildArguments(
  form: InspectorArgumentForm,
  values: Record<string, string>,
):
  | { ok: true; value: string }
  | { ok: false; errors: Record<string, string> } {
  if (form.mode === "none") return { ok: true, value: "" }
  if (form.mode === "uri") {
    const uri = (values.uri ?? "").trim()
    if (!uri) return { ok: false, errors: { uri: "URI를 입력하세요." } }
    return { ok: true, value: uri }
  }
  if (form.mode === "json") return parseJsonObject(values.json ?? "")
  if (form.template) return buildTemplate(form.template, form.fields, values)

  const built = buildObject(form.fields, values)
  if (!built.ok) return built
  return { ok: true, value: JSON.stringify(built.value) }
}

function fieldsFromSchema(schema: unknown): InspectorField[] | null {
  if (!isRecord(schema) || schema.type !== "object") return null
  if (schema.properties === undefined) return []
  if (!isRecord(schema.properties)) return null
  const entries = Object.entries(schema.properties)
  if (entries.length > fieldLimit) return null
  const required = Array.isArray(schema.required)
    ? schema.required.filter((item): item is string => typeof item === "string")
    : []
  return entries.map(([name, property]) =>
    fieldFromProperty(name, property, required.includes(name)),
  )
}

function fieldFromProperty(
  name: string,
  property: unknown,
  required: boolean,
): InspectorField {
  if (!isRecord(property)) {
    return { name, label: name, description: "", required, kind: "json" }
  }
  const label =
    typeof property.title === "string" && property.title.trim()
      ? property.title.trim()
      : name
  const description =
    typeof property.description === "string" ? property.description : ""
  const field = withDefault(
    { name, label, description, required, kind: "json" },
    property.default,
  )
  const options = enumOptions(property.enum)
  if (options && options.length > 0) {
    const valueType =
      property.type === "number" || property.type === "integer"
        ? "number"
        : "string"
    return { ...field, kind: "enum", options, valueType }
  }
  if (property.type === "string") return { ...field, kind: "string" }
  if (property.type === "number") return { ...field, kind: "number" }
  if (property.type === "integer") return { ...field, kind: "integer" }
  if (property.type === "boolean") return { ...field, kind: "boolean" }
  if (property.type === "array" && isRecord(property.items)) {
    if (property.items.type === "string") {
      return { ...field, kind: "list", itemKind: "string" }
    }
    if (
      property.items.type === "number" ||
      property.items.type === "integer"
    ) {
      return { ...field, kind: "list", itemKind: "number" }
    }
  }
  return field
}

function withDefault(field: InspectorField, value: unknown): InspectorField {
  const fallback = scalarDefault(value)
  return fallback === undefined ? field : { ...field, defaultValue: fallback }
}

function scalarDefault(value: unknown) {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value)
  }
  if (
    Array.isArray(value) &&
    value.every((item) => typeof item === "string" || typeof item === "number")
  ) {
    return value.map(String).join("\n")
  }
  return undefined
}

function enumOptions(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null
  if (
    !value.every((item) => typeof item === "string" || typeof item === "number")
  ) {
    return null
  }
  return [...new Set(value.map(String))]
}

function buildObject(fields: InspectorField[], values: Record<string, string>) {
  const errors: Record<string, string> = {}
  const value: Record<string, unknown> = {}
  for (const field of fields) {
    const parsed = readField(field, values[field.name] ?? "")
    if (!parsed.ok) errors[field.name] = parsed.error
    else if (parsed.include) value[field.name] = parsed.value
  }
  if (Object.keys(errors).length > 0) return { ok: false as const, errors }
  return { ok: true as const, value }
}

function buildTemplate(
  template: string,
  fields: InspectorField[],
  values: Record<string, string>,
) {
  const errors: Record<string, string> = {}
  let uri = template
  for (const field of fields) {
    const text = (values[field.name] ?? "").trim()
    if (!text) {
      errors[field.name] = "값을 입력하세요."
      continue
    }
    uri = uri.replaceAll(`{${field.name}}`, encodeURIComponent(text))
  }
  if (Object.keys(errors).length > 0) return { ok: false as const, errors }
  return { ok: true as const, value: uri }
}

function parseJsonObject(text: string) {
  const trimmed = text.trim()
  if (!trimmed) return { ok: true as const, value: "" }
  try {
    const value: unknown = JSON.parse(trimmed)
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {
        ok: false as const,
        errors: { json: "인수는 JSON 객체여야 합니다." },
      }
    }
    return { ok: true as const, value: trimmed }
  } catch {
    return {
      ok: false as const,
      errors: { json: "JSON 형식이 아닙니다." },
    }
  }
}

function readField(
  field: InspectorField,
  raw: string,
):
  | { ok: true; include: false }
  | { ok: true; include: true; value: unknown }
  | { ok: false; error: string } {
  if (field.kind === "boolean") {
    return { ok: true, include: true, value: raw === "true" }
  }
  if (field.kind === "number" || field.kind === "integer") {
    return readNumber(field, raw)
  }
  if (field.kind === "list") return readList(field, raw)
  if (field.kind === "json") return readJson(field, raw)
  if (field.kind === "enum") return readEnum(field, raw)

  const text = raw.trim()
  if (!text) {
    return field.required
      ? { ok: false, error: "값을 입력하세요." }
      : { ok: true, include: false }
  }
  return { ok: true, include: true, value: text }
}

function readNumber(field: InspectorField, raw: string) {
  const text = raw.trim()
  const message =
    field.kind === "integer" ? "정수를 입력하세요." : "숫자를 입력하세요."
  if (!text) {
    return field.required
      ? { ok: false as const, error: message }
      : { ok: true as const, include: false as const }
  }
  const value = Number(text)
  if (
    !Number.isFinite(value) ||
    (field.kind === "integer" && !Number.isInteger(value))
  ) {
    return { ok: false as const, error: message }
  }
  return { ok: true as const, include: true as const, value }
}

function readList(field: InspectorField, raw: string) {
  const items = raw
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (items.length === 0) {
    return field.required
      ? { ok: false as const, error: "한 줄에 하나씩 입력하세요." }
      : { ok: true as const, include: false as const }
  }
  if (field.itemKind === "number") {
    const numbers = items.map(Number)
    if (numbers.some((item) => !Number.isFinite(item))) {
      return {
        ok: false as const,
        error: "숫자만 입력할 수 있습니다.",
      }
    }
    return { ok: true as const, include: true as const, value: numbers }
  }
  return { ok: true as const, include: true as const, value: items }
}

function readJson(field: InspectorField, raw: string) {
  const text = raw.trim()
  if (!text) {
    return field.required
      ? { ok: false as const, error: "JSON을 입력하세요." }
      : { ok: true as const, include: false as const }
  }
  try {
    return {
      ok: true as const,
      include: true as const,
      value: JSON.parse(text) as unknown,
    }
  } catch {
    return { ok: false as const, error: "JSON 형식이 아닙니다." }
  }
}

function readEnum(field: InspectorField, raw: string) {
  const text = raw.trim()
  if (!text || (field.options && !field.options.includes(text))) {
    return field.required || text
      ? { ok: false as const, error: "값을 선택하세요." }
      : { ok: true as const, include: false as const }
  }
  if (field.valueType === "number") {
    const value = Number(text)
    if (!Number.isFinite(value)) {
      return { ok: false as const, error: "값을 선택하세요." }
    }
    return { ok: true as const, include: true as const, value }
  }
  return { ok: true as const, include: true as const, value: text }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
