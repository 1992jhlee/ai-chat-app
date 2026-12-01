import { Download, Plus, Upload } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { endpointText } from "@/lib/inspector-config"
import { cn } from "@/lib/utils"
import type { InspectorServer } from "@/lib/inspector-types"

function statusLabel(status: InspectorServer["status"]) {
  if (status === "connected") return "연결됨"
  if (status === "connecting") return "연결 중"
  if (status === "error") return "오류"
  return "연결 안 됨"
}

type ServerListProps = {
  servers: InspectorServer[]
  selectedId: string | null
  hydrated: boolean
  autoFocusAdd?: boolean
  onCreate: () => void
  onSelect: (id: string) => void
  onImport: () => void
  onExport: () => void
  className?: string
}

export function ServerList({
  servers,
  selectedId,
  hydrated,
  autoFocusAdd = false,
  onCreate,
  onSelect,
  onImport,
  onExport,
  className,
}: ServerListProps) {
  return (
    <aside
      className={cn(
        "flex h-full w-80 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b px-3 py-3">
        <h2 className="text-sm font-semibold">서버</h2>
        <Button type="button" size="sm" autoFocus={autoFocusAdd} onClick={onCreate}>
          <Plus aria-hidden="true" />
          추가
        </Button>
      </div>
      <div className="flex gap-2 border-b px-3 py-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onImport}
        >
          <Upload aria-hidden="true" />
          가져오기
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onExport}
        >
          <Download aria-hidden="true" />
          내보내기
        </Button>
      </div>
      <nav aria-label="MCP 서버" className="min-h-0 flex-1 overflow-y-auto p-2">
        {!hydrated ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">서버를 불러오는 중…</p>
        ) : servers.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            추가된 서버가 없습니다. 서버를 추가하거나 JSON 설정을 가져오세요.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {servers.map((server) => {
              const active = server.id === selectedId
              const endpoint = endpointText(server)
              return (
                <li key={server.id}>
                  <button
                    type="button"
                    className={cn(
                      "w-full rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "hover:bg-sidebar-accent/60",
                    )}
                    aria-pressed={active}
                    onClick={() => onSelect(server.id)}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          server.status === "connected" && "bg-foreground",
                          server.status === "error" && "bg-destructive",
                          server.status !== "connected" &&
                            server.status !== "error" &&
                            "bg-muted-foreground/40",
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium">
                        {server.name}
                      </span>
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 pl-3.5">
                      <Badge variant="outline">
                        {server.transport === "stdio" ? "STDIO" : "HTTP"}
                      </Badge>
                      <span
                        className={cn(
                          "text-xs",
                          server.status === "error"
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {statusLabel(server.status)}
                      </span>
                    </span>
                    {endpoint ? (
                      <span className="mt-1 block truncate pl-3.5 font-mono text-xs text-muted-foreground">
                        {endpoint}
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>
    </aside>
  )
}
