/**
 * localStorage 접근은 이 모듈에서만 한다. 키 문자열을 컴포넌트에 흩뿌리지 않는다.
 * 채팅방·MCP 서버 메타는 이제 계정(Supabase)에 저장한다. 여기에는
 * ① 이 기기에서 마지막으로 연 채팅방 id ② 예전 버전이 남긴 기록 읽기(가져오기용)만 남긴다.
 */
import { sessionTitle } from "@/lib/chat/compact";
import type { ChatMessage } from "@/lib/chat/types";
import type { McpServerConfig } from "@/lib/mcp/types";

const KEYS = {
  activeRoom: "ai-chat:active-room:v2",
  // ---- 예전 버전(읽기 전용) ----
  sessions: "ai-chat:sessions:v1",
  mcpServers: "ai-chat:mcp-servers:v1",
  legacySession: "ai-chat:session:v1",
} as const;

export type LocalSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
};

function isMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    (m.role === "user" || m.role === "assistant") &&
    typeof m.content === "string"
  );
}

function toSession(value: unknown): LocalSession | null {
  if (typeof value !== "object" || value === null) return null;
  const s = value as Record<string, unknown>;
  if (typeof s.id !== "string" || !Array.isArray(s.messages)) return null;
  const messages = s.messages.filter(isMessage);
  if (messages.length === 0) return null;
  return {
    id: s.id,
    title: typeof s.title === "string" && s.title.trim() ? s.title : sessionTitle(messages),
    messages,
    updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : 0,
  };
}

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // 비공개 창, 저장소 차단, 손상된 값
  }
}

/** 예전 버전이 이 브라우저에 남긴 대화(가져오기용) */
export function loadLocalSessions(): LocalSession[] {
  const list = readJson(KEYS.sessions);
  if (Array.isArray(list)) {
    return list.map(toSession).filter((s): s is LocalSession => s !== null);
  }
  const legacy = readJson(KEYS.legacySession) as { messages?: unknown; updatedAt?: unknown } | null;
  const session = legacy ? toSession({ ...legacy, id: "legacy-session" }) : null;
  return session ? [session] : [];
}

/** 예전 버전이 남긴 MCP 서버 메타(값 없음, 가져오기용) */
export function loadLocalMcpServers(): McpServerConfig[] {
  const list = readJson(KEYS.mcpServers);
  if (!Array.isArray(list)) return [];
  return list
    .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
    .filter((s) => typeof s.id === "string" && typeof s.name === "string")
    .map((s) => ({
      id: String(s.id),
      name: String(s.name),
      transport: s.transport === "stdio" ? "stdio" : "streamable-http",
      command: typeof s.command === "string" ? s.command : "",
      args: Array.isArray(s.args) ? s.args.map(String) : [],
      env: Array.isArray(s.env) ? s.env.map((kv: { key?: unknown }) => ({ key: String(kv?.key ?? ""), value: "" })) : [],
      url: typeof s.url === "string" ? s.url : "",
      headers: Array.isArray(s.headers)
        ? s.headers.map((kv: { key?: unknown }) => ({ key: String(kv?.key ?? ""), value: "" }))
        : [],
    }));
}

export function loadActiveRoomId(): string | null {
  try {
    return window.localStorage.getItem(KEYS.activeRoom);
  } catch {
    return null;
  }
}

export function saveActiveRoomId(id: string): void {
  try {
    window.localStorage.setItem(KEYS.activeRoom, id);
  } catch {
    // 무시
  }
}
