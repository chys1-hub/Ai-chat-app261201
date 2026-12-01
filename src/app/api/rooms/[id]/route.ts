import { apiError, requireUser } from "@/server/db/supabase";
import { deleteRoom, getRoom, saveRoom } from "@/server/db/rooms";
import { isUuid, parseMessages, parseTitle, readBody } from "@/server/db/validate";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => apiError(404, "NOT_FOUND", "채팅방을 찾을 수 없습니다.");

/** 채팅방과 메시지 */
export async function GET(_request: Request, { params }: Ctx): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const room = await getRoom(auth.supabase, id);
    return room ? Response.json(room) : notFound();
  } catch {
    return apiError(502, "DB_ERROR", "채팅방을 불러오지 못했습니다.");
  }
}

/** 채팅방 저장: 없으면 만들고, 메시지는 보낸 목록으로 전체 교체한다. */
export async function PUT(request: Request, { params }: Ctx): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "BAD_REQUEST", "채팅방 id가 올바르지 않습니다.");

  const body = (await readBody(request)) as { title?: unknown; messages?: unknown } | null;
  const title = parseTitle(body?.title);
  const messages = parseMessages(body?.messages);
  if (!title || !messages) return apiError(400, "BAD_REQUEST", "요청 형식이 올바르지 않습니다.");

  try {
    const result = await saveRoom(auth.supabase, id, title, messages);
    return result === "ok" ? Response.json({ ok: true }) : notFound();
  } catch {
    return apiError(502, "DB_ERROR", "대화를 저장하지 못했습니다.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    return (await deleteRoom(auth.supabase, id)) ? new Response(null, { status: 204 }) : notFound();
  } catch {
    return apiError(502, "DB_ERROR", "채팅방을 삭제하지 못했습니다.");
  }
}
