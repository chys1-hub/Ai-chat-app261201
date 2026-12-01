import "server-only";

import type { ChatRequestBody } from "@/lib/chat/types";

const MAX_MESSAGES = 100;
const MAX_CONTENT_LENGTH = 20_000;
const MAX_MCP_CONNECTIONS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 요청 본문을 검증한다. 올바르지 않으면 null. */
export function parseChatRequest(body: unknown): ChatRequestBody | null {
  if (typeof body !== "object" || body === null) return null;
  const { messages } = body as { messages?: unknown };
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return null;
  }

  const parsed: ChatRequestBody["messages"] = [];
  for (const m of messages) {
    if (typeof m !== "object" || m === null) return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string" || content.length > MAX_CONTENT_LENGTH) return null;
    if (content.trim() === "") continue; // 중단돼 비어 있는 응답 등은 건너뛴다
    parsed.push({ role, content });
  }

  if (parsed.at(-1)?.role !== "user") return null;

  const ids = (body as { mcpConnectionIds?: unknown }).mcpConnectionIds;
  let mcpConnectionIds: string[] = [];
  if (ids !== undefined) {
    if (!Array.isArray(ids) || ids.length > MAX_MCP_CONNECTIONS) return null;
    if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return null;
    mcpConnectionIds = [...new Set(ids as string[])];
  }
  return { messages: parsed, mcpConnectionIds };
}
