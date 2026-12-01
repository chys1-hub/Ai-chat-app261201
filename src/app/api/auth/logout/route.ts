import { closeConnectionsOf } from "@/server/mcp/registry";
import { createSupabaseServerClient } from "@/server/db/supabase";

/** 로그아웃: 세션 쿠키를 지우고 이 사용자의 MCP 연결을 닫는다. */
export async function POST(): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    if (data.user) closeConnectionsOf(data.user.id);
    await supabase.auth.signOut();
  }
  return new Response(null, { status: 204 });
}
