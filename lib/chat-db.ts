import type { ChatMessage } from "@/lib/chat-types"
import { browserSupabase } from "@/lib/supabase"

export type StoredSession = {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: string
  updatedAt: string
}

export type StoredLibrary = {
  activeId: string
  sessions: StoredSession[]
}

type SessionRow = {
  id: string
  title: string
  is_active: boolean
  created_at: string
  updated_at: string
}

type MessageRow = {
  id: string
  session_id: string
  position: number
  role: string
  content: string
  notice: string | null
  tools: ChatMessage["tools"] | null
}

export async function fetchChatLibrary(): Promise<StoredLibrary | null> {
  const db = browserSupabase()
  const sessions = await db
    .from("chat_sessions")
    .select("id, title, is_active, created_at, updated_at")
    .order("updated_at", { ascending: false })
  if (sessions.error) throw new Error("대화를 불러오지 못했습니다.")

  const rows = (sessions.data ?? []) as SessionRow[]
  if (rows.length === 0) return null

  const messages = await db
    .from("chat_messages")
    .select("id, session_id, position, role, content, notice, tools")
    .order("position", { ascending: true })
  if (messages.error) throw new Error("대화를 불러오지 못했습니다.")

  const bySession = new Map<string, ChatMessage[]>()
  for (const row of (messages.data ?? []) as MessageRow[]) {
    const list = bySession.get(row.session_id) ?? []
    list.push({
      id: row.id,
      role: row.role === "assistant" ? "assistant" : "user",
      content: row.content,
      ...(row.notice ? { notice: row.notice } : {}),
      ...(row.tools ? { tools: row.tools } : {}),
    })
    bySession.set(row.session_id, list)
  }

  const active = rows.find((row) => row.is_active) ?? rows[0]
  return {
    activeId: active.id,
    sessions: rows.map((row) => ({
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages: bySession.get(row.id) ?? [],
    })),
  }
}

export async function saveChatLibrary(library: StoredLibrary) {
  const payload = {
    activeId: library.activeId,
    sessions: library.sessions.map((session) => ({
      id: session.id,
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messages: session.messages.map((message, position) => ({
        id: message.id,
        position,
        role: message.role,
        content: message.content,
        ...(message.notice ? { notice: message.notice } : {}),
        ...(message.tools ? { tools: message.tools } : {}),
      })),
    })),
  }
  const { error } = await browserSupabase().rpc("save_chat_library", { payload })
  if (error) throw new Error("대화를 저장하지 못했습니다.")
}
