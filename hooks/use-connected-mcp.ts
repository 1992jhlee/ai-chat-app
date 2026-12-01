"use client"

import { useSyncExternalStore } from "react"

import {
  connectedMcpServerServerSnapshot,
  connectedMcpServerSnapshot,
  subscribeConnectedMcpServers,
} from "@/lib/connected-mcp"

export function useConnectedMcpServers() {
  return useSyncExternalStore(
    subscribeConnectedMcpServers,
    connectedMcpServerSnapshot,
    connectedMcpServerServerSnapshot,
  )
}
