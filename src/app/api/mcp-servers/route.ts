import { apiError, requireUser } from "@/server/db/supabase";
import { listServers, replaceServers } from "@/server/db/mcp-servers";
import { parseServers, readBody } from "@/server/db/validate";

/** 내 MCP 서버 메타(키 이름만, 값 없음) */
export async function GET(): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  try {
    return Response.json({ servers: await listServers(auth.supabase) });
  } catch {
    return apiError(502, "DB_ERROR", "MCP 서버 목록을 불러오지 못했습니다.");
  }
}

/** 목록 전체 교체. env·헤더 값은 받아도 버린다. */
export async function PUT(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const servers = parseServers(((await readBody(request)) as { servers?: unknown } | null)?.servers);
  if (!servers) return apiError(400, "BAD_REQUEST", "요청 형식이 올바르지 않습니다.");
  try {
    await replaceServers(auth.supabase, servers);
    return Response.json({ ok: true });
  } catch {
    return apiError(502, "DB_ERROR", "MCP 서버 목록을 저장하지 못했습니다.");
  }
}
