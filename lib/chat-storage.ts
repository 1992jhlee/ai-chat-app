import {
  fetchChatLibrary,
  saveChatLibrary,
  type StoredLibrary,
  type StoredSession,
} from "@/lib/chat-db"
import type { ChatMessage, ChatSessionSummary } from "@/lib/chat-types"

const STORAGE_KEY = "ai-chat-app:sessions"
const LEGACY_KEY = "ai-chat-app:session"
const MAX_SESSIONS = 30
const MAX_MESSAGES = 40
const TITLE_LENGTH = 28
const WRITE_DELAY = 400

export type SessionSnapshot = {
  activeId: string
  sessions: ChatSessionSummary[]
  messages: ChatMessage[]
  storageFailed: boolean
  hydrated: boolean
}

const EMPTY_SNAPSHOT: SessionSnapshot = {
  activeId: "",
  sessions: [],
  messages: [],
  storageFailed: false,
  hydrated: false,
}

let library: StoredLibrary | null = null
let snapshot: SessionSnapshot = EMPTY_SNAPSHOT
let loaded = false
let loading: Promise<void> | null = null
let synced = false
let canPersist = false
let dirty = false
let failed = false
let saving = false
let reloadHeld = false
let writeTimer: ReturnType<typeof setTimeout> | null = null
let clearLocalAfterSave = false
const listeners = new Set<() => void>()

export function setChatStorageReloadHeld(held: boolean) {
  reloadHeld = held
  if (!held) flushLibrary()
}

export function subscribeSession(listener: () => void) {
  ensureLoaded()
  listeners.add(listener)

  const onFocus = () => {
    if (reloadHeld || writeTimer || saving) return
    void reloadFromRemote()
  }
  const onHide = () => {
    if (document.visibilityState === "hidden") flushLibrary()
  }

  window.addEventListener("focus", onFocus)
  document.addEventListener("visibilitychange", onHide)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("focus", onFocus)
    document.removeEventListener("visibilitychange", onHide)
  }
}

export function getSessionSnapshot(): SessionSnapshot {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT
  ensureLoaded()
  return snapshot
}

export function getServerSessionSnapshot(): SessionSnapshot {
  return EMPTY_SNAPSHOT
}

export function publishSession(messages: ChatMessage[]) {
  if (!loaded || !library) return
  const active = activeSession()
  active.messages = messages
  active.title = titleFrom(messages)
  active.updatedAt = new Date().toISOString()
  commit(false)
}

export function startNewSession() {
  if (!loaded || !library) return
  const active = activeSession()
  if (!hasContent(active.messages)) return

  const session = blankSession()
  library.sessions.unshift(session)
  library.activeId = session.id
  trimSessions()
  commit(true)
}

export function selectStoredSession(id: string) {
  if (!loaded || !library) return
  if (!library.sessions.some((session) => session.id === id)) return
  if (library.activeId === id) return
  library.activeId = id
  commit(true)
}

export function deleteStoredSession(id: string) {
  if (!loaded || !library) return

  library.sessions = library.sessions.filter((session) => session.id !== id)
  if (library.sessions.length === 0) {
    const session = blankSession()
    library.sessions = [session]
    library.activeId = session.id
  } else if (library.activeId === id) {
    library.activeId = newestSession().id
  }
  commit(true)
}

function ensureLoaded() {
  if (typeof window === "undefined" || loaded || loading) return
  loading = loadInitial().finally(() => {
    loading = null
  })
}

async function loadInitial() {
  try {
    const remote = await fetchChatLibrary()
    if (remote) {
      library = adopt(remote)
    } else {
      const local = readLocalLibrary()
      library = adopt(local ?? blankLibrary())
      await saveChatLibrary(serializableLibrary())
      if (local) clearLocalChat()
    }
    synced = true
    canPersist = true
    failed = false
  } catch {
    failed = true
    canPersist = false
    if (!library) library = adopt(readLocalLibrary() ?? blankLibrary())
  }
  loaded = true
  snapshot = toSnapshot(failed)
  emit()
}

