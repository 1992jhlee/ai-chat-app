import { ChatPage } from "@/app/chat-page"
import { readModelName } from "@/lib/gemini-config"

export default function Home() {
  return <ChatPage model={readModelName()} />
}
