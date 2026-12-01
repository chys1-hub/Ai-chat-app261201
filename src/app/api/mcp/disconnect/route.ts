import { requireUser } from "@/server/db/supabase";
import { McpApiError } from "@/server/mcp/errors";
import { errorResponse, readJson } from "@/server/mcp/http";
import { closeConnection } from "@/server/mcp/registry";
import { parseConnectionId } from "@/server/mcp/request";

/** 페이지 이탈 시 sendBeacon으로도 호출된다. 이미 없는 연결이어도 204. */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const id = parseConnectionId(await readJson(request));
  if (!id) return errorResponse(new McpApiError("BAD_REQUEST", "요청 형식이 올바르지 않습니다."));
  closeConnection(id, auth.user.id);
  return new Response(null, { status: 204 });
}
