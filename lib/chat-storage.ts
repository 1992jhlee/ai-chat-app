import {
  fetchChatLibrary,
  saveChatLibrary,
  type StoredLibrary,
  type StoredSession,
} from "@/lib/chat-db"
import {
  isStoredSession,
  normalizeSession,
  parseLibrary,
  parseMessageList,
} from "@/lib/chat-record"
import { browserSupabase } from "@/lib/supabase"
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
let epoch = 0
let writeTimer: ReturnType<typeof setTimeout> | null = null
let clearLocalAfterSave = false
let saveTask: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

export function resetChatStorage() {
  epoch += 1
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = null
  library = null
  snapshot = EMPTY_SNAPSHOT
  loaded = false
  loading = null
  synced = false
  canPersist = false
  dirty = false
  failed = false
  saving = false
  clearLocalAfterSave = false
  emit()
}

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
  const stamp = epoch
  const { data } = await browserSupabase().auth.getSession()
  if (stamp !== epoch) return
  if (!data.session) {
    library = blankLibrary()
    loaded = true
    canPersist = false
    synced = false
    failed = false
    snapshot = toSnapshot(false)
    emit()
    return
  }
  try {
    const remote = await fetchChatLibrary()
    if (stamp !== epoch) return
    if (remote) {
      library = adopt(remote)
    } else {
      const local = readLocalLibrary()
      library = adopt(local ?? blankLibrary())
      await saveChatLibrary(serializableLibrary())
      if (stamp !== epoch) return
      if (local) clearLocalChat()
    }
    synced = true
    canPersist = true
    failed = false
  } catch {
    if (stamp !== epoch) return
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
  const stamp = epoch
  let remote: StoredLibrary | null
  try {
    remote = await fetchChatLibrary()
  } catch {
    if (stamp !== epoch) return
    failed = true
    snapshot = toSnapshot(true)
    emit()
    return
  }
  if (stamp !== epoch) return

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

export function flushChatStorage() {
  return flushLibrary()
}

function flushLibrary() {
  if (!loaded || !dirty || saving) return saveTask
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
  saveTask = runSave()
  return saveTask
}

async function runSave() {
  const stamp = epoch
  if (!canPersist || !library) {
    failed = true
    snapshot = toSnapshot(true)
    emit()
    return
  }

  saving = true
  try {
    while (dirty && library && canPersist && stamp === epoch) {
      dirty = false
      try {
        await saveChatLibrary(serializableLibrary())
        if (stamp !== epoch) return
        failed = false
        if (clearLocalAfterSave) {
          clearLocalChat()
          clearLocalAfterSave = false
        }
      } catch {
        if (stamp !== epoch) return
        dirty = true
        failed = true
        break
      }
    }
  } finally {
    if (stamp !== epoch) return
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

function emit() {
  for (const listener of listeners) listener()
}
