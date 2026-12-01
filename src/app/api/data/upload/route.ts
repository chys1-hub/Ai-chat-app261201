import { createSupabaseServerClient, ensureUser } from "@/server/db/supabase";
import { parseUploadPayload, uploadAll } from "@/server/db/upload";

function fail(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status });
}

/**
 * 이 브라우저의 localStorage 데이터(채팅 기록·마지막 세션·MCP 서버 메타)를 Supabase로 일회성 업로드.
 * 앱은 계속 localStorage를 쓴다. 같은 데이터를 다시 올리면 덮어쓴다(중복 없음).
 */
export async function POST(request: Request): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return fail(503, "SUPABASE_NOT_CONFIGURED", "서버에 Supabase 설정(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)이 없습니다.");
  }

  const text = await request.text().catch(() => "");
  if (text.length > 5_000_000) return fail(413, "TOO_LARGE", "업로드할 데이터가 너무 큽니다.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "BAD_REQUEST", "요청 형식이 올바르지 않습니다.");
  }
  const payload = parseUploadPayload(body);
  if (!payload) return fail(400, "BAD_REQUEST", "요청 형식이 올바르지 않습니다.");

  const user = await ensureUser(supabase);
  if ("error" in user) {
    console.error(`[upload] anonymous sign-in failed: ${user.error}`);
    return fail(
      502,
      "AUTH_FAILED",
      "Supabase 익명 로그인에 실패했습니다. 대시보드 Authentication → Sign In / Providers에서 Anonymous Sign-Ins를 켜 주세요.",
    );
  }

  try {
    const summary = await uploadAll(supabase, user.id, payload);
    console.info(
      `[upload] user=${user.id.slice(0, 8)}… sessions=${summary.sessions} messages=${summary.messages} mcp=${summary.mcpServers}`,
    );
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[upload] failed: ${message.slice(0, 300)}`);
    const missingTable = /relation .* does not exist|Could not find the table/i.test(message);
    return fail(
      502,
      missingTable ? "SCHEMA_MISSING" : "UPLOAD_FAILED",
      missingTable
        ? "Supabase에 테이블이 아직 없습니다. supabase/migrations의 SQL을 먼저 적용해 주세요."
        : "업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.",
    );
  }
}
