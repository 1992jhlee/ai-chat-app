"use client"

import { useEffect } from "react"
import Link from "next/link"
import { AlertTriangle, MessageSquare, PanelLeft, Trash2 } from "lucide-react"

import { AccountMenu } from "@/components/auth-gate"
import { CapabilityPanel } from "@/components/inspector/inspector-capability-panel"
import { ExportDialog } from "@/components/inspector/inspector-export-dialog"
import { ImportDialog } from "@/components/inspector/inspector-import-dialog"
import { ServerDialog } from "@/components/inspector/inspector-server-dialog"
import { ServerList } from "@/components/inspector/inspector-server-list"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { useInspector } from "@/hooks/use-inspector"
import { endpointText, transportLabel } from "@/lib/inspector-config"
import type { InspectorConnectionStatus } from "@/lib/inspector-types"

function connectionLabel(status: InspectorConnectionStatus) {
  if (status === "connecting") return "연결 중…"
  if (status === "connected") return "연결 해제"
  if (status === "error") return "다시 연결"
  return "연결"
}

export function InspectorPage() {
  const inspector = useInspector()
  const { listOpen, setListOpen } = inspector

  useEffect(() => {
    if (!listOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setListOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [listOpen, setListOpen])

  const server = inspector.selected

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="서버 목록"
            onClick={() => setListOpen(true)}
          >
            <PanelLeft aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-base font-semibold">MCP Inspector</h1>
            <p className="truncate text-xs text-muted-foreground">
              서버를 연결하고 Tools, Resources, Prompts를 테스트합니다.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <AccountMenu />
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            <MessageSquare aria-hidden="true" />
            채팅
          </Link>
        </div>
      </header>
      <div className="flex gap-2 border-b bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p>
            추가한 서버는 로그인한 계정에 저장되고, 연결 중인 서버는 새로고침
            후에도 이어집니다. 환경 변수와 헤더 값은 저장하지 않으므로 연결을
            끊거나 서버가 다시 시작되면 다시 입력하세요. 공용 PC에서는 사용 후
            로그아웃하고, 명령과 인수에 비밀번호나 토큰을 입력하지 마세요.
          </p>
          {inspector.storageFailed ? (
            <p role="status">서버 목록을 데이터베이스에 저장하지 못했습니다.</p>
          ) : null}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <ServerList
          className="hidden md:flex"
          servers={inspector.servers}
          selectedId={server?.id ?? null}
          hydrated={inspector.hydrated}
          onCreate={inspector.openCreate}
          onSelect={inspector.selectServer}
          onImport={() => {
            setListOpen(false)
            inspector.setImportOpen(true)
          }}
          onExport={() => {
            setListOpen(false)
            inspector.setExportOpen(true)
          }}
        />
        {listOpen ? (
          <div className="fixed inset-0 z-40 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-foreground/20"
              aria-label="서버 목록 닫기"
              onClick={() => setListOpen(false)}
            />
            <ServerList
              className="relative z-10 h-full max-w-[85vw] bg-background"
              servers={inspector.servers}
              selectedId={server?.id ?? null}
              hydrated={inspector.hydrated}
              autoFocusAdd
              onCreate={inspector.openCreate}
              onSelect={inspector.selectServer}
              onImport={() => {
                setListOpen(false)
                inspector.setImportOpen(true)
              }}
              onExport={() => {
                setListOpen(false)
                inspector.setExportOpen(true)
              }}
            />
          </div>
        ) : null}
        <main className="flex min-w-0 flex-1 flex-col">
          {server ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-sm font-semibold">{server.name}</h2>
                    <Badge variant="secondary">{transportLabel(server.transport)}</Badge>
                    <Badge variant={server.status === "connected" ? "default" : "outline"}>
                      {server.status === "connected" ? "연결됨" : "연결 안 됨"}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {endpointText(server) || "연결 정보 없음"}
                  </p>
                  {server.error ? (
                    <p role="alert" className="mt-1 whitespace-pre-wrap text-xs text-destructive">
                      {server.error}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    disabled={server.status === "connecting"}
                    onClick={() => void inspector.toggleConnection(server.id)}
                  >
                    {connectionLabel(server.status)}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => inspector.openEdit(server.id)}
                  >
                    편집
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${server.name} 삭제`}
                    onClick={() => inspector.removeServer(server.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <CapabilityPanel
                key={server.id}
                connected={server.status === "connected"}
                loading={server.status === "connecting"}
                tools={server.catalog.tools}
                resources={server.catalog.resources}
                prompts={server.catalog.prompts}
                run={inspector.run}
                onRun={(kind, item, input) => {
                  void inspector.runCapability(kind, item, input)
                }}
                onRetry={inspector.retryRun}
              />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              {inspector.hydrated ? (
                <>
                  <h2 className="text-base font-semibold">서버를 선택하세요</h2>
                  <p className="max-w-md text-sm text-muted-foreground">
                    서버를 추가하고 연결하면 Tools, Resources, Prompts를 조회하고
                    테스트할 수 있습니다.
                  </p>
                  <Button type="button" onClick={inspector.openCreate}>
                    서버 추가
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">서버를 불러오는 중…</p>
              )}
            </div>
          )}
        </main>
      </div>
      {inspector.formOpen ? (
        <ServerDialog
          key={inspector.formKey}
          open={inspector.formOpen}
          mode={inspector.formMode}
          initial={inspector.formInitial}
          error={inspector.formError}
          onOpenChange={inspector.setFormOpen}
          onClearError={inspector.clearFormError}
          onSubmit={inspector.submitForm}
        />
      ) : null}
      {inspector.importOpen ? (
        <ImportDialog
          open={inspector.importOpen}
          onOpenChange={inspector.setImportOpen}
          onImport={inspector.importConfig}
        />
      ) : null}
      <ExportDialog
        open={inspector.exportOpen}
        config={inspector.exportedConfig}
        onOpenChange={inspector.setExportOpen}
      />
    </div>
  )
}
