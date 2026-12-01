import { browserSupabase } from "@/lib/supabase"

export async function authJsonHeaders() {
  const { data } = await browserSupabase().auth.getSession()
  const token = data.session?.access_token
  if (!token) {
    throw new Error("로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요.")
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  }
}
