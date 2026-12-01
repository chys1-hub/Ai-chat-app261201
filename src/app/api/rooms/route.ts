import { apiError, requireUser } from "@/server/db/supabase";
import { listRooms } from "@/server/db/rooms";

/** 내 채팅방 목록(최근 수정순) */
export async function GET(): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  try {
    return Response.json({ rooms: await listRooms(auth.supabase) });
  } catch {
    return apiError(502, "DB_ERROR", "채팅방 목록을 불러오지 못했습니다.");
  }
}
