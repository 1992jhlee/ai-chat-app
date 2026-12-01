import { useState } from "react"
import { FileText, MessageSquareText, Wrench } from "lucide-react"

import { ArgumentForm } from "@/components/inspector/inspector-argument-form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type {
  InspectorCapability,
  InspectorRunState,
  InspectorTab,
} from "@/lib/inspector-types"

type CapabilityPanelProps = {
  connected: boolean
  loading: boolean
  tools: InspectorCapability[]
  resources: InspectorCapability[]
  prompts: InspectorCapability[]
  run: InspectorRunState
  onRun: (kind: InspectorTab, item: InspectorCapability, input: string) => void
  onRetry: () => void
}

const tabs = [
  {
    id: "tools" as const,
    label: "Tools",
    icon: Wrench,
    emptyDisconnected: "연결하면 이 서버의 도구가 여기에 표시됩니다.",
    emptyConnected: "조회된 도구가 없습니다.",
    testTitle: "도구 실행",
    testHint: "도구를 선택하면 인수를 입력하고 실행할 수 있습니다.",
    action: "실행",
    resultLabel: "결과",
    resultPlaceholder: "실행 결과가 여기에 표시됩니다.",
  },
  {
    id: "resources" as const,
    label: "Resources",
    icon: FileText,
    emptyDisconnected: "연결하면 리소스 목록이 여기에 표시됩니다.",
    emptyConnected: "조회된 리소스가 없습니다.",
    testTitle: "리소스 읽기",
    testHint: "리소스를 선택하면 내용을 읽을 수 있습니다.",
    action: "읽기",
    resultLabel: "내용",
    resultPlaceholder: "읽은 내용이 여기에 표시됩니다.",
  },
  {
    id: "prompts" as const,
    label: "Prompts",
    icon: MessageSquareText,
    emptyDisconnected: "연결하면 프롬프트 목록이 여기에 표시됩니다.",
    emptyConnected: "조회된 프롬프트가 없습니다.",
    testTitle: "프롬프트 가져오기",
    testHint: "프롬프트를 선택하면 인수를 넣어 메시지를 가져올 수 있습니다.",
    action: "가져오기",
    resultLabel: "메시지",
    resultPlaceholder: "프롬프트 메시지가 여기에 표시됩니다.",
  },
]

export function CapabilityPanel({
  connected,
  loading,
  tools,
  resources,
  prompts,
  run,
  onRun,
  onRetry,
}: CapabilityPanelProps) {
  const [tab, setTab] = useState<InspectorTab>("tools")
  const items = { tools, resources, prompts }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        if (value === "tools" || value === "resources" || value === "prompts") {
          setTab(value)
        }
      }}
      className="min-h-0 flex-1 gap-0"
    >
      <div className="border-b px-4">
        <TabsList variant="line">
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              <item.icon aria-hidden="true" />
              {item.label}
              <span className="text-xs text-muted-foreground">
                {items[item.id].length}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((item) => (
        <TabsContent
          key={item.id}
          value={item.id}
          className="flex min-h-0 flex-1 flex-col"
        >
          <CapabilityBody
            connected={connected}
            loading={loading}
            items={items[item.id]}
            copy={item}
            run={run}
            onRun={onRun}
            onRetry={onRetry}
          />
        </TabsContent>
      ))}
    </Tabs>
  )
}

function CapabilityBody({
  connected,
  loading,
  items,
  copy,
  run,
  onRun,
  onRetry,
}: {
  connected: boolean
  loading: boolean
  items: InspectorCapability[]
  copy: (typeof tabs)[number]
  run: InspectorRunState
  onRun: (kind: InspectorTab, item: InspectorCapability, input: string) => void
  onRetry: () => void
}) {
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const needle = query.trim().toLowerCase()
  const visible = needle
    ? items.filter((item) =>
        `${item.name} ${item.description} ${item.meta}`
          .toLowerCase()
          .includes(needle),
      )
    : items
  const selected = items.find((item) => item.id === selectedId) ?? null
  const activeRun = run.targetId === selected?.id ? run : null
  const running = activeRun?.status === "running"
  const canRun = connected && selected !== null && !running

  const formId = `${copy.id}-args`

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <section className="flex max-h-56 w-full shrink-0 flex-col border-b lg:max-h-none lg:w-72 lg:border-r lg:border-b-0">
        <div className="p-3">
          <Label htmlFor={`${copy.id}-search`} className="sr-only">
            {copy.label} 검색
          </Label>
          <Input
            id={`${copy.id}-search`}
            value={query}
            placeholder="이름 검색"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {visible.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {items.length === 0
                ? loading
                  ? "목록을 불러오는 중…"
                  : connected
                    ? copy.emptyConnected
                    : copy.emptyDisconnected
                : "검색 결과가 없습니다."}
            </p>
          ) : (
            <ul aria-label={copy.label} className="flex flex-col gap-1">
              {visible.map((item) => {
                const active = item.id === selected?.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`w-full rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                        active ? "bg-muted" : "hover:bg-muted/60"
                      }`}
                      aria-pressed={active}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <span className="block truncate text-sm font-medium">
                        {item.name}
                      </span>
                      {item.meta ? (
                        <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">
                          {item.meta}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <div>
          <h3 className="text-sm font-semibold">{copy.testTitle}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {selected ? selected.description || copy.testHint : copy.testHint}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${copy.id}-name`}>이름</Label>
          <Input
            id={`${copy.id}-name`}
            readOnly
            value={selected?.name ?? ""}
            placeholder="항목을 선택하세요"
          />
        </div>
        {copy.id === "tools" && selected?.meta ? (
          <p className="truncate font-mono text-xs text-muted-foreground">
            {selected.meta}
          </p>
        ) : null}
        {selected ? (
          <ArgumentForm
            key={selected.id}
            formId={formId}
            form={selected.form}
            disabled={running}
            onSubmit={(value) => onRun(copy.id, selected, value)}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            항목을 선택하면 인수를 입력할 수 있습니다.
          </p>
        )}
        <div className="flex items-center gap-2">
          <Button type="submit" form={formId} disabled={!canRun}>
            {running ? "실행 중…" : copy.action}
          </Button>
          {activeRun?.status === "error" ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              다시 시도
            </Button>
          ) : null}
        </div>
        {activeRun?.error ? (
          <p role="alert" className="whitespace-pre-wrap text-sm text-destructive">
            {activeRun.error}
          </p>
        ) : null}
        {activeRun && activeRun.images.length > 0 ? (
          <div className="flex flex-col gap-2">
            {activeRun.images.map((src, index) => (
              // Tool images are data URLs from the MCP result, so a plain image is used.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${activeRun.targetId}-${index}`}
                src={src}
                alt={
                  activeRun.images.length > 1
                    ? `생성된 이미지 ${index + 1}`
                    : "생성된 이미지"
                }
                className="max-h-96 max-w-full rounded-lg border bg-background object-contain"
              />
            ))}
          </div>
        ) : null}
        <div className="flex min-h-32 flex-1 flex-col gap-1.5">
          <p id={`${copy.id}-result-label`} className="text-sm font-medium">
            {copy.resultLabel}
          </p>
          <pre
            aria-labelledby={`${copy.id}-result-label`}
            className={cn(
              "min-h-32 flex-1 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap",
              activeRun?.output ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {activeRun?.output || copy.resultPlaceholder}
          </pre>
        </div>
      </section>
    </div>
  )
}
