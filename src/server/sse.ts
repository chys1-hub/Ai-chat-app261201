import "server-only";

import type { ChatStreamEvent } from "@/lib/chat/types";

const encoder = new TextEncoder();

export function encodeEvent(event: ChatStreamEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export const SSE_HEADERS: HeadersInit = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  // 프록시(Nginx 등)의 버퍼링을 꺼서 첫 청크가 바로 보이게 한다.
  "X-Accel-Buffering": "no",
};
