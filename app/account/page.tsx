import type { Metadata } from "next"

import { AccountPage } from "@/components/account-page"

export const metadata: Metadata = {
  title: "마이페이지",
  description: "로그인한 계정을 확인하고 비밀번호를 변경합니다.",
}

export default function Page() {
  return <AccountPage />
}
