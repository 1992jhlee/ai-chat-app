import type { Metadata } from "next"

import { InspectorPage } from "@/components/inspector/inspector-page"

export const metadata: Metadata = {
  title: "MCP Inspector",
  description: "MCP 서버의 Tools, Resources, Prompts를 확인하고 테스트합니다.",
}

export default function Page() {
  return <InspectorPage />
}
