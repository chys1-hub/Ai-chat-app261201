/** 클라이언트와 서버가 함께 쓰는 채팅 타입. 런타임 의존성 없음. */
import type { McpContentBlock } from "@/lib/mcp/types";

export type ChatRole = "user" | "assistant";

/** AI 응답 중 실행된 MCP 도구 호출(타임라인의 MCP 결과 카드) */
export type ToolCallRecord = {
  id: string;
  server: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "done" | "error";
  content?: McpContentBlock[];
  structured?: unknown;
  error?: string;
  durationMs?: number;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  toolCalls?: ToolCallRecord[];
};

/** POST /api/chat/stream 요청 본문 */
export type ChatRequestBody = {
  messages: Pick<ChatMessage, "role" | "content">[];
  /** 이 대화에서 쓸 MCP 연결(연결된 서버의 도구가 모델에 제공된다) */
  mcpConnectionIds?: string[];
};

export type ChatErrorCode =
  | "BAD_REQUEST"
  | "MISSING_API_KEY"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "QUOTA_EXCEEDED"
  | "UPSTREAM_ERROR"
  | "NETWORK_ERROR"
  | "UNKNOWN";

export type ChatError = {
  code: ChatErrorCode;
  message: string;
};

/** SSE `data:` 한 줄에 담기는 이벤트 */
export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "tool_call"; call: Pick<ToolCallRecord, "id" | "server" | "name" | "args"> }
  | {
      type: "tool_result";
      id: string;
      ok: boolean;
      content?: McpContentBlock[];
      structured?: unknown;
      error?: string;
      durationMs: number;
    }
  | { type: "done" }
  | { type: "error"; error: ChatError };

/** 채팅방 목록 항목(GET /api/rooms) */
export type RoomSummary = { id: string; title: string; updatedAt: number };

/** 채팅방 상세(GET /api/rooms/[id]) */
export type RoomDetail = RoomSummary & { messages: ChatMessage[] };
