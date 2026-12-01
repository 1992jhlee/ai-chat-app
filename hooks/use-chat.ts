"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"

import { chatError, isChatError } from "@/lib/chat-errors"
import { readConnectedMcpServers } from "@/lib/connected-mcp"
import {
  deleteStoredSession,
  getServerSessionSnapshot,
  getSessionSnapshot,
  publishSession,
  selectStoredSession,
  setChatStorageReloadHeld,
  startNewSession,
  subscribeSession,
} from "@/lib/chat-storage"
import { readChatStream } from "@/lib/read-chat-stream"
import type { ChatError, ChatMessage, ChatStatus, ChatToolCall } from "@/lib/chat-types"

export function useChat() {
  const session = useSyncExternalStore(
    subscribeSession,
    getSessionSnapshot,
    getServerSessionSnapshot,
  )
  const [status, setStatus] = useState<ChatStatus>("idle")
  const [error, setError] = useState<ChatError | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const requestIdRef = useRef(0)
  const sendingRef = useRef(false)

  useEffect(() => {
    setChatStorageReloadHeld(status === "streaming")
  }, [status])

  const run = useCallback(async (history: ChatMessage[]) => {
    if (sendingRef.current) return

    sendingRef.current = true
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const assistantId = crypto.randomUUID()
    const controller = new AbortController()
    abortRef.current = controller

    setError(null)
    setStatus("streaming")
    publishSession([
      ...history,
      { id: assistantId, role: "assistant", content: "" },
    ])

    try {
      await readChatStream(
        history.map(({ role, content }) => ({ role, content })),
        readConnectedMcpServers(),
        controller.signal,
        (text) => {
          if (requestIdRef.current !== requestId) return
          updateAssistant(assistantId, (message) => ({
            ...message,
            content: message.content + text,
          }))
        },
        (notice) => {
          if (requestIdRef.current !== requestId) return
          updateAssistant(assistantId, (message) => ({ ...message, notice }))
        },
        (call) => {
          if (requestIdRef.current !== requestId) return
          updateAssistant(assistantId, (message) => ({
            ...message,
            tools: upsertTool(message.tools, call),
          }))
        },
      )
    } catch (caught) {
      if (requestIdRef.current !== requestId) return
      if (controller.signal.aborted) {
        settleRunningTools(assistantId, "도구 실행을 중지했습니다.")
      } else if (!isAbortError(caught)) {
        settleRunningTools(assistantId, "도구 실행이 완료되지 않았습니다.")
        setError(toChatError(caught))
      }
      dropEmptyAssistant(assistantId)
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      if (requestIdRef.current === requestId) {
        sendingRef.current = false
        setStatus("idle")
      }
    }
  }, [])

  const send = useCallback(
    (content: string) => {
      const trimmed = content.trim()
      if (!trimmed || sendingRef.current || !getSessionSnapshot().hydrated) return false

      const history = [
        ...getSessionSnapshot().messages.filter(
          (message) =>
            message.role === "user" || message.content.trim().length > 0,
        ),
        { id: crypto.randomUUID(), role: "user" as const, content: trimmed },
      ]
      void run(history)
      return true
    },
    [run],
  )

  const retry = useCallback(() => {
    if (sendingRef.current) return

    const history = [...getSessionSnapshot().messages]
    const last = history[history.length - 1]
    if (last?.role === "assistant") history.pop()
    if (history.length === 0 || history[history.length - 1]?.role !== "user") {
      return
    }

    void run(history)
  }, [run])

  const stop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const cancelActiveRequest = useCallback(() => {
    requestIdRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    sendingRef.current = false
    setStatus("idle")
  }, [])

  const startNew = useCallback(() => {
    cancelActiveRequest()
    startNewSession()
    setError(null)
  }, [cancelActiveRequest])

  const openSession = useCallback(
    (id: string) => {
      if (id === getSessionSnapshot().activeId) return
      cancelActiveRequest()
      selectStoredSession(id)
      setError(null)
    },
    [cancelActiveRequest],
  )

  const removeSession = useCallback(
    (id: string) => {
      if (id === getSessionSnapshot().activeId) cancelActiveRequest()
      deleteStoredSession(id)
      setError(null)
    },
    [cancelActiveRequest],
  )

  const canCreate =
    status === "streaming" ||
    session.messages.some(
      (message) => message.role === "user" || message.content.trim().length > 0,
    )

  return {
    messages: session.messages,
    sessions: session.sessions,
    activeId: session.activeId,
    hydrated: session.hydrated,
    storageFailed: session.storageFailed,
    status,
    error,
    canCreate,
    send,
    retry,
    stop,
    startNew,
    openSession,
    removeSession,
  }
}

function updateAssistant(
  assistantId: string,
  update: (message: ChatMessage) => ChatMessage,
) {
  publishSession(
    getSessionSnapshot().messages.map((message) =>
      message.id === assistantId ? update(message) : message,
    ),
  )
}

function upsertTool(tools: ChatToolCall[] | undefined, call: ChatToolCall) {
  const current = tools ?? []
  const index = current.findIndex((tool) => tool.id === call.id)
  if (index === -1) return [...current, call]
  return current.map((tool) => (tool.id === call.id ? call : tool))
}

function settleRunningTools(assistantId: string, error: string) {
  updateAssistant(assistantId, (message) => ({
    ...message,
    tools: message.tools?.map((tool) =>
      tool.status === "running" ? { ...tool, status: "error", error } : tool,
    ),
  }))
}

function dropEmptyAssistant(assistantId: string) {
  const messages = getSessionSnapshot().messages
  const assistant = messages.find((message) => message.id === assistantId)
  if (!assistant || assistant.content.length > 0 || (assistant.tools?.length ?? 0) > 0) return
  publishSession(messages.filter((message) => message.id !== assistantId))
}

function toChatError(caught: unknown): ChatError {
  if (isChatError(caught)) {
    return { code: caught.code, message: caught.message }
  }
  return chatError("UNKNOWN")
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError"
}
