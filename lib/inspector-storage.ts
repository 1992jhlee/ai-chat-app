import { fetchMcpServers, saveMcpServers } from "@/lib/inspector-db"
import { browserSupabase } from "@/lib/supabase"
import { emptyCatalog } from "@/lib/inspector-types"
import type {
  InspectorServer,
  InspectorTransport,
  KeyValuePair,
} from "@/lib/inspector-types"

const STORAGE_KEY = "ai-chat-app:mcp-servers"
const MAX_SERVERS = 30
const MAX_PAIRS = 50
const WRITE_DELAY = 400

type StoredLibrary = {
  selectedId: string | null
  servers: StoredServer[]
}

type StoredServer = {
  id: string
  name: string
  transport: InspectorTransport
  command: string
  argsText: string
  url: string
  env: { key: string }[]
  headers: { key: string }[]
  connected: boolean
}

export type InspectorLibrary = {
  servers: InspectorServer[]
  selectedId: string | null
  connectedIds: string[]
}

const emptyLibrary: InspectorLibrary = {
  servers: [],
  selectedId: null,
  connectedIds: [],
}

let cache: InspectorLibrary = emptyLibrary
let loaded = false
let loading: Promise<void> | null = null
let holders = 0
let epoch = 0
let writeTimer: ReturnType<typeof setTimeout> | null = null
let pending: StoredLibrary | null = null
let saving = false
let hideListener = false
let saveTask: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
const waiters: Array<(ok: boolean) => void> = []

export function resetInspectorStorage() {
  epoch += 1
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = null
  pending = null
  waiters.splice(0).forEach((resolve) => resolve(false))
  cache = emptyLibrary
  loaded = false
  loading = null
  saving = false
  emit()
}

export function holdInspectorReload() {
  holders += 1
  return () => {
    holders = Math.max(0, holders - 1)
  }
}

export function readInspectorServers() {
  return cache
}

export function subscribeInspectorServers(listener: () => void) {
  listenForHide()
  listeners.add(listener)
  void ensureInspectorServers().catch(() => {})
  const onFocus = () => {
    if (!loaded) {
      void ensureInspectorServers().catch(() => {})
      return
    }
    void reloadInspectorServers()
  }
  window.addEventListener("focus", onFocus)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("focus", onFocus)
  }
}

export function ensureInspectorServers() {
  if (typeof window === "undefined") return Promise.resolve(emptyLibrary)
  if (loaded) return Promise.resolve(cache)
  if (!loading) {
    const stamp = epoch
    loading = pullLibrary()
      .then((library) => {
        if (stamp !== epoch) return
        cache = library
        loaded = true
        emit()
      })
      .catch((error: unknown) => {
        if (stamp === epoch) loading = null
        throw error
      })
  }
  return loading.then(() => cache)
}

export function writeInspectorServers(
  servers: InspectorServer[],
  selectedId: string | null,
  stickyIds?: ReadonlySet<string>,
) {
  listenForHide()
  const library = toLibrary(servers, selectedId, stickyIds)
  pending = library
  cache = parseLibrary(JSON.stringify(library))
  emit()
  return enqueueSave()
}

export function flushInspectorServers() {
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
  if (!pending || saving) return saveTask
  saveTask = runSave()
  return saveTask
}

async function reloadInspectorServers() {
  if (!loaded || holders > 0 || pending || saving) return
  const stamp = epoch
  try {
    const library = await pullLibrary()
    if (stamp !== epoch) return
    const next = JSON.stringify(library)
    if (next === JSON.stringify(cache)) return
    cache = library
    emit()
  } catch {
    return
  }
}

async function pullLibrary(): Promise<InspectorLibrary> {
  const stamp = epoch
  const { data } = await browserSupabase().auth.getSession()
  if (stamp !== epoch || !data.session) return emptyLibrary
  const remote = await fetchMcpServers()
  if (stamp !== epoch) return emptyLibrary
  if (remote.servers.length > 0) return parseLibrary(JSON.stringify(remote))

  const local = readLocalLibrary()
  if (local.servers.length === 0) return local
  await saveMcpServers(toLibrary(local.servers, local.selectedId, new Set(local.connectedIds)))
  if (stamp !== epoch) return emptyLibrary
  localStorage.removeItem(STORAGE_KEY)
  return local
}

function enqueueSave() {
  return new Promise<boolean>((resolve) => {
    waiters.push(resolve)
    if (writeTimer) clearTimeout(writeTimer)
    writeTimer = setTimeout(() => {
      writeTimer = null
      void flushInspectorServers()
    }, WRITE_DELAY)
  })
}

