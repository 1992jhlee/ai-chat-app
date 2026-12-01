"use client"

import type { ReactNode } from "react"
import Link from "next/link"

import { AuthScreen } from "@/components/auth-screen"
import { Button } from "@/components/ui/button"
import { AuthProvider, useAuth, useAuthSession } from "@/hooks/use-auth"

export function AccountMenu() {
  const auth = useAuth()
  if (!auth) return null
  const { email, signOut } = auth
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Link
        href="/account"
        title={email}
        className="max-w-24 truncate text-xs text-muted-foreground underline-offset-4 hover:underline sm:max-w-40"
      >
        <span className="sr-only">마이페이지 </span>
        {email}
      </Link>
      <Button type="button" variant="ghost" onClick={() => void signOut()}>
        로그아웃
      </Button>
    </div>
  )
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, session, value } = useAuthSession()
  const signedIn = Boolean(ready && session && value)

  return (
    <AuthProvider value={value}>
      {signedIn ? null : ready ? (
        <AuthScreen />
      ) : (
        <p className="m-auto text-sm text-muted-foreground">로그인 상태를 확인하는 중…</p>
      )}
      <div
        key={session?.user.id ?? "signed-out"}
        hidden={!signedIn}
        className={signedIn ? "contents" : undefined}
        inert={!signedIn}
      >
        {children}
      </div>
    </AuthProvider>
  )
}
