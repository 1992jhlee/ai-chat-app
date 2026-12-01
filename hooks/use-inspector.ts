"use client"

import { useEffect, useRef, useState } from "react"

import {
  connectInspector,
  disconnectInspector,
  InspectorApiError,
  invokeInspector,
  resumeInspector,
} from "@/lib/inspector-api"
import {
  draftFromServer,
  emptyDraft,
  exportMcpConfig,
  parseMcpConfig,
  validateDraft,
} from "@/lib/inspector-config"
import { imageSource } from "@/lib/inspector-result"
import {
  ensureInspectorServers,
  flushInspectorServers,
  holdInspectorReload,
  writeInspectorServers,
} from "@/lib/inspector-storage"
import {
  emptyCatalog,
  type InspectorCapability,
  type InspectorCatalog,
  type InspectorRunState,
  type InspectorServer,
  type InspectorServerDraft,
  type InspectorTab,
} from "@/lib/inspector-types"

const idleRun: InspectorRunState = {
  status: "idle",
  targetId: null,
  output: "",
  images: [],
  error: null,
}

export function useInspector() {
  const [servers, setServers] = useState<InspectorServer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [run, setRun] = useState<InspectorRunState>(idleRun)
  const [hydrated, setHydrated] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const serversRef = useRef(servers)
  const connectAbort = useRef<AbortController | null>(null)
  const connectId = useRef<string | null>(null)
  const lastRun = useRef<{
    kind: InspectorTab
    item: InspectorCapability
    input: string
  } | null>(null)
  const stickyConnected = useRef(new Set<string>())
  const persistEnabled = useRef(false)

  serversRef.current = servers

  useEffect(() => {
    let cancel = false
    const releaseHold = holdInspectorReload()
    const controller = new AbortController()

    void (async () => {
      let stored
      try {
        stored = await ensureInspectorServers()
      } catch {
        if (cancel) return
        setStorageFailed(true)
        setHydrated(true)
        return
      }
      if (cancel) return

      persistEnabled.current = true
      const sticky = new Set(stored.connectedIds)
      stickyConnected.current = sticky
      setServers(
        stored.servers.map((server) =>
          sticky.has(server.id) ? { ...server, status: "connecting", error: null } : server,
        ),
      )
      setSelectedId(stored.selectedId)
      setHydrated(true)
      if (sticky.size === 0) return

      const ids = [...sticky]
      try {
        const sessions = await resumeInspector(ids, controller.signal)
        if (controller.signal.aborted || cancel) return
        applyResumed(ids, sessions)
      } catch (error: unknown) {
        if (controller.signal.aborted || cancel) return
        const text = messageOf(error)
        setServers((current) =>
          current.map((server) =>
            ids.includes(server.id)
              ? { ...server, status: "error", error: text, catalog: emptyCatalog() }
              : server,
          ),
        )
      }
    })()

    return () => {
      cancel = true
      releaseHold()
      controller.abort()
      void flushInspectorServers()
    }
  }, [])

  function applyResumed(
    ids: string[],
    sessions: { id: string; catalog: InspectorCatalog }[],
  ) {
    const catalogs = new Map(sessions.map((item) => [item.id, item.catalog]))
    setServers((current) =>
      current.map((server) => {
        if (!ids.includes(server.id)) return server
        const catalog = catalogs.get(server.id)
        if (!catalog) {
          stickyConnected.current.delete(server.id)
          return { ...server, status: "disconnected", error: null, catalog: emptyCatalog() }
        }
        return { ...server, status: "connected", error: null, catalog }
      }),
    )
  }

  useEffect(() => {
    if (!hydrated || !persistEnabled.current) return
    let cancel = false
    void writeInspectorServers(servers, selectedId, stickyConnected.current).then((ok) => {
      if (!cancel) setStorageFailed(!ok)
    })
    return () => {
      cancel = true
    }
  }, [hydrated, servers, selectedId])

  const selected = servers.find((server) => server.id === selectedId) ?? null
  const editing = servers.find((server) => server.id === editingId) ?? null

  function openCreate() {
    setListOpen(false)
    setEditingId(null)
    setFormError(null)
    setFormKey((key) => key + 1)
    setFormOpen(true)
  }

  function openEdit(id: string) {
    setEditingId(id)
    setFormError(null)
    setFormKey((key) => key + 1)
    setFormOpen(true)
  }

  function submitForm(draft: InspectorServerDraft) {
    const error = validateDraft(draft, servers, editingId)
    if (error) {
      setFormError(error)
      return
    }

    const nextDraft: InspectorServerDraft = {
      ...draft,
      name: draft.name.trim(),
      command: draft.command.trim(),
      url: draft.url.trim(),
    }

    if (editingId) {
      if (connectId.current === editingId) connectAbort.current?.abort()
      stickyConnected.current.delete(editingId)
      void release(editingId)
      setServers((current) =>
        current.map((server) =>
          server.id === editingId
            ? { ...server, ...nextDraft, status: "disconnected", error: null, catalog: emptyCatalog() }
            : server,
        ),
      )
    } else {
      const created = createServer(nextDraft)
      setServers((current) => [...current, created])
      setSelectedId(created.id)
    }

    setRun(idleRun)
    setFormOpen(false)
    setFormError(null)
    setListOpen(false)
  }

  function removeServer(id: string) {
    if (connectId.current === id) connectAbort.current?.abort()
    stickyConnected.current.delete(id)
    void release(id)
    setServers((current) => current.filter((server) => server.id !== id))
    setSelectedId((current) => (current === id ? null : current))
    setRun(idleRun)
  }

  function selectServer(id: string) {
    setSelectedId(id)
    setListOpen(false)
    setRun(idleRun)
  }

  async function toggleConnection(id: string) {
    const server = serversRef.current.find((item) => item.id === id)
    if (!server || server.status === "connecting") return
    if (server.status === "connected") {
      stickyConnected.current.delete(id)
      await release(id)
      setServers((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, status: "disconnected", error: null, catalog: emptyCatalog() }
            : item,
        ),
      )
      setRun(idleRun)
      return
    }

    connectAbort.current?.abort()
    const controller = new AbortController()
    connectAbort.current = controller
    connectId.current = id
    setServers((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, status: "connecting", error: null, catalog: emptyCatalog() }
          : item,
      ),
    )
    setRun(idleRun)

    try {
      const catalog = await connectInspector(server, controller.signal)
      if (controller.signal.aborted) return
      setServers((current) =>
        current.map((item) =>
          item.id === id ? { ...item, status: "connected", error: null, catalog } : item,
        ),
      )
    } catch (error) {
      if (controller.signal.aborted) return
      setServers((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, status: "error", error: messageOf(error), catalog: emptyCatalog() }
            : item,
        ),
      )
    }
  }

  async function runCapability(
    kind: InspectorTab,
    item: InspectorCapability,
    input: string,
  ) {
    const server = serversRef.current.find((entry) => entry.id === selectedId)
    if (!server || server.status !== "connected") return
    const parsed = parseRunInput(kind, input)
    if (typeof parsed === "string") {
      setRun({ status: "error", targetId: item.id, output: "", images: [], error: parsed })
      return
    }

    lastRun.current = { kind, item, input }
    setRun({ status: "running", targetId: item.id, output: "", images: [], error: null })
    const body = parsed.kind === "resources" ? parsed : { ...parsed, name: item.name }
    try {
      const response = await invokeInspector(server.id, body)
      const output = formatResult(response.result)
      const images = (response.images ?? [])
        .map((image) => imageSource(image))
        .filter((src): src is string => src !== null)
      setRun({
        status: response.isError ? "error" : "done",
        targetId: item.id,
        output,
        images,
        error: response.isError
          ? textFromResult(response.result) || "도구가 오류를 반환했습니다."
          : null,
      })
    } catch (error) {
      const text = messageOf(error)
      if (text.includes("연결되어 있지 않습니다")) {
        setServers((current) =>
          current.map((entry) =>
            entry.id === server.id ? { ...entry, status: "error", error: text } : entry,
          ),
        )
      }
      setRun({ status: "error", targetId: item.id, output: "", images: [], error: text })
    }
  }

  function retryRun() {
    const last = lastRun.current
    if (!last) return
    void runCapability(last.kind, last.item, last.input)
  }

  function importConfig(raw: string) {
    const result = parseMcpConfig(raw)
    if (!result.ok) return result.error

    stickyConnected.current.clear()
    void disconnectInspector(serversRef.current.map((server) => server.id))
    connectAbort.current?.abort()
    const next = result.servers.map((draft) => createServer(draft))
    setServers(next)
    setSelectedId(next[0]?.id ?? null)
    setRun(idleRun)
    setImportOpen(false)
    setListOpen(false)
    return null
  }

  return {
    servers,
    selected,
    listOpen,
    setListOpen,
    formOpen,
    setFormOpen,
    formKey,
    formError,
    clearFormError: () => setFormError(null),
    formInitial: editing ? draftFromServer(editing) : emptyDraft(),
    formMode: editing ? ("edit" as const) : ("create" as const),
    importOpen,
    setImportOpen,
    exportOpen,
    setExportOpen,
    exportedConfig: exportMcpConfig(servers),
    run,
    hydrated,
    storageFailed,
    openCreate,
    openEdit,
    submitForm,
    removeServer,
    toggleConnection,
    selectServer,
    runCapability,
    retryRun,
    importConfig,
  }
}

