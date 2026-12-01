import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * 서버 전용 Supabase 클라이언트(Route Handler·서버 컴포넌트).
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
        try {
          for (const { name, value, options } of list) {
            cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax" });
          }
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 갱신은 proxy가 맡는다.
        }
      },
    },
  });
}

/** 로그인한(이메일 인증된) 사용자. 없으면 null. 토큰은 Supabase Auth 서버에서 검증한다. */
export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export type AuthedContext = { supabase: SupabaseClient; user: User };

export function apiError(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status });
}

/** 어떤 키가 빠졌는지 이름만 알려 준다(값은 노출하지 않음). */
export function notConfigured(): Response {
  const missing = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"].filter((k) => !process.env[k]);
  return apiError(503, "SUPABASE_NOT_CONFIGURED", `서버 .env.local에 ${missing.join(", ")} 값이 없습니다.`);
}

/**
 * Route Handler의 권한 확인. 성공하면 RLS가 걸린 클라이언트와 사용자, 실패하면 보낼 응답.
 * proxy의 리다이렉트는 낙관적 확인일 뿐이라 각 핸들러가 반드시 이것을 거친다.
 */
export async function requireUser(): Promise<AuthedContext | Response> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return notConfigured();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return apiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return { supabase, user: data.user };
}
