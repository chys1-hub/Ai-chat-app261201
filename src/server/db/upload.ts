import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { ChatMessage } from "@/lib/chat/types";
import type { McpServerConfig } from "@/lib/mcp/types";
import type { StoredSession } from "@/lib/storage";

export type UploadPayload = {
  sessions: StoredSession[];
  activeSessionId: string | null;
  mcpServers: McpServerConfig[];
};

export type UploadSummary = { sessions: number; messages: number; mcpServers: number };

const LIMITS = { sessions: 50, messagesPerSession: 500, mcpServers: 50, text: 100_000 } as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 2000) => (typeof v === "string" && v.length <= max ? v : null);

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

/** 요청 본문 검증. 형식이 틀린 항목은 건너뛰고, 전체 구조가 틀리면 null. */
export function parseUploadPayload(body: unknown): UploadPayload | null {
  if (!isObj(body) || !Array.isArray(body.sessions) || !Array.isArray(body.mcpServers)) return null;
  if (body.sessions.length > LIMITS.sessions || body.mcpServers.length > LIMITS.mcpServers) return null;

  const sessions: StoredSession[] = [];
  for (const s of body.sessions) {
    if (!isObj(s) || !Array.isArray(s.messages)) continue;
    const id = str(s.id, 200);
    if (!id) continue;
    const messages = s.messages
      .slice(0, LIMITS.messagesPerSession)
      .map(parseMessage)
      .filter((m): m is ChatMessage => m !== null);
    sessions.push({
      id,
      title: str(s.title, 500) ?? "새 대화",
      updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : Date.now(),
      messages,
    });
  }

  const mcpServers: McpServerConfig[] = [];
  for (const m of body.mcpServers) {
    if (!isObj(m)) continue;
    const id = str(m.id, 200);
    const name = str(m.name, 100);
    if (!id || !name || (m.transport !== "stdio" && m.transport !== "streamable-http")) continue;
    const keys = (list: unknown) =>
      Array.isArray(list) ? list.filter(isObj).map((kv) => ({ key: String(kv.key ?? ""), value: "" })) : [];
    mcpServers.push({
      id,
      name,
      transport: m.transport,
      command: str(m.command) ?? "",
      args: Array.isArray(m.args) ? m.args.map(String).slice(0, 100) : [],
      env: keys(m.env), // 값은 받더라도 버린다
      url: str(m.url) ?? "",
      headers: keys(m.headers),
    });
  }

  const active = str(body.activeSessionId, 200);
  return { sessions, activeSessionId: active, mcpServers };
}

/** 같은 데이터를 다시 올려도 중복되지 않게 (user_id, id) 기준 upsert. RLS로 본인 행에만 쓴다. */
export async function uploadAll(
  supabase: SupabaseClient,
  userId: string,
  payload: UploadPayload,
): Promise<UploadSummary> {
  const sessionRows = payload.sessions.map((s) => ({
    user_id: userId,
    id: s.id,
    title: s.title,
    updated_at: new Date(s.updatedAt).toISOString(),
  }));
  const messageRows = payload.sessions.flatMap((s) =>
    s.messages.map((m, position) => ({
      user_id: userId,
      session_id: s.id,
      id: m.id,
      position,
      role: m.role,
      content: m.content,
      tool_calls: m.toolCalls?.length ? m.toolCalls : null,
    })),
  );
  const serverRows = payload.mcpServers.map((m) => ({
    user_id: userId,
    id: m.id,
    name: m.name,
    transport: m.transport,
    command: m.command,
    args: m.args,
    env_keys: m.env.map((kv) => kv.key).filter(Boolean),
    url: m.url,
    header_keys: m.headers.map((kv) => kv.key).filter(Boolean),
  }));

  const check = (label: string, error: { message: string } | null) => {
    if (error) throw new Error(`${label}: ${error.message}`);
  };

  if (sessionRows.length) {
    check("chat_sessions", (await supabase.from("chat_sessions").upsert(sessionRows, { onConflict: "user_id,id" })).error);
  }
  for (let i = 0; i < messageRows.length; i += 500) {
    const chunk = messageRows.slice(i, i + 500);
    check("chat_messages", (await supabase.from("chat_messages").upsert(chunk, { onConflict: "user_id,id" })).error);
  }
  if (serverRows.length) {
    check("mcp_servers", (await supabase.from("mcp_servers").upsert(serverRows, { onConflict: "user_id,id" })).error);
  }
  check(
    "user_prefs",
    (
      await supabase
        .from("user_prefs")
        .upsert(
          { user_id: userId, active_session_id: payload.activeSessionId, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        )
    ).error,
  );

  return { sessions: sessionRows.length, messages: messageRows.length, mcpServers: serverRows.length };
}
