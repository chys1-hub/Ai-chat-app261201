import { requireUser } from "@/server/db/supabase";
import { openConnection } from "@/server/mcp/connect";
import { mapMcpError, McpApiError } from "@/server/mcp/errors";
import { errorResponse, readJson } from "@/server/mcp/http";
import { parseServerConfig } from "@/server/mcp/request";

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const config = parseServerConfig(await readJson(request));
  if (!config) return errorResponse(new McpApiError("BAD_REQUEST", "서버 설정이 올바르지 않습니다."));

  const start = performance.now();
  try {
    const result = await openConnection(config, auth.user.id);
    console.info(`[mcp] connect ${config.name} (${config.transport}) ${Math.round(performance.now() - start)}ms`);
    return Response.json(result);
  } catch (err) {
    const mapped = mapMcpError(err, "connect");
    console.error(`[mcp] connect ${config.name} failed: ${mapped.code}`);
    return errorResponse(mapped);
  }
}
