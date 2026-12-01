import "server-only";

import type { AuthError } from "@supabase/supabase-js";

import { apiError } from "@/server/db/supabase";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

export type Credentials = { email: string; password: string };

/** 로그인·가입 요청 본문 검증. 형식이 틀리면 보낼 응답을 돌려준다. */
export async function readCredentials(request: Request, needPassword = true): Promise<Credentials | Response> {
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!EMAIL.test(email) || email.length > 254) return apiError(400, "BAD_EMAIL", "이메일 형식이 올바르지 않습니다.");
  if (needPassword && (password.length < MIN_PASSWORD || password.length > 72)) {
    return apiError(400, "BAD_PASSWORD", `비밀번호는 ${MIN_PASSWORD}~72자로 입력해 주세요.`);
  }
  return { email, password };
}

/** 인증 메일의 링크가 돌아올 주소(같은 출처의 /auth/confirm). */
export function confirmUrl(request: Request): string {
  return new URL("/auth/confirm", request.url).toString();
}

/** Supabase Auth 오류를 사용자용 문구로 바꾼다. 원문은 로그에만 짧게 남긴다. */
export function authErrorResponse(action: string, error: AuthError): Response {
  console.warn(`[auth] ${action} failed: ${error.code ?? error.status ?? "?"}`);
  switch (error.code) {
    case "invalid_credentials":
      return apiError(401, "INVALID_CREDENTIALS", "이메일 또는 비밀번호가 올바르지 않습니다.");
    case "email_not_confirmed":
      return apiError(403, "EMAIL_NOT_CONFIRMED", "이메일 인증이 아직 안 되었습니다. 메일함의 인증 링크를 눌러 주세요.");
    case "weak_password":
      return apiError(400, "BAD_PASSWORD", "비밀번호가 너무 약합니다. 더 길고 복잡하게 만들어 주세요.");
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return apiError(429, "RATE_LIMITED", "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
    case "signup_disabled":
    case "email_provider_disabled":
      return apiError(403, "SIGNUP_DISABLED", "현재 이메일 가입이 꺼져 있습니다. 관리자에게 문의하세요.");
    default:
      return apiError(error.status && error.status >= 500 ? 502 : 400, "AUTH_FAILED", "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}