async function reloadFromRemote() {
  if (!loaded || reloadHeld || writeTimer || saving) return
  let remote: StoredLibrary | null
  try {
    remote = await fetchChatLibrary()
  } catch {
    failed = true
    snapshot = toSnapshot(true)
    emit()
    return
  }

  canPersist = true
  if (!synced && remote) {
    library = adopt(remote)
    dirty = false
    synced = true
    failed = false
    snapshot = toSnapshot(false)
    emit()
    return
  }

  synced = true
  if (!remote && readLocalLibrary()) clearLocalAfterSave = true
  if (dirty || clearLocalAfterSave) {
    dirty = true
    flushLibrary()
    return
  }
  if (!remote) return
  library = adopt(remote)
  failed = false
  snapshot = toSnapshot(false)
  emit()
}

function commit(immediate: boolean) {
  dirty = true
  snapshot = toSnapshot(failed)
  if (immediate) flushLibrary()
  else scheduleLibrary()
  emit()
}

function scheduleLibrary() {
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = setTimeout(() => {
    writeTimer = null
    flushLibrary()
  }, WRITE_DELAY)
}

function flushLibrary() {
  if (!loaded || !dirty || saving) return
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
  void runSave()
}

async function runSave() {
  if (!canPersist || !library) {
    failed = true
    snapshot = toSnapshot(true)
    emit()
    return
  }

  saving = true
  try {
    while (dirty && library && canPersist) {
      dirty = false
      try {
        await saveChatLibrary(serializableLibrary())
        failed = false
        if (clearLocalAfterSave) {
          clearLocalChat()
          clearLocalAfterSave = false
        }
      } catch {
        dirty = true
        failed = true
        break
      }
    }
  } finally {
    saving = false
    snapshot = toSnapshot(failed)
    emit()
    if (dirty && canPersist && !failed) flushLibrary()
  }
}

function serializableLibrary(): StoredLibrary {
  return {
    activeId: library?.activeId ?? "",
    sessions: (library?.sessions ?? []).map((session) => ({
      ...session,
      messages: persistableMessages(session.messages),
    })),
  }
}

function readLocalLibrary(): StoredLibrary | null {
  const stored = parseLibrary(localStorage.getItem(STORAGE_KEY))
  if (stored) return stored
  const legacy = parseMessageList(localStorage.getItem(LEGACY_KEY))
  if (legacy.length === 0) return null
  const session = sessionFrom(legacy)
  return { activeId: session.id, sessions: [session] }
}

function clearLocalChat() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(LEGACY_KEY)
}

function blankLibrary(): StoredLibrary {
  const session = blankSession()
  return { activeId: session.id, sessions: [session] }
}

function adopt(remote: StoredLibrary): StoredLibrary {
  const sessions = remote.sessions
    .filter(isStoredSession)
    .map(normalizeSession)
    .slice(0, MAX_SESSIONS)
  if (sessions.length === 0) return blankLibrary()
  const activeId = sessions.some((session) => session.id === remote.activeId)
    ? remote.activeId
    : sessions[0].id
  return { activeId, sessions }
}

function toSnapshot(storageFailed: boolean): SessionSnapshot {
  const active = activeSession()
  const sessions = [...(library?.sessions ?? [])]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map((session) => ({
      id: session.id,
      title: session.title,
      updatedAt: session.updatedAt,
    }))

  return {
    activeId: active.id,
    sessions,
    messages: active.messages,
    storageFailed,
    hydrated: true,
  }
}

function activeSession(): StoredSession {
  const found = library?.sessions.find((session) => session.id === library?.activeId)
  if (found) return found
  const session = blankSession()
  library = { activeId: session.id, sessions: [session] }
  return session
}

function newestSession(): StoredSession {
  return [...(library?.sessions ?? [])].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  )[0]
}

