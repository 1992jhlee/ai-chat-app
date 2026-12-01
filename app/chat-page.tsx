"use client"

import { useEffect, useState } from "react"

import { ChatComposer } from "@/components/chat-composer"
import { ChatHeader } from "@/components/chat-header"
import { ChatSidebar } from "@/components/chat-sidebar"
import { ChatTimeline } from "@/components/chat-timeline"
import { ChatWarning } from "@/components/chat-warning"
import { useChat } from "@/hooks/use-chat"
import { useConnectedMcpServers } from "@/hooks/use-connected-mcp"

type ChatPageProps = {
  model: string
}

export function ChatPage({ model }: ChatPageProps) {
  const chat = useChat()
  const mcpServers = useConnectedMcpServers()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [sidebarOpen])

  function selectSession(id: string) {
    chat.openSession(id)
    setSidebarOpen(false)
  }

  function createSession() {
    chat.startNew()
    setSidebarOpen(false)
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden">
      <ChatSidebar
        className="hidden md:flex"
        sessions={chat.sessions}
        activeId={chat.activeId}
        hydrated={chat.hydrated}
        canCreate={chat.canCreate}
        onCreate={createSession}
        onSelect={selectSession}
        onDelete={chat.removeSession}
      />
      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/20"
            aria-label="대화 목록 닫기"
            onClick={() => setSidebarOpen(false)}
          />
          <ChatSidebar
            className="relative z-10 h-full w-72 max-w-[80vw] bg-background"
            sessions={chat.sessions}
            activeId={chat.activeId}
            hydrated={chat.hydrated}
            canCreate={chat.canCreate}
            autoFocusCreate
            onCreate={createSession}
            onSelect={selectSession}
            onDelete={chat.removeSession}
          />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex h-full w-full max-w-3xl flex-col">
          <ChatHeader
            model={model}
            mcpCount={chat.hydrated ? mcpServers.length : 0}
            canCreate={chat.canCreate}
            onCreate={createSession}
            onOpenSessions={() => setSidebarOpen(true)}
          />
          <ChatWarning storageFailed={chat.storageFailed} />
          <ChatTimeline
            messages={chat.messages}
            status={chat.status}
            error={chat.error}
            hydrated={chat.hydrated}
            onRetry={chat.retry}
          />
          <ChatComposer
            status={chat.status}
            disabled={!chat.hydrated}
            onSend={chat.send}
            onStop={chat.stop}
          />
        </div>
      </div>
    </div>
  )
}
