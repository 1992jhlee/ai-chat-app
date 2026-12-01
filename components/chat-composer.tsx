"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { ChatStatus } from "@/lib/chat-types"

type ChatComposerProps = {
  status: ChatStatus
  disabled?: boolean
  onSend: (content: string) => boolean
  onStop: () => void
}

export function ChatComposer({ status, disabled = false, onSend, onStop }: ChatComposerProps) {
  const [draft, setDraft] = useState("")
  const streaming = status === "streaming"
  const blocked = disabled || streaming
  const slashHint = draft.trimStart().startsWith("/")

  function submit() {
    if (blocked) return
    if (onSend(draft)) setDraft("")
  }

  return (
    <form
      className="border-t px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <label htmlFor="chat-input" className="sr-only">
        메시지
      </label>
      <Textarea
        id="chat-input"
        value={draft}
        rows={3}
        placeholder="메시지를 입력하세요"
        autoComplete="off"
        disabled={blocked}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.nativeEvent.isComposing
          ) {
            return
          }
          event.preventDefault()
          submit()
        }}
      />
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          Enter로 전송하고 Shift+Enter로 줄을 바꿉니다.
          {slashHint
            ? " / 는 프롬프트 힌트이며 명령으로 실행되지 않습니다."
            : ""}
        </p>
        {streaming ? (
          <Button type="button" variant="outline" onClick={onStop}>
            중지
          </Button>
        ) : (
          <Button type="submit" disabled={blocked || !draft.trim()}>
            보내기
          </Button>
        )}
      </div>
    </form>
  )
}