function trimSessions() {
  if (!library || library.sessions.length <= MAX_SESSIONS) return
  const extra = [...library.sessions]
    .filter((session) => session.id !== library?.activeId)
    .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
  const removeCount = library.sessions.length - MAX_SESSIONS
  const removeIds = new Set(extra.slice(0, removeCount).map((session) => session.id))
  library.sessions = library.sessions.filter((session) => !removeIds.has(session.id))
}

function blankSession(): StoredSession {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    title: "새 대화",
    messages: [],
    createdAt: now,
    updatedAt: now,
  }
}

function sessionFrom(messages: ChatMessage[]): StoredSession {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    title: titleFrom(messages),
    messages,
    createdAt: now,
    updatedAt: now,
  }
}

function titleFrom(messages: ChatMessage[]): string {
  const first = messages.find(
    (message) => message.role === "user" && message.content.trim().length > 0,
  )
  if (!first) return "새 대화"
  const text = first.content.trim().replace(/\s+/g, " ")
  return text.length > TITLE_LENGTH ? `${text.slice(0, TITLE_LENGTH)}…` : text
}

function persistableMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .filter(
      (message) =>
        message.role === "user" ||
        message.content.trim().length > 0 ||
        (message.tools?.length ?? 0) > 0,
    )
    .map((message) => ({
      ...message,
      tools: message.tools?.map((tool) => ({ ...tool, images: undefined })),
    }))
    .slice(-MAX_MESSAGES)
}

function hasContent(messages: ChatMessage[]): boolean {
  return messages.some(
    (message) => message.role === "user" || message.content.trim().length > 0,
  )
}

function parseLibrary(raw: string | null): StoredLibrary | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.sessions)) return null
    const sessions = parsed.sessions
      .filter(isStoredSession)
      .map(normalizeSession)
      .slice(0, MAX_SESSIONS)
    if (sessions.length === 0) return null
    const activeId =
      typeof parsed.activeId === "string" &&
      sessions.some((session) => session.id === parsed.activeId)
        ? parsed.activeId
        : sessions[0].id
    return { activeId, sessions }
  } catch {
    return null
  }
}

function parseMessageList(raw: string | null): ChatMessage[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.messages)) return []
    return parsed.messages
      .filter(isChatMessage)
      .map(normalizeMessage)
      .slice(-MAX_MESSAGES)
  } catch {
    return []
  }
}

function isStoredSession(value: unknown): value is StoredSession {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    Array.isArray(value.messages) &&
    value.messages.every(isChatMessage)
  )
}

function normalizeSession(session: StoredSession): StoredSession {
  return { ...session, messages: session.messages.map(normalizeMessage) }
}

function normalizeMessage(message: ChatMessage): ChatMessage {
  const tools = normalizeTools(message.tools)
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    ...(message.notice ? { notice: message.notice } : {}),
    ...(tools ? { tools } : {}),
  }
}

function normalizeTools(value: ChatMessage["tools"]) {
  if (!Array.isArray(value)) return undefined
  const tools = value.flatMap((tool) => {
    if (!tool || typeof tool !== "object") return []
    if (typeof tool.id !== "string" || typeof tool.name !== "string") return []
    if (typeof tool.serverName !== "string" || !isRecord(tool.arguments)) return []
    const status = tool.status === "done" || tool.status === "error" ? tool.status : "error"
    return [
      {
        id: tool.id,
        name: tool.name,
        serverName: tool.serverName,
        arguments: tool.arguments,
        status,
        ...(typeof tool.result === "string" ? { result: tool.result } : {}),
        ...(status === "error"
          ? {
              error:
                tool.status === "running"
                  ? "도구 실행이 끝나기 전에 대화가 중단되었습니다."
                  : typeof tool.error === "string"
                    ? tool.error
                    : "도구를 실행하지 못했습니다.",
            }
          : {}),
      },
    ]
  })
  return tools.length > 0 ? tools : undefined
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    (value.role === "user" || value.role === "assistant") &&
    typeof value.content === "string"
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function emit() {
  for (const listener of listeners) listener()
}
