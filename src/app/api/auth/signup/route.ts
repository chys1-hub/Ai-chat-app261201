import { authErrorResponse, confirmUrl, readCredentials } from "@/server/auth";
import { createSupabaseServerClient, notConfigured } from "@/server/db/supabase";

/** 회원가입: 인증 메일을 보낸다. 인증 링크를 눌러야 로그인할 수 있다. */
export async function POST(request: Request): Promise<Response> {
  const creds = await readCredentials(request);
  if (creds instanceof Response) return creds;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return notConfigured();

  const { error } = await supabase.auth.signUp({
    email: creds.email,
    password: creds.password,
    options: { emailRedirectTo: confirmUrl(request) },
  });
  if (error) return authErrorResponse("signup", error);

  // 이미 가입된 이메일이어도 같은 문구로 답해 계정 존재 여부를 드러내지 않는다.
  return Response.json({ ok: true, message: "인증 메일을 보냈습니다. 메일함의 링크를 눌러 가입을 마쳐 주세요." });
}
