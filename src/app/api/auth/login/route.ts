import { authErrorResponse, readCredentials } from "@/server/auth";
import { createSupabaseServerClient, notConfigured } from "@/server/db/supabase";

/** 이메일+비밀번호 로그인. 세션은 httpOnly 쿠키로 저장된다. */
export async function POST(request: Request): Promise<Response> {
  const creds = await readCredentials(request);
  if (creds instanceof Response) return creds;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase.auth.signInWithPassword(creds);
  if (error) return authErrorResponse("login", error);
  return Response.json({ ok: true, email: data.user.email });
}
