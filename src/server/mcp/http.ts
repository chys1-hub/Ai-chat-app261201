import "server-only";

import { requireUser } from "@/server/db/supabase";
import { mapMcpError, McpApiError } from "@/server/mcp/errors";
import { getConnection, type McpEntry } from "@/server/mcp/registry";

export function errorResponse(err: McpApiError): Response {
  return Response.json(err.toBody(), { status: err.status });
}

export async function readJson(request: Request): Promise<unknown> {
  // sendBeacon은 text/plain으로 보낼 수 있으므로 text로 읽고 직접 파싱한다.
  const text = await request.text().catch(() => "");
  if (text.length > 512_000) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * 연결이 필요한 호출의 공통 처리: 본문 검증 → 연결 조회 → 실행(시간 측정) → 오류 매핑·로그.
 * 로그에는 동작·서버 이름·소요 시간·오류 코드만 남긴다(인자·값은 남기지 않음).
 */
export async function handleCall<P extends { connectionId: string }>(
  request: Request,
  action: string,
  parse: (body: unknown) => P | null,
  run: (entry: McpEntry, params: P, signal: AbortSignal) => Promise<unknown>,
  isOk: (data: unknown) => boolean = () => true,
): Promise<Response> {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const params = parse(await readJson(request));
  if (!params) return errorResponse(new McpApiError("BAD_REQUEST", "요청 형식이 올바르지 않습니다."));

  const entry = getConnection(params.connectionId, auth.user.id);
  if (!entry) {
    return errorResponse(new McpApiError("NOT_CONNECTED", "연결이 없습니다. 서버에 다시 연결하세요."));
  }

  const start = performance.now();
  try {
    const data = await run(entry, params, request.signal);
    const durationMs = Math.round(performance.now() - start);
    console.info(`[mcp] ${action} ${entry.name} ${durationMs}ms`);
    return Response.json({ ok: isOk(data), durationMs, data });
  } catch (err) {
    const mapped = mapMcpError(err, "call", entry.secrets);
    console.error(`[mcp] ${action} ${entry.name} failed: ${mapped.code}`);
    return errorResponse(mapped);
  }
}
