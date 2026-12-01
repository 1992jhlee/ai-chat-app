# AGENTS.md

## Operational Commands

패키지 매니저는 pnpm만 사용한다. npm, yarn, bun은 사용하지 않는다.

- 설치: `pnpm install`
- 개발 서버: `pnpm dev`
- 빌드: `pnpm build`
- 프로덕션 실행: `pnpm start`
- 린트: `pnpm lint`
- 타입 체크: `pnpm exec tsc --noEmit`
- UI 프리미티브 추가: `pnpm dlx shadcn@latest add <name>`

`format`, `test` 스크립트는 없다. 없는 스크립트를 package.json에 임의로 추가하지 않는다.

환경 변수는 `.env.local`만 사용한다. 예상 키는 `GEMINI_API_KEY`, `LLM_MODEL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`이다. 이 파일을 커밋하지 않는다. service role 키는 클라이언트에 두지 않는다.

## Golden Rules

### Immutable

- Next.js App Router 단일 앱이다. 별도 백엔드 서버를 만들지 않는다.
- Gemini와 MCP는 서버에서만 호출한다. 브라우저가 호출하는 외부 API는 Supabase publishable 키뿐이다.
- API 키를 소스, 로그, localStorage에 넣지 않는다. service role 키는 클라이언트에 두지 않는다.
- 저장소는 Supabase다. 로그인한 사용자의 채팅 세션과 MCP 서버 메타(비밀값 제외)만 그 사용자에게 보인다. ORM은 두지 않고, 스키마 변경은 Supabase MCP 마이그레이션으로 한다.
- 요청된 MVP 범위만 구현한다.
- 파일은 500줄 이하로 유지한다. 넘기면 모듈로 분리한다.

### Do

- 서버 로직은 `app/api` Route Handler에 둔다. 채팅 스트림은 `app/api/chat/stream`에서 SSE로 보내고, 클라이언트는 AbortController로 취소할 수 있게 한다.
- LLM 오류 401, 403, 429, 5xx는 통일된 코드와 사용자용 메시지로 바꾼다.
- 상태는 React state와 작은 훅만 사용한다. 전역 스토어는 같은 상태가 여러 라우트에 필요할 때만 도입한다.
- UI는 shadcn/ui, Tailwind CSS, Lucide를 사용한다. 구현 규칙은 [components/AGENTS.md](./components/AGENTS.md)를 따른다.
- 채팅 화면은 상단 모델/서버 관리, 본문 타임라인(유저/AI 버블, MCP 결과 카드), 하단 입력으로 구성한다. 입력의 `/`는 프롬프트 힌트이며 명령으로 실행하지 않는다.
- 스트리밍은 첫 청크를 빨리 보여주고 로딩 상태를 명확히 한다. 오류에는 원인 문구와 재시도 동작을 둔다.
- 로그인한 계정의 데이터를 쓰는 화면에 공용 PC에서는 로그아웃하라는 경고를 표시한다.
- 로그에서 키, 토큰, 프롬프트 원문을 마스킹한다.

### Don't

- README의 npm, yarn, bun 예시를 따르지 않는다.
- `next.config.ts`의 `cacheComponents`, `partialPrefetching`을 끄지 않는다. 채팅 스트림 라우트는 캐시하지 않는다.
- Radix 패키지를 추가하지 않는다. shadcn 베이스는 Base UI다.
- 배포 대상을 Vercel 밖으로 옮기지 않는다. SSE가 동작해야 한다.

## Project Context

MCP 서버를 붙일 수 있는 Gemini 채팅 호스트다. 브라우저가 모델과 MCP에 직접 닿지 않고, Next.js 서버가 프록시한다.

Tech stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui base-nova, Base UI, Lucide, pnpm, Gemini API, Supabase, Vercel.

## Standards & References

- TypeScript `strict`. import alias는 `@/*`.
- 컴포넌트와 훅은 한 가지 역할만 가진다.
- 커밋 메시지는 Conventional Commits (`feat:`, `fix:`, `chore:`)다. 제목은 변경 이유를 한 문장으로 쓴다.
- `.env.local`과 시크릿 파일은 커밋하지 않는다.
- 규칙과 코드가 어긋나면 작업을 멈추고 이 파일 또는 해당 하위 `AGENTS.md`의 수정을 제안한다.
