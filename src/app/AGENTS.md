# App Router

## Module Context

채팅 화면과 루트 레이아웃. 데이터 페치와 모델 호출은 `src/app/api`에 맡기고, 이 트리는 표시와 입력만 담당한다.

## Tech Stack & Constraints

- 기본은 Server Component. `use client`는 입력, 스트림 구독, `AbortController`, 브라우저 API 접근에만 붙인다.
- 보호 페이지(`/`, `/inspector`)는 서버에서 `getCurrentUser()`로 확인하고 없으면 `/login`으로 보낸다.
- 전역 스타일은 `globals.css` (Tailwind 4, `shadcn/tailwind.css`). 별도 `tailwind.config`는 없다.
- 폰트는 `layout.tsx`의 `next/font` Geist 변수를 유지한다.
- 전역 상태 라이브러리를 추가하지 않는다.

## Implementation Patterns

- 스트림 소비는 같은 출처의 `/api/chat/stream`만. 브라우저에서 Gemini 또는 MCP URL을 열지 않는다.
- 화면은 세 구역으로 나눈다. 헤더(모델, MCP 서버), 타임라인(유저 버블, AI 버블, MCP 결과 카드), 컴포저(텍스트, 전송). `/` 입력은 프롬프트 힌트다.
- 채팅방·MCP 메타는 같은 출처 `/api/rooms*`, `/api/mcp-servers`로 읽고 쓴다(`src/lib/chat/rooms-api.ts`). localStorage 키는 `src/lib/storage.ts` 한 모듈에만 둔다(마지막 방 id, 예전 기록 읽기).
- 파일이 500라인에 가까우면 타임라인, 컴포저, MCP 카드로 쪼갠다.
- 로딩은 스트림 대기와 도구 호출 대기를 구분한다. abort는 오류 메시지로 바꾸지 않는다. 실패에는 문구와 재시도를 둔다.

## Testing Strategy

테스트 스크립트는 없다. `pnpm dev`로 전송, 스트리밍 표시, 중단, 실패 후 재시도를 확인한다. 정적 확인은 `pnpm lint`와 `pnpm exec tsc --noEmit`.

## Local Golden Rules

- Do: 서버 컴포넌트에서 시크릿을 클라이언트로 넘기지 않는다. 빈 타임라인과 오류 상태를 구현한다.
- Do not: 스타터 랜딩의 외부 템플릿 링크를 채팅 기능으로 확장하지 않는다. MVP 착수 시 채팅 셸로 교체한다.
- Do not: 한 세션을 위해 Zustand, Redux, React Query를 추가하지 않는다.
