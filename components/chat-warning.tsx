import { AlertTriangle } from "lucide-react"

type ChatWarningProps = {
  storageFailed: boolean
}

export function ChatWarning({ storageFailed }: ChatWarningProps) {
  return (
    <div className="flex gap-2 border-b bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p>
          대화는 로그인한 계정에 저장됩니다. 공용 PC에서는 사용 후 로그아웃하세요.
          비밀번호나 개인정보를 입력하지 마세요.
        </p>
        {storageFailed ? (
          <p role="status">대화 내용을 데이터베이스에 저장하지 못했습니다.</p>
        ) : null}
      </div>
    </div>
  )
}
