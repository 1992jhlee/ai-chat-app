export type InspectorImage = {
  mimeType: string
  data: string
}

const allowedTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"])
const maxImages = 6
const maxDataLength = 2_500_000

export function presentMcpResult(result: unknown) {
  const images: InspectorImage[] = []
  return { result: redact(result, images), images }
}

export function imageSource(image: InspectorImage) {
  const parsed = parseImage(image.data, image.mimeType)
  if (!parsed) return null
  return `data:${parsed.mimeType};base64,${parsed.data}`
}

function redact(value: unknown, images: InspectorImage[]): unknown {
  if (Array.isArray(value)) return value.map((item) => redact(item, images))
  if (!isRecord(value)) return value

  const next: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (key === "data" && value.type === "image" && typeof entry === "string") {
      next.data = keepImage(entry, value.mimeType, images)
      continue
    }
    if (key === "blob" && typeof entry === "string" && isImageMime(value.mimeType)) {
      next.blob = keepImage(entry, value.mimeType, images)
      continue
    }
    next[key] = redact(entry, images)
  }
  return next
}

function keepImage(data: string, mimeType: unknown, images: InspectorImage[]) {
  const parsed = parseImage(data, mimeType)
  if (!parsed) return data
  if (images.length >= maxImages) return "[이미지가 많아 생략했습니다]"
  if (parsed.data.length > maxDataLength) return "[이미지가 커서 생략했습니다]"
  images.push(parsed)
  return `[${parsed.mimeType}]`
}

function parseImage(data: string, mimeType: unknown): InspectorImage | null {
  const source = data.trim()
  const embedded = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/]+={0,2})$/i.exec(
    source.replace(/\s/g, ""),
  )
  const mime = normalizeMime(embedded?.[1] ?? mimeType)
  const payload = embedded?.[2] ?? source.replace(/\s/g, "")
  if (!mime || !allowedTypes.has(mime)) return null
  if (payload.length < 8 || !/^[a-z0-9+/]+={0,2}$/i.test(payload)) return null
  return { mimeType: mime, data: payload }
}

function normalizeMime(mimeType: unknown) {
  if (typeof mimeType !== "string") return ""
  const mime = mimeType.split(";")[0]?.trim().toLowerCase() ?? ""
  return mime === "image/jpg" ? "image/jpeg" : mime
}

function isImageMime(mimeType: unknown) {
  const mime = normalizeMime(mimeType)
  return allowedTypes.has(mime)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
