import type { ChatStreamEvent } from "@/lib/chat/types";
import { runChatTurn } from "@/server/chat/agent";
import { parseChatRequest } from "@/server/chat-request";
import {
  chatError,
  logUpstreamError,
  mapUpstreamError,
  toPublicError,
  type MappedError,
} from "@/server/llm/errors";
import { requireUser } from "@/server/db/supabase";
import { getApiKey } from "@/server/llm/gemini";
import { encodeEvent, SSE_HEADERS } from "@/server/sse";

function jsonError(mapped: MappedError): Response {
  return Response.json(toPublicError(mapped), { status: mapped.status });
}

function isAbort(err: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (err instanceof Error && err.name === "AbortError");
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(chatError("MISSING_API_KEY", 503));

  const body = parseChatRequest(await request.json().catch(() => null));
  if (!body) return jsonError(chatError("BAD_REQUEST", 400));

  const { signal } = request;
  const events = runChatTurn({ apiKey, userId: auth.user.id, body, signal });

  // 첫 Gemini 호출의 HTTP 오류는 첫 이벤트 전에 터지므로, 여기서 잡아 상태 코드와 JSON으로 응답한다.
  let first: IteratorResult<ChatStreamEvent>;
  try {
    first = await events.next();
  } catch (err) {
    if (isAbort(err, signal)) return new Response(null, { status: 499 });
    const mapped = mapUpstreamError(err);
    logUpstreamError(err, mapped);
    return jsonError(mapped);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (!first.done) {
          controller.enqueue(encodeEvent(first.value));
          for await (const event of events) controller.enqueue(encodeEvent(event));
        }
        controller.enqueue(encodeEvent({ type: "done" }));
      } catch (err) {
        if (!isAbort(err, signal)) {
          const mapped = mapUpstreamError(err);
          logUpstreamError(err, mapped);
          controller.enqueue(encodeEvent({ type: "error", error: toPublicError(mapped) }));
        }
      } finally {
        try {
          controller.close();
        } catch {
          // 클라이언트가 먼저 끊은 경우 이미 닫혀 있다.
        }
      }
    },
    async cancel() {
      // 클라이언트가 연결을 끊으면 업스트림 생성과 도구 실행도 멈춘다.
      await events.return(undefined);
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
