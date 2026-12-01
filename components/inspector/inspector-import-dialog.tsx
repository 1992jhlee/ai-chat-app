import { useState } from "react"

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
import { Textarea } from "@/components/ui/textarea"

type ImportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImport: (raw: string) => string | null
}

const placeholder = `{
  "mcpServers": {
    "local": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "some-mcp-server"]
    }
  }
}`

export function ImportDialog({ open, onOpenChange, onImport }: ImportDialogProps) {
  const [raw, setRaw] = useState("")
  const [error, setError] = useState<string | null>(null)

  async function readFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setRaw(await file.text())
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>설정 가져오기</DialogTitle>
          <DialogDescription>
            mcpServers JSON을 읽습니다. 가져오면 현재 서버 목록을 바꿉니다.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            const nextError = onImport(raw)
            setError(nextError)
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inspector-import-file">JSON 파일</Label>
              <Input
                id="inspector-import-file"
                type="file"
                accept="application/json,.json"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  void readFile(file)
                  event.target.value = ""
                }}
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <Label htmlFor="inspector-import-json">JSON</Label>
              <Textarea
                id="inspector-import-json"
                value={raw}
                placeholder={placeholder}
                spellCheck={false}
                className="min-h-48 flex-1 font-mono text-xs"
                onChange={(event) => {
                  setError(null)
                  setRaw(event.target.value)
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              취소
            </DialogClose>
            <Button type="submit">가져오기</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
