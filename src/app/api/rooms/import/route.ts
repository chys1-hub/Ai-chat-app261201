import { apiError, requireUser } from "@/server/db/supabase";
import { listServers, replaceServers } from "@/server/db/mcp-servers";
import { saveRoom } from "@/server/db/rooms";
import { LIMITS, parseLocalImport, readBody } from "@/server/db/validate";

/**
 * 이 브라우저의 예전 localStorage 기록을 내 계정으로 가져온다(사용자가 버튼으로 실행).
 * 대화는 새 채팅방으로 추가하고, MCP 서버는 이미 있는 id를 건너뛰고 뒤에 붙인다.
 */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const payload = parseLocalImport(await readBody(request));
  if (!payload) return apiError(400, "BAD_REQUEST", "가져올 데이터 형식이 올바르지 않습니다.");

  try {
    let messages = 0;
    for (const room of payload.rooms) {
      await saveRoom(auth.supabase, crypto.randomUUID(), room.title, room.messages);
      messages += room.messages.length;
    }

    const existing = await listServers(auth.supabase);
    const ids = new Set(existing.map((s) => s.id));
    const added = payload.mcpServers.filter((s) => !ids.has(s.id));
    if (added.length) await replaceServers(auth.supabase, [...existing, ...added].slice(0, LIMITS.mcpServers));

    console.info(`[import] user=${auth.user.id.slice(0, 8)}… rooms=${payload.rooms.length} messages=${messages} mcp=${added.length}`);
    return Response.json({ ok: true, rooms: payload.rooms.length, messages, mcpServers: added.length });
  } catch {
    return apiError(502, "DB_ERROR", "가져오기에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }
}
