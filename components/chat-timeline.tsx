"use client"

import { useEffect, useRef } from "react"

import { ChatMarkdown } from "@/components/chat-markdown"
import { ChatToolCard } from "@/components/chat-tool-card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ChatError, ChatMessage, ChatStatus } from "@/lib/chat-types"

type ChatTimelineProps = {
  messages: ChatMessage[]
  status: ChatStatus
  error: ChatError | null
  hydrated: boolean
  onRetry: () => void
}

export function ChatTimeline({
  messages,
  status,
  error,
  hydrated,
  onRetry,
}: ChatTimelineProps) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const lastMessage = messages[messages.length - 1]

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" })
  }, [messages, status, error])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
      {!hydrated ? (
        <p className="m-auto text-sm text-muted-foreground">
          대화를 불러오는 중…
        </p>
      ) : messages.length === 0 ? (
        <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">
          메시지를 보내면 응답이 여기에 나타납니다. 연결된 MCP 도구는 카드로 표시됩니다.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              pending={
                status === "streaming" &&
                message.id === lastMessage?.id &&
                message.role === "assistant"
              }
            />
          ))}
        </div>
      )}

      {error ? (
        <div
          role="alert"
          className="mt-3 flex flex-col items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{error.message}</p>
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            disabled={status === "streaming"}
          >
            다시 시도
          </Button>
        </div>
      ) : null}
      <div ref={bottomRef} />
    </div>
  )
}

function MessageBubble({
  message,
  pending,
}: {
  message: ChatMessage
  pending: boolean
}) {
  const isUser = message.role === "user"
  const tools = message.tools ?? []
  const toolsRunning = tools.some((tool) => tool.status === "running")
  const placeholder =
    pending && message.content.length === 0
      ? toolsRunning
        ? null
        : tools.length > 0
          ? "답을 만들고 있습니다…"
          : "응답을 생성하고 있습니다…"
      : null

  return (
    <article className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("flex max-w-[85%] min-w-0 flex-col gap-2", isUser && "items-end")}>
        {tools.map((tool) => (
          <ChatToolCard key={tool.id} tool={tool} />
        ))}
        {isUser || message.content || message.notice || placeholder ? (
          <div
            className={cn(
              "min-w-0 rounded-2xl px-3 py-2 text-sm wrap-break-word",
              isUser
                ? "bg-primary text-primary-foreground whitespace-pre-wrap"
                : "bg-muted text-foreground",
            )}
            aria-live={pending ? "polite" : undefined}
          >
            <p
              className={cn(
                "mb-1 text-xs",
                isUser ? "text-primary-foreground/70" : "text-muted-foreground",
              )}
            >
              {isUser ? "나" : "Gemini"}
            </p>
            {message.notice ? (
              <p className="mb-1 text-xs text-muted-foreground">{message.notice}</p>
            ) : null}
            {placeholder ? (
              <span className="animate-pulse">{placeholder}</span>
            ) : isUser ? (
              message.content
            ) : (
              <ChatMarkdown content={message.content} />
            )}
            {pending && message.content.length > 0 ? (
              <span
                className="ml-1 inline-block size-2 animate-pulse rounded-full bg-current align-middle"
                aria-hidden="true"
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  )
}
