import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ChatSessionSummary } from "@/lib/chat-types"

type ChatSidebarProps = {
  sessions: ChatSessionSummary[]
  activeId: string
  hydrated: boolean
  canCreate: boolean
  autoFocusCreate?: boolean
  onCreate: () => void
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  className?: string
}

export function ChatSidebar({
  sessions,
  activeId,
  hydrated,
  canCreate,
  autoFocusCreate = false,
  onCreate,
  onSelect,
  onDelete,
  className,
}: ChatSidebarProps) {
  return (
    <aside
      className={cn(
        "flex h-full w-72 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b px-3 py-3">
        <h2 className="text-sm font-semibold">대화</h2>
        <Button
          type="button"
          size="sm"
          disabled={!canCreate}
          autoFocus={autoFocusCreate}
          onClick={onCreate}
        >
          <Plus aria-hidden="true" />
          새 대화
        </Button>
      </div>
      <nav aria-label="이전 대화" className="min-h-0 flex-1 overflow-y-auto p-2">
        {!hydrated ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            대화를 불러오는 중…
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {sessions.map((session) => {
              const active = session.id === activeId
              return (
                <li key={session.id} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    className={cn(
                      "min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "hover:bg-sidebar-accent/60",
                    )}
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelect(session.id)}
                  >
                    <span className="block truncate text-sm">{session.title}</span>
                    <time
                      className="mt-0.5 block text-xs text-muted-foreground"
                      dateTime={session.updatedAt}
                    >
                      {formatSessionTime(session.updatedAt)}
                    </time>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${session.title} 삭제`}
                    onClick={() => onDelete(session.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>
    </aside>
  )
}

function formatSessionTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}
