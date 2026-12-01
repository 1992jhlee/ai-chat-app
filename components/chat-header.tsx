"use client"

import Link from "next/link"
import { PanelLeft, Server } from "lucide-react"

import { AccountMenu } from "@/components/auth-gate"
import { Button, buttonVariants } from "@/components/ui/button"

type ChatHeaderProps = {
  model: string
  mcpCount: number
  canCreate: boolean
  onCreate: () => void
  onOpenSessions: () => void
}

export function ChatHeader({
  model,
  mcpCount,
  canCreate,
  onCreate,
  onOpenSessions,
}: ChatHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="대화 목록"
          onClick={onOpenSessions}
        >
          <PanelLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-base font-semibold">채팅</h1>
          <p className="truncate text-xs text-muted-foreground">
            모델 {model || "미설정"} · MCP{" "}
            {mcpCount > 0 ? `${mcpCount}개 연결` : "연결 없음"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <AccountMenu />
        <Link
          href="/inspector"
          className={buttonVariants({ variant: "outline" })}
        >
          <Server aria-hidden="true" />
          <span className="hidden sm:inline">인스펙터</span>
          <span className="sr-only sm:hidden">인스펙터</span>
        </Link>
        <Button
          type="button"
          variant="outline"
          disabled={!canCreate}
          onClick={onCreate}
        >
          새 대화
        </Button>
      </div>
    </header>
  )
}
