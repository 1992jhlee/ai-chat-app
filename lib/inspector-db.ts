import { browserSupabase } from "@/lib/supabase"

export type StoredMcpServer = {
  id: string
  name: string
  transport: "stdio" | "http"
  command: string
  argsText: string
  url: string
  env: { key: string }[]
  headers: { key: string }[]
  connected: boolean
}

export type StoredMcpLibrary = {
  selectedId: string | null
  servers: StoredMcpServer[]
}

type ServerRow = {
  id: string
  name: string
  transport: string
  command: string
  args_text: string
  url: string
  env: { key: string }[] | null
  headers: { key: string }[] | null
  connected: boolean
  selected: boolean
}

export async function fetchMcpServers(): Promise<StoredMcpLibrary> {
  const { data, error } = await browserSupabase()
    .from("mcp_servers")
    .select("id, name, transport, command, args_text, url, env, headers, connected, selected")
    .order("name", { ascending: true })
  if (error) throw new Error("서버 목록을 불러오지 못했습니다.")

  const rows = (data ?? []) as ServerRow[]
  return {
    selectedId: rows.find((row) => row.selected)?.id ?? null,
    servers: rows.map((row) => ({
      id: row.id,
      name: row.name,
      transport: row.transport === "http" ? "http" : "stdio",
      command: row.command,
      argsText: row.args_text,
      url: row.url,
      env: Array.isArray(row.env) ? row.env : [],
      headers: Array.isArray(row.headers) ? row.headers : [],
      connected: row.connected,
    })),
  }
}

export async function saveMcpServers(library: StoredMcpLibrary) {
  const { error } = await browserSupabase().rpc("save_mcp_servers", {
    payload: {
      selectedId: library.selectedId,
      servers: library.servers,
    },
  })
  if (error) throw new Error("서버 목록을 저장하지 못했습니다.")
}
