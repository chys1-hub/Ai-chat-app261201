import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/server/db/supabase";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink", "recovery", "email_change"];

/** 같은 출처의 내부 경로만 허용한다(오픈 리다이렉트 방지). */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

/**
 * 인증 메일 링크가 돌아오는 곳.
 * - PKCE 흐름: ?code=… → 세션 교환(가입한 같은 브라우저에서 열어야 함)
 * - 토큰 해시 흐름: ?token_hash=…&type=… → OTP 검증(다른 브라우저에서도 동작)
 */
export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));

  const supabase = await createSupabaseServerClient();
  if (!supabase) return fail("config");

  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type && OTP_TYPES.includes(type)
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("missing token") };

  if (error) {
    console.warn(`[auth] confirm failed: ${"code" in error ? error.code : error.message}`);
    return fail("confirm");
  }
  return NextResponse.redirect(new URL(next, request.url));
}
