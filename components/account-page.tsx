"use client"

import Link from "next/link"
import { MessageSquare } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAccountPassword } from "@/hooks/use-account-password"
import { useAuth } from "@/hooks/use-auth"

export function AccountPage() {
  const auth = useAuth()
  const form = useAccountPassword()
  if (!auth) return null

  const joined = formatJoined(auth.createdAt)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-8 px-4 py-10">
      <div className="space-y-2">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">마이페이지</h1>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            <MessageSquare aria-hidden="true" />
            채팅
          </Link>
        </header>
        <p className="text-sm text-muted-foreground">
          로그인한 계정의 대화와 MCP 서버만 이 계정에 저장됩니다.
        </p>
      </div>

      <section className="space-y-2 rounded-lg border p-4">
        <h2 className="text-sm font-medium">계정</h2>
        <p className="text-sm break-all">{auth.email}</p>
        {joined ? <p className="text-xs text-muted-foreground">가입 {joined}</p> : null}
      </section>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void form.submit()
        }}
      >
        <div className="space-y-1">
          <h2 className="text-sm font-medium">비밀번호 변경</h2>
          <p className="text-xs text-muted-foreground">6자 이상으로 입력해 주세요.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="account-password">새 비밀번호</Label>
          <Input
            id="account-password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            disabled={form.pending}
            onChange={(event) => form.setPassword(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="account-password-confirm">새 비밀번호 확인</Label>
          <Input
            id="account-password-confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            disabled={form.pending}
            onChange={(event) => form.setConfirm(event.target.value)}
          />
        </div>
        {form.error ? (
          <p role="alert" className="text-sm text-destructive">
            {form.error}
          </p>
        ) : null}
        {form.notice ? (
          <p role="status" className="text-sm text-muted-foreground">
            {form.notice}
          </p>
        ) : null}
        <Button type="submit" disabled={form.pending}>
          {form.pending ? "변경 중…" : "비밀번호 변경"}
        </Button>
      </form>

      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          공용 PC에서는 사용 후 로그아웃하세요.
        </p>
        <Button type="button" variant="outline" onClick={() => void auth.signOut()}>
          로그아웃
        </Button>
      </div>
    </main>
  )
}

function formatJoined(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" })
}
