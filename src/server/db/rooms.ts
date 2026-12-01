import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { compactMessage } from "@/lib/chat/compact";
import type { ChatMessage, RoomDetail, RoomSummary } from "@/lib/chat/types";
import { LIMITS } from "@/server/db/validate";

/**
 * 채팅방·메시지 저장소. 모든 쿼리는 사용자 세션이 걸린 클라이언트로 실행되어 RLS가 본인 행만 허용한다.
 * 오류는 원문을 로그에만 남기고 호출부에는 Error로 던진다.
 */

type RoomRow = { id: string; title: string; updated_at: string };
type MessageRow = { id: string; role: ChatMessage["role"]; content: string; tool_calls: ChatMessage["toolCalls"] | null };

function fail(action: string, error: { message: string; code?: string }): never {
  console.error(`[db] ${action} failed: ${error.code ?? ""} ${error.message.slice(0, 200)}`);
  throw new Error(`${action} failed`);
}

const toSummary = (r: RoomRow): RoomSummary => ({ id: r.id, title: r.title, updatedAt: Date.parse(r.updated_at) });

export async function listRooms(supabase: SupabaseClient): Promise<RoomSummary[]> {
  const { data, error } = await supabase
    .from("chat_rooms")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(LIMITS.rooms);
  if (error) fail("listRooms", error);
  return (data as RoomRow[]).map(toSummary);
}

/** 없거나 남의 방이면 null(RLS로 안 보임) */
export async function getRoom(supabase: SupabaseClient, id: string): Promise<RoomDetail | null> {
  const { data: room, error } = await supabase
    .from("chat_rooms")
    .select("id, title, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) fail("getRoom", error);
  if (!room) return null;

  const { data: rows, error: msgError } = await supabase
    .from("chat_messages")
    .select("id, role, content, tool_calls")
    .eq("room_id", id)
    .order("position", { ascending: true });
  if (msgError) fail("getRoomMessages", msgError);

  const messages = (rows as MessageRow[]).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    ...(m.tool_calls ? { toolCalls: m.tool_calls } : {}),
  }));
  return { ...toSummary(room as RoomRow), messages };
}

/** 방 생성/갱신 + 메시지 전체 교체(한 트랜잭션). 남의 방 id면 실패한다. */
export async function saveRoom(
  supabase: SupabaseClient,
  id: string,
  title: string,
  messages: ChatMessage[],
): Promise<"ok" | "forbidden"> {
  const payload = messages.map(compactMessage).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    tool_calls: m.toolCalls?.length ? m.toolCalls : null,
  }));
  const { error } = await supabase.rpc("save_chat_room", { p_room: id, p_title: title, p_messages: payload });
  if (!error) return "ok";
  // 42501: 다른 사용자의 방 id(함수의 room not found 또는 RLS 위반)
  if (error.code === "42501") return "forbidden";
  fail("saveRoom", error);
}

export async function deleteRoom(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("chat_rooms").delete().eq("id", id).select("id");
  if (error) fail("deleteRoom", error);
  return (data?.length ?? 0) > 0;
}
