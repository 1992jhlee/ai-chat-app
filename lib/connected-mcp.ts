import {
  readInspectorServers,
  subscribeInspectorServers,
} from "@/lib/inspector-storage"
import type { ChatMcpServer } from "@/lib/chat-types"

const emptyServers: ChatMcpServer[] = []
let cached: ChatMcpServer[] = emptyServers
let cachedKey = ""

export function readConnectedMcpServers() {
  if (typeof window === "undefined") return emptyServers
  const stored = readInspectorServers()
  const servers = stored.servers
    .filter((server) => stored.connectedIds.includes(server.id))
    .map((server) => ({ id: server.id, name: server.name }))
  const key = JSON.stringify(servers)
  if (key === cachedKey) return cached
  cachedKey = key
  cached = servers
  return cached
}

export function subscribeConnectedMcpServers(listener: () => void) {
  return subscribeInspectorServers(() => {
    cachedKey = ""
    listener()
  })
}

export function connectedMcpServerSnapshot() {
  return readConnectedMcpServers()
}

export function connectedMcpServerServerSnapshot() {
  return emptyServers
}
