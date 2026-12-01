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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

type ExportDialogProps = {
  open: boolean
  config: string
  onOpenChange: (open: boolean) => void
}

export function ExportDialog({ open, config, onOpenChange }: ExportDialogProps) {
  const [notice, setNotice] = useState<string | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(config)
      setNotice("복사했습니다.")
    } catch {
      setNotice("복사하지 못했습니다.")
    }
  }

  function download() {
    const blob = new Blob([config], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "mcp.json"
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setNotice("mcp.json을 저장했습니다.")
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setNotice(null)
        onOpenChange(next)
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>설정 내보내기</DialogTitle>
          <DialogDescription>
            환경 변수와 헤더가 포함될 수 있습니다. 파일을 공유하기 전에 확인하세요.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          <Label htmlFor="inspector-export-json">JSON</Label>
          <Textarea
            id="inspector-export-json"
            readOnly
            value={config}
            spellCheck={false}
            className="min-h-48 flex-1 font-mono text-xs"
          />
          {notice ? (
            <p role="status" className="text-xs text-muted-foreground">
              {notice}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            닫기
          </DialogClose>
          <Button type="button" variant="outline" onClick={() => void copy()}>
            복사
          </Button>
          <Button type="button" onClick={download}>
            다운로드
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
