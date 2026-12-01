import { authErrorResponse, confirmUrl, readCredentials } from "@/server/auth";
import { createSupabaseServerClient, notConfigured } from "@/server/db/supabase";

/** 가입 인증 메일 다시 보내기 */
export async function POST(request: Request): Promise<Response> {
  const creds = await readCredentials(request, false);
  if (creds instanceof Response) return creds;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return notConfigured();

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: creds.email,
    options: { emailRedirectTo: confirmUrl(request) },
  });
  if (error) return authErrorResponse("resend", error);
  return Response.json({ ok: true, message: "인증 메일을 다시 보냈습니다." });
}
