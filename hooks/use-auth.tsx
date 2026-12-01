"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import type { Session } from "@supabase/supabase-js"

import { flushChatStorage, resetChatStorage } from "@/lib/chat-storage"
import { flushInspectorServers, resetInspectorStorage } from "@/lib/inspector-storage"
import { browserSupabase } from "@/lib/supabase"

type AuthValue = {
  email: string
  createdAt: string
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function useAuthSession() {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const client = browserSupabase()
    let userId = ""

    const apply = (next: Session | null) => {
      const nextId = next?.user.id ?? ""
      if (userId !== nextId) {
        resetChatStorage()
        resetInspectorStorage()
        userId = nextId
      }
      setSession(next)
      setReady(true)
    }

    void client.auth.getSession().then(({ data }) => apply(data.session))
    const { data } = client.auth.onAuthStateChange((_event, next) => apply(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const value: AuthValue | null = session
    ? {
        email: session.user.email ?? "",
        createdAt: session.user.created_at,
        signOut: async () => {
          await flushChatStorage()
          await flushInspectorServers()
          await browserSupabase().auth.signOut()
        },
      }
    : null

  return { ready, session, value }
}

export function AuthProvider({
  value,
  children,
}: {
  value: AuthValue | null
  children: ReactNode
}) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

type AuthMode = "login" | "signup"

export function useAuthForm() {
  const [mode, setMode] = useState<AuthMode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit() {
    setError(null)
    setNotice(null)
    const address = email.trim()
    if (!address || password.length < 6) {
      setError("이메일과 6자 이상의 비밀번호를 입력해 주세요.")
      return
    }

    setPending(true)
    try {
      const client = browserSupabase()
      if (mode === "signup") {
        const { data, error: signupError } = await client.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (signupError) {
          setError(authMessage(signupError.message))
          return
        }
        if (!data.session) {
          setNotice("가입 메일에서 인증 링크를 누른 뒤 로그인해 주세요.")
          setMode("login")
        }
        return
      }

      const { error: loginError } = await client.auth.signInWithPassword({
        email: address,
        password,
      })
      if (loginError) setError(authMessage(loginError.message))
    } finally {
      setPending(false)
    }
  }

  return {
    mode,
    email,
    password,
    error,
    notice,
    pending,
    setEmail,
    setPassword,
    submit,
    toggleMode: () => {
      setMode(mode === "login" ? "signup" : "login")
      setError(null)
      setNotice(null)
    },
  }
}

function authMessage(message: string) {
  const text = message.toLowerCase()
  if (text.includes("invalid login")) return "이메일 또는 비밀번호가 올바르지 않습니다."
  if (text.includes("email address") || text.includes("validate email")) {
    return "이메일 주소가 올바르지 않습니다."
  }
  if (text.includes("email not confirmed")) {
    return "이메일 인증을 마친 뒤 로그인해 주세요."
  }
  if (text.includes("already")) return "이미 가입된 이메일입니다. 로그인해 주세요."
  if (text.includes("rate limit")) {
    return "인증 메일을 너무 많이 보냈습니다. 잠시 후 다시 시도해 주세요."
  }
  if (text.includes("password")) return "비밀번호는 6자 이상이어야 합니다."
  return "인증을 완료하지 못했습니다. 다시 시도해 주세요."
}
