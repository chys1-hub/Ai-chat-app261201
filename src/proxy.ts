import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * 모든 요청 앞에서 Supabase 세션 쿠키를 갱신하고, 비로그인 요청을 낙관적으로 막는다.
 * - 페이지 → /login 리다이렉트, API → 401 JSON.
 * 실제 권한 확인은 각 Route Handler(requireUser)와 서버 컴포넌트(getCurrentUser)가 다시 한다.
 */
const PUBLIC_PATHS = [/^\/login$/, /^\/auth\//, /^\/api\/auth\//];

export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((re) => re.test(path));

  if (!url || !key) {
    // 설정이 없으면 로그인 자체가 불가능하다. 공개 경로만 통과시키고 핸들러가 503을 알려 준다.
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) {
          response.cookies.set(name, value, { ...options, httpOnly: true, sameSite: "lax" });
        }
      },
    },
  });

  // getClaims는 JWT를 검증하고 필요하면 세션을 갱신한다(갱신된 쿠키는 위 setAll로 응답에 실린다).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (signedIn) {
    if (path === "/login") return NextResponse.redirect(new URL("/", request.url));
    return response;
  }
  if (isPublic) return response;
  if (path.startsWith("/api/")) {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "로그인이 필요합니다." }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  return NextResponse.redirect(login);
}

export const config = {
  // 정적 파일·이미지 최적화·파비콘은 제외
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
