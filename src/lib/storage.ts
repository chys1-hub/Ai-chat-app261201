/**
 * localStorage 접근은 이 모듈에서만 한다. 키 문자열을 컴포넌트에 흩뿌리지 않는다.
 * 저장 대상: 채팅 세션 목록(최대 MAX_SESSIONS개)과 마지막으로 연 세션 id. 시크릿은 저장하지 않는다.
 */
import type { ChatMessage } from "@/lib/chat/types";
import type { McpServerConfig } from "@/lib/mcp/types";

const KEYS = {
  sessions: "ai-chat:sessions:v1",
  activeId: "ai-chat:active:v1",
  mcpServers: "ai-chat:mcp-servers:v1",
  /** 단일 세션 시절 키. 처음 한 번 목록으로 옮긴다. */
  legacySession: "ai-chat:session:v1",
} as const;

export const MAX_SESSIONS = 50;
const TITLE_LENGTH = 40;

export type StoredSession = {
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

function toSession(value: unknown): StoredSession | null {
  if (typeof value !== "object" || value === null) return null;
  const s = value as Record<string, unknown>;
  if (typeof s.id !== "string" || !Array.isArray(s.messages)) return null;
  const messages = s.messages.filter(isMessage);
  if (messages.length === 0) return null;
  return {
    id: s.id,
    title: typeof s.title === "string" ? s.title : sessionTitle(messages),
    messages,
    updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : 0,
  };
}

/** 첫 사용자 메시지로 제목을 만든다. */
export function sessionTitle(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === "user")?.content ?? "새 대화";
  const oneLine = first.replace(/\s+/g, " ").trim();
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH)}…` : oneLine;
}

/** 읽기만 한다(여러 번 불려도 같은 결과). 예전 키는 saveSessions가 지운다. */
function migrateLegacy(): StoredSession[] {
  const raw = window.localStorage.getItem(KEYS.legacySession);
  if (!raw) return [];
  const parsed = JSON.parse(raw) as { messages?: unknown; updatedAt?: unknown };
  const session = toSession({ ...parsed, id: "legacy-session" });
  return session ? [session] : [];
}

/** 최근 수정 순으로 정렬된 세션 목록 */
export function loadSessions(): StoredSession[] {
  try {
    const raw = window.localStorage.getItem(KEYS.sessions);
    if (!raw) return migrateLegacy();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(toSession)
      .filter((s): s is StoredSession => s !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return []; // 비공개 창, 저장소 차단, 손상된 값
  }
}

const MAX_STORED_TOOL_TEXT = 4000;

/** 도구 결과의 이미지·오디오 데이터와 긴 텍스트는 저장 용량을 위해 줄인다. */
function compactMessage(m: ChatMessage): ChatMessage {
  if (!m.toolCalls?.length) return m;
  return {
    ...m,
    toolCalls: m.toolCalls.map((t) => ({
      ...t,
      content: t.content?.map((b) =>
        b.type === "image" || b.type === "audio"
          ? { type: "text" as const, text: `[${b.mimeType} — 저장되지 않음]` }
          : b.type === "text" && b.text.length > MAX_STORED_TOOL_TEXT
            ? { ...b, text: `${b.text.slice(0, MAX_STORED_TOOL_TEXT)}\n…(생략)` }
            : b,
      ),
    })),
  };
}

export function saveSessions(sessions: StoredSession[]): void {
  try {
    const compact = sessions
      .slice(0, MAX_SESSIONS)
      .map((s) => ({ ...s, messages: s.messages.map(compactMessage) }));
    window.localStorage.setItem(KEYS.sessions, JSON.stringify(compact));
    window.localStorage.removeItem(KEYS.legacySession);
  } catch {
    // 용량 초과나 차단 시 저장만 건너뛴다.
  }
}

export function loadActiveId(): string | null {
  try {
    return window.localStorage.getItem(KEYS.activeId);
  } catch {
    return null;
  }
}

export function saveActiveId(id: string): void {
  try {
    window.localStorage.setItem(KEYS.activeId, id);
  } catch {
    // 무시
  }
}

// ---- MCP 서버 메타 ----
// env·헤더는 키 이름만 저장하고 값은 저장하지 않는다(시크릿이 들어갈 수 있음).

function isServer(value: unknown): value is McpServerConfig {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    (s.transport === "stdio" || s.transport === "streamable-http")
  );
}

export function loadMcpServers(): McpServerConfig[] {
  try {
    const raw = window.localStorage.getItem(KEYS.mcpServers);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isServer).map((s) => ({
      id: s.id,
      name: s.name,
      transport: s.transport,
      command: typeof s.command === "string" ? s.command : "",
      args: Array.isArray(s.args) ? s.args.map(String) : [],
      env: Array.isArray(s.env) ? s.env.map((kv) => ({ key: String(kv.key), value: "" })) : [],
      url: typeof s.url === "string" ? s.url : "",
      headers: Array.isArray(s.headers)
        ? s.headers.map((kv) => ({ key: String(kv.key), value: "" }))
        : [],
    }));
  } catch {
    return [];
  }
}

export function saveMcpServers(servers: McpServerConfig[]): void {
  const stripValues = (list: McpServerConfig["env"]) => list.map(({ key }) => ({ key, value: "" }));
  try {
    const safe = servers.map((s) => ({ ...s, env: stripValues(s.env), headers: stripValues(s.headers) }));
    window.localStorage.setItem(KEYS.mcpServers, JSON.stringify(safe));
  } catch {
    // 무시
  }
}
