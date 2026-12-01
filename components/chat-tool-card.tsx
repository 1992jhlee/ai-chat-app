import { Wrench } from "lucide-react"

import type { ChatToolCall } from "@/lib/chat-types"

const statusLabel = {
  running: "실행 중",
  done: "완료",
  error: "오류",
} as const

export function ChatToolCard({ tool }: { tool: ChatToolCall }) {
  const entries = Object.entries(tool.arguments)

  return (
    <section
      className="rounded-xl border bg-background px-3 py-2 text-sm"
      aria-label={`${tool.name} 도구`}
    >
      <div className="flex items-start gap-2">
        <Wrench className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium wrap-break-word">{tool.name}</p>
          <p className="text-xs text-muted-foreground">
            {tool.serverName || "MCP"} · {statusLabel[tool.status]}
          </p>
        </div>
      </div>
      <div className="mt-2">
        <p className="text-xs font-medium text-muted-foreground">매개변수</p>
        {entries.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">매개변수 없음</p>
        ) : (
          <dl className="mt-1 space-y-1">
            {entries.map(([key, value]) => (
              <div key={key} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                <dt className="truncate font-mono text-xs text-muted-foreground">{key}</dt>
                <dd className="font-mono text-xs wrap-break-word whitespace-pre-wrap">
                  {formatValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {tool.status === "error" && tool.error ? (
        <p role="alert" className="mt-2 text-xs whitespace-pre-wrap text-destructive">
          {tool.error}
        </p>
      ) : null}
      {tool.images?.map((src, index) => (
        // Tool images are data URLs returned by the MCP server.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${tool.id}-${index}`}
          src={src}
          alt={tool.images && tool.images.length > 1 ? `${tool.name} 결과 이미지 ${index + 1}` : `${tool.name} 결과 이미지`}
          className="mt-2 max-h-80 max-w-full rounded-lg border object-contain"
        />
      ))}
      {tool.status === "done" && tool.result ? (
        <p className="mt-2 text-xs whitespace-pre-wrap text-muted-foreground">{tool.result}</p>
      ) : null}
    </section>
  )
}

function formatValue(value: unknown) {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return JSON.stringify(value) ?? ""
}
