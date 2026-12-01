"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuthForm } from "@/hooks/use-auth"

export function AuthScreen() {
  const form = useAuthForm()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">
          {form.mode === "login" ? "로그인" : "회원가입"}
        </h1>
        <p className="text-sm text-muted-foreground">
          이메일 인증을 마친 계정으로 채팅을 사용할 수 있습니다.
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void form.submit()
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="auth-email">이메일</Label>
          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={form.email}
            disabled={form.pending}
            onChange={(event) => form.setEmail(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="auth-password">비밀번호</Label>
          <Input
            id="auth-password"
            type="password"
            autoComplete={form.mode === "login" ? "current-password" : "new-password"}
            value={form.password}
            disabled={form.pending}
            onChange={(event) => form.setPassword(event.target.value)}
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
        <Button type="submit" className="w-full" disabled={form.pending}>
          {form.pending ? "처리 중…" : form.mode === "login" ? "로그인" : "회원가입"}
        </Button>
      </form>
      <button
        type="button"
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        onClick={form.toggleMode}
      >
        {form.mode === "login" ? "계정이 없으면 회원가입" : "이미 계정이 있으면 로그인"}
      </button>
    </main>
  )
}
