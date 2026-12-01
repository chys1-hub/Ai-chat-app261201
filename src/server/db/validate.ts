import "server-only";

import type { ChatMessage } from "@/lib/chat/types";
import type { McpServerConfig } from "@/lib/mcp/types";

/** 채팅방·MCP 메타 요청 본문 검증(형식이 틀린 항목은 건너뛰고, 전체 구조가 틀리면 null). */

export const LIMITS = {
  rooms: 50,
  messagesPerRoom: 500,
  mcpServers: 50,
  text: 100_000,
  bodyBytes: 5_000_000,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 2000) => (typeof v === "string" && v.length <= max ? v : null);

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** 본문을 크기 제한 안에서 JSON으로 읽는다. */
export async function readBody(request: Request): Promise<unknown> {
  const text = await request.text().catch(() => "");
  if (!text || text.length > LIMITS.bodyBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseMessage(v: unknown): ChatMessage | null {
  if (!isObj(v)) return null;
  const id = str(v.id, 200);
  const content = str(v.content, LIMITS.text);
  if (!id || content === null || (v.role !== "user" && v.role !== "assistant")) return null;
  return {
    id,
    role: v.role,
    content,
    toolCalls: Array.isArray(v.toolCalls) ? (v.toolCalls as ChatMessage["toolCalls"]) : undefined,
  };
}

export function parseMessages(v: unknown): ChatMessage[] | null {
  if (!Array.isArray(v) || v.length > LIMITS.messagesPerRoom) return null;
  const out = v.map(parseMessage).filter((m): m is ChatMessage => m !== null);
  // 같은 id가 두 번 오면 PK 충돌이 나므로 처음 것만 둔다.
  const seen = new Set<string>();
  return out.filter((m) => !seen.has(m.id) && seen.add(m.id));
}

export function parseTitle(v: unknown): string | null {
  const t = str(v, 200)?.trim();
  return t ? t : null;
}

export function parseServers(v: unknown): McpServerConfig[] | null {
  if (!Array.isArray(v) || v.length > LIMITS.mcpServers) return null;
  const servers: McpServerConfig[] = [];
  const seen = new Set<string>();
  for (const m of v) {
    if (!isObj(m)) continue;
    const id = str(m.id, 200);
    const name = str(m.name, 100)?.trim();
    if (!id || !name || seen.has(id) || (m.transport !== "stdio" && m.transport !== "streamable-http")) continue;
    seen.add(id);
    // env·헤더는 키 이름만 받는다(값은 받더라도 버린다).
    const keys = (list: unknown) =>
      Array.isArray(list)
        ? list.filter(isObj).map((kv) => ({ key: String(kv.key ?? "").slice(0, 200), value: "" })).filter((kv) => kv.key)
        : [];
    servers.push({
      id,
      name,
      transport: m.transport,
      command: str(m.command) ?? "",
      args: Array.isArray(m.args) ? m.args.map(String).slice(0, 100) : [],
      env: keys(m.env),
      url: str(m.url) ?? "",
      headers: keys(m.headers),
    });
  }
  return servers;
}

export type LocalImport = {
  rooms: { title: string; messages: ChatMessage[] }[];
  mcpServers: McpServerConfig[];
};

/** 예전 localStorage 데이터 가져오기 요청 */
export function parseLocalImport(body: unknown): LocalImport | null {
  if (!isObj(body) || !Array.isArray(body.sessions) || body.sessions.length > LIMITS.rooms) return null;
  const rooms: LocalImport["rooms"] = [];
  for (const s of body.sessions) {
    if (!isObj(s)) continue;
    const messages = parseMessages(Array.isArray(s.messages) ? s.messages.slice(0, LIMITS.messagesPerRoom) : null);
    if (!messages?.length) continue;
    rooms.push({ title: parseTitle(s.title) ?? "가져온 대화", messages });
  }
  const mcpServers = parseServers(body.mcpServers ?? []) ?? [];
  return { rooms, mcpServers };
}