function createServer(draft: InspectorServerDraft): InspectorServer {
  return {
    ...draft,
    name: draft.name.trim(),
    command: draft.command.trim(),
    url: draft.url.trim(),
    id: crypto.randomUUID(),
    status: "disconnected",
    error: null,
    catalog: emptyCatalog(),
  }
}

async function release(id: string) {
  await disconnectInspector([id])
}

function messageOf(error: unknown) {
  if (error instanceof InspectorApiError) return error.message
  if (error instanceof Error && error.name === "AbortError") return ""
  return "MCP 서버와 통신하지 못했습니다. 다시 시도해 주세요."
}

function parseRunInput(kind: InspectorTab, input: string) {
  if (kind === "resources") {
    const uri = input.trim()
    if (!uri) return "URI를 입력하세요."
    return { kind, uri }
  }

  const text = input.trim()
  let value: unknown = {}
  if (text) {
    try {
      value = JSON.parse(text)
    } catch {
      return "인수 JSON 형식이 아닙니다."
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "인수는 JSON 객체여야 합니다."
  }

  if (kind === "prompts") {
    const arguments_: Record<string, string> = {}
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === "string") arguments_[key] = entry
      else if (typeof entry === "number" || typeof entry === "boolean") {
        arguments_[key] = String(entry)
      } else return "프롬프트 인수는 문자열이어야 합니다."
    }
    return { kind, name: "", arguments: arguments_ }
  }

  return { kind, name: "", arguments: value as Record<string, unknown> }
}

function textFromResult(result: unknown) {
  if (!isRecord(result) || !Array.isArray(result.content)) return ""
  return result.content
    .map((item) => (isRecord(item) && item.type === "text" && typeof item.text === "string" ? item.text : ""))
    .filter(Boolean)
    .join("\n")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function formatResult(result: unknown) {
  const text = JSON.stringify(result, null, 2) ?? ""
  if (text.length <= 200_000) return text
  return `${text.slice(0, 200_000)}\n… 결과가 길어 여기서 잘렸습니다.`
}
