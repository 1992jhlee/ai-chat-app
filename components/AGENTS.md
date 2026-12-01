# Components

## Module Context

화면 컴포넌트와 shadcn/ui 프리미티브를 둔다. 프리미티브는 `ui/`에 있고, 채팅 화면 컴포넌트는 그 옆에 둔다. 데이터 요청과 LLM 호출은 이 디렉터리 밖에서 한다.

## Tech Stack & Constraints

- shadcn/ui `base-nova`. 프리미티브는 `@base-ui/react`다. `@radix-ui/*`를 추가하지 않는다.
- 아이콘은 `lucide-react`만 사용한다.
- 클래스 합성은 `cn` 패키지를 사용한다. `@/lib/utils`가 같은 함수를 재내보낸다.
- variant는 `class-variance-authority`를 사용한다.
- 색과 radius는 `app/globals.css`의 CSS 변수만 사용한다. 컴포넌트에 hex 색을 넣지 않는다.
- 테마는 루트 `components.json`을 따른다. `style`, `baseColor`, `iconLibrary`를 바꾸지 않는다.

## Implementation Patterns

- 레지스트리에 있는 프리미티브는 `pnpm dlx shadcn@latest add <name>`으로 추가한다. 같은 역할을 직접 작성하지 않는다.
- 생성된 `ui/*.tsx`는 CLI 결과를 유지한다. 화면별 차이는 variant 또는 `className`으로 확장한다.
- 앱 컴포넌트 파일명은 kebab-case다. export는 PascalCase다.
- 버튼, 입력, 다이얼로그는 shadcn 프리미티브를 조합한다.
- 로딩과 오류는 props로 받는다. 오류 UI는 문구와 재시도 콜백을 함께 렌더한다.

## Testing Strategy

컴포넌트 테스트 러너는 없다. `pnpm dev`에서 키보드 포커스, 로딩, 오류 표시를 확인한다.

## Local Golden Rules

- Do: 시맨틱 요소와 키보드 조작을 유지한다. 아이콘 전용 버튼에는 접근 가능한 이름을 둔다.
- Don't: 이 디렉터리에서 `fetch`, Gemini, MCP 클라이언트, localStorage를 호출하지 않는다.
- Don't: `components.json`의 `ui` alias 밖으로 프리미티브를 옮기지 않는다.