async function runSave() {
  if (!pending || saving) return
  const stamp = epoch
  const library = pending
  pending = null
  const resolvers = waiters.splice(0)
  saving = true
  try {
    await saveMcpServers(library)
    resolvers.forEach((resolve) => resolve(stamp === epoch))
  } catch {
    resolvers.forEach((resolve) => resolve(false))
  } finally {
    if (stamp !== epoch) return
    saving = false
    if (pending) void flushInspectorServers()
  }
}

function listenForHide() {
  if (hideListener || typeof document === "undefined") return
  hideListener = true
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushInspectorServers()
  })
}

function emit() {
  for (const listener of listeners) listener()
}

function toLibrary(
  servers: InspectorServer[],
  selectedId: string | null,
  stickyIds?: ReadonlySet<string>,
): StoredLibrary {
  const stored = servers.slice(0, MAX_SERVERS).map((server) => toStoredServer(server, stickyIds))
  const selected = stored.some((server) => server.id === selectedId)
    ? selectedId
    : (stored[0]?.id ?? null)
  return { selectedId: selected, servers: stored }
}

function toStoredServer(
  server: InspectorServer,
  stickyIds?: ReadonlySet<string>,
): StoredServer {
  const connected =
    server.status === "connected" ||
    (stickyIds?.has(server.id) === true && server.status !== "disconnected")
  return {
    id: server.id,
    name: clip(server.name, 200),
    transport: server.transport,
    command: clip(server.command, 4000),
    argsText: clip(server.argsText, 16000),
    url: clip(server.url, 4000),
    env: pairsWithoutValues(server.env),
    headers: pairsWithoutValues(server.headers),
    connected,
  }
}

function pairsWithoutValues(pairs: KeyValuePair[]) {
  return pairs
    .map((pair) => ({ key: clip(pair.key.trim(), 200) }))
    .filter((pair) => pair.key)
    .slice(0, MAX_PAIRS)
}

function readLocalLibrary() {
  try {
    return parseLibrary(localStorage.getItem(STORAGE_KEY))
  } catch {
    return emptyLibrary
  }
}

function parseLibrary(raw: string | null): InspectorLibrary {
  if (!raw) return emptyLibrary
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || !Array.isArray(value.servers)) return emptyLibrary

  const seen = new Set<string>()
  const parsed = value.servers
    .map(parseServer)
    .filter((entry): entry is ParsedServer => entry !== null)
    .filter((entry) => {
      if (seen.has(entry.server.id) || seen.has(entry.server.name)) return false
      seen.add(entry.server.id)
      seen.add(entry.server.name)
      return true
    })
    .slice(0, MAX_SERVERS)
  const servers = parsed.map((entry) => entry.server)

  const selectedId =
    typeof value.selectedId === "string" &&
    servers.some((server) => server.id === value.selectedId)
      ? value.selectedId
      : (servers[0]?.id ?? null)

  return {
    servers,
    selectedId,
    connectedIds: parsed.filter((entry) => entry.connected).map((entry) => entry.server.id),
  }
}

type ParsedServer = {
  server: InspectorServer
  connected: boolean
}

function parseServer(value: unknown): ParsedServer | null {
  if (!isRecord(value)) return null
  const name = clip(text(value.name), 200).trim()
  if (!name) return null
  const transport = value.transport === "http" ? "http" : value.transport === "stdio" ? "stdio" : null
  if (!transport) return null
  const id = validId(value.id) ? value.id : crypto.randomUUID()

  return {
    connected: value.connected === true,
    server: {
      id,
      name,
      transport,
      command: clip(text(value.command), 4000),
      argsText: clip(text(value.argsText), 16000),
      url: clip(text(value.url), 4000),
      env: parsePairs(value.env),
      headers: parsePairs(value.headers),
      status: "disconnected",
      error: null,
      catalog: emptyCatalog(),
    },
  }
}

function parsePairs(value: unknown): KeyValuePair[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => {
      if (!isRecord(item)) return null
      const key = clip(text(item.key), 200).trim()
      if (!key) return null
      return { id: crypto.randomUUID(), key, value: "" }
    })
    .filter((item): item is KeyValuePair => item !== null)
    .slice(0, MAX_PAIRS)
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function text(value: unknown) {
  return typeof value === "string" ? value : ""
}

function clip(value: string, max: number) {
  return value.length > max ? value.slice(0, max) : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
