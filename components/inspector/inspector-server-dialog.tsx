import { useState, type ReactNode } from "react"

import { KeyValueFields } from "@/components/inspector/inspector-key-values"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type {
  InspectorServerDraft,
  InspectorTransport,
} from "@/lib/inspector-types"

type ServerDialogProps = {
  open: boolean
  mode: "create" | "edit"
  initial: InspectorServerDraft
  error: string | null
  onOpenChange: (open: boolean) => void
  onClearError: () => void
  onSubmit: (draft: InspectorServerDraft) => void
}

export function ServerDialog({
  open,
  mode,
  initial,
  error,
  onOpenChange,
  onClearError,
  onSubmit,
}: ServerDialogProps) {
  const [draft, setDraft] = useState(initial)
  const titleId = "inspector-server-name"
  const commandId = "inspector-server-command"
  const argsId = "inspector-server-args"
  const urlId = "inspector-server-url"

  function update(patch: Partial<InspectorServerDraft>) {
    onClearError()
    setDraft((current) => ({ ...current, ...patch }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg">
        <DialogHeader className="pr-8">
          <DialogTitle>{mode === "create" ? "서버 추가" : "서버 편집"}</DialogTitle>
          <DialogDescription>
            STDIO는 로컬 명령을 실행하고, Streamable HTTP는 URL로 연결합니다.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit(draft)
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Field label="이름" htmlFor={titleId}>
              <Input
                id={titleId}
                value={draft.name}
                autoFocus
                autoComplete="off"
                placeholder="filesystem"
                onChange={(event) => update({ name: event.target.value })}
              />
            </Field>
            <div className="flex flex-col gap-1.5">
              <Label>전송 방식</Label>
              <Select
                value={draft.transport}
                onValueChange={(value) => {
                  if (value === "stdio" || value === "http") {
                    update({ transport: value satisfies InspectorTransport })
                  }
                }}
              >
                <SelectTrigger className="w-full" aria-label="전송 방식">
                  <SelectValue>
                    {(value: InspectorTransport | null) =>
                      value === "http" ? "Streamable HTTP" : "STDIO"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stdio">STDIO</SelectItem>
                  <SelectItem value="http">Streamable HTTP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {draft.transport === "stdio" ? (
              <>
                <Field label="명령" htmlFor={commandId}>
                  <Input
                    id={commandId}
                    value={draft.command}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="npx"
                    onChange={(event) => update({ command: event.target.value })}
                  />
                </Field>
                <Field label="인수" htmlFor={argsId}>
                  <Textarea
                    id={argsId}
                    value={draft.argsText}
                    rows={4}
                    spellCheck={false}
                    placeholder={"-y\n@modelcontextprotocol/server-filesystem"}
                    className="font-mono"
                    onChange={(event) => update({ argsText: event.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">한 줄에 인수 하나</p>
                </Field>
                <KeyValueFields
                  label="환경 변수"
                  addLabel="변수 추가"
                  rows={draft.env}
                  keyPlaceholder="이름"
                  valuePlaceholder="값"
                  onChange={(env) => update({ env })}
                />
              </>
            ) : (
              <>
                <Field label="URL" htmlFor={urlId}>
                  <Input
                    id={urlId}
                    value={draft.url}
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://example.com/mcp"
                    onChange={(event) => update({ url: event.target.value })}
                  />
                </Field>
                <KeyValueFields
                  label="헤더"
                  addLabel="헤더 추가"
                  rows={draft.headers}
                  keyPlaceholder="Authorization"
                  valuePlaceholder="Bearer …"
                  onChange={(headers) => update({ headers })}
                />
              </>
            )}
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              취소
            </DialogClose>
            <Button type="submit">{mode === "create" ? "추가" : "저장"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}
