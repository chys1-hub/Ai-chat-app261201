/** 브라우저에서 같은 출처의 /api/chat/stream SSE를 읽는다. */
import type { ChatError, ChatMessage, ChatRequestBody, ChatStreamEvent } from "@/lib/chat/types";

export class ChatStreamError extends Error {
  constructor(readonly error: ChatError) {
    super(error.message);
    this.name = "ChatStreamError";
  }
}

const FALLBACK: Record<number, ChatError> = {
  429: { code: "RATE_LIMITED", message: "요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요." },
};

async function readError(res: Response): Promise<ChatError> {
  try {
    const body = (await res.json()) as Partial<ChatError>;
    if (body.code && body.message) return { code: body.code, message: body.message };
  } catch {
    // JSON이 아닌 응답
  }
  return FALLBACK[res.status] ?? { code: "UNKNOWN", message: "알 수 없는 오류가 발생했습니다." };
}

function parseEvent(block: string): ChatStreamEvent | null {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;
  try {
    return JSON.parse(data) as ChatStreamEvent;
  } catch {
    return null;
  }
}

/**
 * 이벤트(텍스트 조각, 도구 호출·결과)마다 onEvent를 부른다. signal로 취소하면 AbortError를 던진다.
 * 서버/네트워크 오류는 ChatStreamError로 던진다.
 */
export async function streamChat(
  messages: ChatMessage[],
  onEvent: (event: Exclude<ChatStreamEvent, { type: "done" } | { type: "error" }>) => void,
  signal: AbortSignal,
  mcpConnectionIds: string[] = [],
): Promise<void> {
  const body: ChatRequestBody = {
    messages: messages.map(({ role, content }) => ({ role, content })),
    ...(mcpConnectionIds.length > 0 ? { mcpConnectionIds } : {}),
  };

  let res: Response;
  try {
    res = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ChatStreamError({ code: "NETWORK_ERROR", message: "네트워크 연결을 확인해 주세요." });
  }

  if (!res.ok || !res.body) throw new ChatStreamError(await readError(res));

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;

    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const event = parseEvent(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      if (!event) continue;
      if (event.type === "error") throw new ChatStreamError(event.error);
      if (event.type === "done") return;
      onEvent(event);
    }
  }

  // done 없이 끊긴 경우
  throw new ChatStreamError({
    code: "NETWORK_ERROR",
    message: "응답이 중간에 끊겼습니다. 다시 시도해 주세요.",
  });
}
