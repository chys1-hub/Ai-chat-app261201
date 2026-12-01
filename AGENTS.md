# AGENTS.md

## Operational Commands

패키지 매니저는 `pnpm@12.23.0` (`packageManager`)만 사용한다. npm, yarn, bun으로 설치하거나 스크립트를 실행하지 않는다.

- 설치: `pnpm install`
- 개발 서버: `pnpm dev` (http://localhost:3000)
- 린트: `pnpm lint`
- 타입 체크: `pnpm exec tsc --noEmit`
- 프로덕션 빌드: `pnpm build`
- 프로덕션 실행: `pnpm start`

`package.json`에 `typecheck`, `format`, `test` 스크립트는 없다. 없는 스크립트를 호출하지 말고, 위 명령을 쓴다. 테스트 러너를 추가하는 작업은 요청이 있을 때만 한다.

환경 변수는 `.env.local`. 키 이름: `GEMINI_API_KEY`, `GEMINI_MODEL`(또는 `LLM_MODEL`), `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. `.gitignore`가 `.env*`를 무시한다.

## Golden Rules

### Immutable

- Gemini와 MCP 호출은 Route Handler에서만 한다. 브라우저에서 해당 엔드포인트로 직접 요청하지 않는다.
- API 키, 토큰, MCP 시크릿은 `.env.local` 또는 서버 런타임에만 둔다. 소스와 localStorage에 넣지 않는다.
- 인증: Supabase 이메일+비밀번호, 이메일 인증 필수. 익명 로그인은 쓰지 않는다. 로그인해야 채팅·인스펙터·모든 `/api/*`(단, `/api/auth/*` 제외)를 쓸 수 있다.
- 영속화: 채팅방·메시지·MCP 서버 메타(시크릿 값 제외)는 Supabase에 사용자별로 저장한다(`chat_rooms`, `chat_messages`, `mcp_servers`, RLS로 본인 행만). localStorage는 이 기기에서 마지막으로 연 방 id와, 예전 버전 기록 읽기(가져오기용)에만 쓴다. ORM은 넣지 않는다.
- Supabase 접속은 서버(`src/server/db`)에서만, publishable 키 + 사용자 세션(httpOnly 쿠키)으로 한다. secret 키는 쓰지 않는다. 브라우저는 Supabase를 직접 호출하지 않는다.
- `src/proxy.ts`는 세션 쿠키 갱신과 낙관적 리다이렉트만 한다. 실제 권한 확인은 각 Route Handler(`requireUser`)와 서버 컴포넌트(`getCurrentUser`)가 한다. MCP 연결은 연 사용자만 쓸 수 있다(`ownerId`).
- 스키마 변경은 `supabase/migrations/`의 SQL 파일로 남긴다. 에이전트는 사용자가 요청한 경우에만 Supabase MCP로 그 파일을 적용하고, 적용 전에 SQL을 보여 준다. 사용자 데이터의 가져오기·삭제는 에이전트가 실행하지 않는다(앱 버튼으로 사용자가 실행).
- 소스 파일은 500라인 이하. 넘기 전에 분리한다.

### Do

- 요청된 MVP만 구현한다.
- 채팅 스트림은 `GET` 또는 `POST` SSE `/api/chat/stream`. 클라이언트는 `AbortController`로 취소할 수 있어야 한다.
- 401, 403, 429, 5xx는 안정적인 에러 코드와 사용자용 메시지로 매핑한다.
- UI는 shadcn/ui, Tailwind CSS 4, Lucide. 상태는 React state와 훅. 전역 스토어는 한 세션으로 부족할 때만 제안한다.
- 화면 구조: 상단 모델/서버 관리, 본문 타임라인(유저 버블, AI 버블, MCP 결과 카드), 하단 입력. 입력의 `/`는 프롬프트 힌트 전용이다.
- 오류 상태에는 문구와 재시도 액션을 둔다. 스트리밍은 첫 청크가 빨리 보이게 한다.
- 채팅 화면에는 공용 PC에서는 사용 후 로그아웃하라는 배너를 둔다.
- 로그는 키, 토큰, Authorization 값을 마스킹한다.

### Do not

- `README.md`의 npm, yarn, bun 예시대로 패키지 매니저를 바꾸지 않는다.
- 클라이언트 컴포넌트에 Gemini SDK나 MCP 전송 코드를 넣지 않는다.
- 기능 플래그 없이 CORS를 `*`로 열지 않는다. 기본은 같은 출처의 Next 앱이다.

## Project Context

브라우저에서 MCP 서버를 연결하고 Gemini로 대화하는 MCP Host이자 Client다. FE와 BE는 Next.js App Router 하나다.

스택: Next.js 16.4.6, React 19.3, TypeScript(`strict`), Tailwind CSS 4.3, shadcn `base-nova`(`@base-ui/react`), Lucide, pnpm 12. LLM은 Gemini, 서버 전용. 배포 대상은 Vercel이며 SSE가 동작해야 한다.

## Standards & References

- import 별칭 `@/*`는 `src/*`. UI 별칭은 `components.json`을 따른다.
- 클래스 결합은 `cn` 패키지. `src/lib/utils.ts`가 같은 함수를 다시 export한다.
- UI 프리미티브는 `pnpm dlx shadcn@latest add <component>`로 추가한다. `src/components/ui`를 손으로 복제하지 않는다.
- 커밋은 사용자가 명시할 때만. 메시지는 이유 한 문장. `.env*`는 커밋하지 않는다.
- 유지보수: 규칙과 코드가 어긋나면, 코드를 규칙에 맞추기 전에 이 파일의 업데이트를 제안한다.

## Context Map

- **[채팅 UI (App Router)](./src/app/AGENTS.md)** — 페이지, 레이아웃, 클라이언트 채팅 상태.
- **[LLM과 MCP (Route Handler)](./src/app/api/AGENTS.md)** — Gemini, MCP 프록시, SSE.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
