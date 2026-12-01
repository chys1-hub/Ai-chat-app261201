import "server-only";

import { ApiError } from "@google/genai";

import type { ChatError, ChatErrorCode } from "@/lib/chat/types";

export type MappedError = ChatError & { status: number };

const MESSAGES: Record<ChatErrorCode, string> = {
  BAD_REQUEST: "요청 형식이 올바르지 않습니다.",
  MISSING_API_KEY: "서버에 Gemini API 키가 설정되지 않았습니다.",
  UNAUTHORIZED: "API 키가 유효하지 않습니다. 서버 설정을 확인해 주세요.",
  FORBIDDEN: "이 모델이나 API에 접근할 권한이 없습니다.",
  RATE_LIMITED: "요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.",
  QUOTA_EXCEEDED:
    "이 모델의 오늘 사용 한도를 모두 썼습니다. 내일 다시 시도하거나 .env.local의 모델(GEMINI_MODEL)을 바꿔 주세요.",
  UPSTREAM_ERROR: "AI 서비스에 일시적인 문제가 있습니다. 다시 시도해 주세요.",
  NETWORK_ERROR: "네트워크 연결을 확인해 주세요.",
  UNKNOWN: "알 수 없는 오류가 발생했습니다.",
};

export function chatError(code: ChatErrorCode, status: number): MappedError {
  return { code, status, message: MESSAGES[code] };
}

/** 응답 본문용: HTTP 상태를 뺀 code/message만 남긴다. */
export function toPublicError({ code, message }: MappedError): ChatError {
  return { code, message };
}

/** 업스트림 예외를 고정된 코드/메시지로 바꾼다. 원문 메시지는 클라이언트에 넘기지 않는다. */
export function mapUpstreamError(err: unknown): MappedError {
  if (err instanceof ApiError) {
    const { status } = err;
    // Gemini는 잘못된 키를 400 + API_KEY_INVALID로 돌려준다.
    if (status === 401 || (status === 400 && err.message.includes("API_KEY_INVALID"))) {
      return chatError("UNAUTHORIZED", 401);
    }
    if (status === 403) return chatError("FORBIDDEN", 403);
    if (status === 429) {
      // 일일 할당량 소진(예: GenerateRequestsPerDay...)은 기다려도 바로 풀리지 않으므로 따로 안내한다.
      return /PerDay/i.test(err.message) ? chatError("QUOTA_EXCEEDED", 429) : chatError("RATE_LIMITED", 429);
    }
    if (status >= 500) return chatError("UPSTREAM_ERROR", 502);
    if (status === 400 || status === 404) return chatError("BAD_REQUEST", 400);
  }
  return chatError("UNKNOWN", 500);
}

/** 로그용: API 키처럼 보이는 문자열을 가린다. */
export function maskSecrets(text: string): string {
  let masked = text.replace(/AIza[0-9A-Za-z_-]{20,}/g, "AIza***");
  const key = process.env.GEMINI_API_KEY;
  if (key) masked = masked.split(key).join("***");
  return masked;
}

export function logUpstreamError(err: unknown, mapped: MappedError): void {
  const status = err instanceof ApiError ? err.status : undefined;
  const detail = err instanceof Error ? maskSecrets(err.message).slice(0, 300) : "";
  console.error(`[chat] ${mapped.code} upstream=${status ?? "-"} ${detail}`);
}
