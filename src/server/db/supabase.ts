import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Route Handler 전용 Supabase 클라이언트.
 * publishable 키 + 사용자 세션(httpOnly 쿠키)으로 접속하므로 RLS가 적용된다.
 * 브라우저는 Supabase에 직접 요청하지 않는다(같은 출처 /api만 호출).
 */
export function getSupabaseEnv(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const env = getSupabaseEnv();
  if (!env) return null;
  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) {
          cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax" });
        }
      },
    },
  });
}

/** 세션이 없으면 익명 로그인한다(대시보드에서 Anonymous Sign-ins 활성화 필요). */
export async function ensureUser(supabase: SupabaseClient): Promise<{ id: string } | { error: string }> {
  const { data } = await supabase.auth.getUser();
  if (data.user) return { id: data.user.id };
  const { data: signIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signIn.user) return { error: error?.message ?? "anonymous sign-in failed" };
  return { id: signIn.user.id };
}
