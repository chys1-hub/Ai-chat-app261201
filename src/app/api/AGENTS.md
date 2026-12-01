# Route Handlers

## Module Context

Gemini와 MCP의 서버 측 프록시. 브라우저에 키를 내리지 않고, 채팅 스트림과 도구 결과만 반환한다. UI 마크업을 넣지 않는다.

## Tech Stack & Constraints

- Next.js Route Handler (`route.ts`). 런타임에서 `process.env.GEMINI_API_KEY`, `process.env.LLM_MODEL`을 읽는다.
- 기본 모델 공급자는 Gemini. 다른 공급자는 어댑터를 추가할 때만 연결한다.
- 클라이언트 번들에 들어가는 파일에서 LLM SDK를 import하지 않는다.
- ORM과 서버 세션 스토어를 추가하지 않는다. Supabase 클라이언트는 `src/server/db`에만 두고, secret 키를 쓰지 않는다.
- `/api/auth/*`를 뺀 모든 핸들러는 먼저 `requireUser()`를 거친다. DB 접근은 그 사용자 세션 클라이언트로 해서 RLS가 적용되게 한다.

## Implementation Patterns

- 채팅 스트림 경로는 `src/app/api/chat/stream/route.ts`. 응답은 SSE다. 요청의 `AbortSignal`이 끊기면 업스트림 호출도 중단한다.
- 업스트림 401, 403, 429, 5xx는 동일한 JSON 에러 형태(`code`, `message`)로 바꾼다. 원문 응답에 키가 포함되면 전달하지 않는다.
- MCP 호출도 이 트리의 핸들러를 거친다. 도구 인자, 결과, 서버 메타를 로그할 때 시크릿 필드를 마스킹한다.
- 핸들러 하나가 500라인에 가까우면 스트림 인코딩, Gemini 어댑터, MCP 호출을 모듈로 나눈다. 모듈은 서버 전용으로 둔다.

## Testing Strategy

테스트 러너는 없다. `pnpm dev` 뒤에서 스트림 시작, 청크 수신, 클라이언트 abort, 잘못된 키(401/403)와 429를 확인한다. 정적 확인은 `pnpm lint`와 `pnpm exec tsc --noEmit`.

## Local Golden Rules

- Do: 키 누락 시 503과 고정 `code`를 반환한다. 스택과 env 값을 본문에 넣지 않는다.
- Do not: 응답 헤더나 로그에 `GEMINI_API_KEY`를 찍지 않는다.
- Do not: 같은 출처 Next 앱만 쓰는 동안 `Access-Control-Allow-Origin: *`를 추가하지 않는다.
- Do not: MVP 범위 밖 핸들러(결제, 파일 업로드 등)를 선제적으로 만들지 않는다. 계정은 `/api/auth/*`(가입·로그인·인증 메일 재발송·로그아웃)만 둔다.
