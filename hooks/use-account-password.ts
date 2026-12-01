"use client"

import { useState } from "react"

import { browserSupabase } from "@/lib/supabase"

export function useAccountPassword() {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit() {
    setError(null)
    setNotice(null)
    if (password.length < 6) {
      setError("비밀번호는 6자 이상이어야 합니다.")
      return
    }
    if (password !== confirm) {
      setError("비밀번호가 서로 다릅니다.")
      return
    }

    setPending(true)
    try {
      const { error: updateError } = await browserSupabase().auth.updateUser({ password })
      if (updateError) {
        setError(passwordMessage(updateError.message))
        return
      }
      setPassword("")
      setConfirm("")
      setNotice("비밀번호를 변경했습니다.")
    } finally {
      setPending(false)
    }
  }

  return {
    password,
    confirm,
    error,
    notice,
    pending,
    setPassword,
    setConfirm,
    submit,
  }
}

function passwordMessage(message: string) {
  const text = message.toLowerCase()
  if (text.includes("different")) return "지금 비밀번호와 다른 비밀번호를 입력해 주세요."
  if (text.includes("password")) return "비밀번호는 6자 이상이어야 합니다."
  if (text.includes("rate limit")) return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."
  return "비밀번호를 변경하지 못했습니다. 다시 시도해 주세요."
}
