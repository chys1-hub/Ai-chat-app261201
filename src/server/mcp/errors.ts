import "server-only";

import { ProtocolError, ProtocolErrorCode, SdkError, SdkErrorCode, SdkHttpError } from "@modelcontextprotocol/client";

import type { McpApiErrorBody } from "@/lib/mcp/types";

export type McpErrorCode =
  | "BAD_REQUEST"
  | "STDIO_DISABLED"
  | "TOO_MANY_CONNECTIONS"
  | "NOT_CONNECTED"
  | "CONNECT_FAILED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "TIMEOUT"
  | "CANCELLED"
  | "NOT_FOUND"
  | "INVALID_PARAMS"
  | "CAPABILITY_NOT_SUPPORTED"
  | "CONNECTION_CLOSED"
  | "SERVER_ERROR"
  | "UNKNOWN";

const STATUS: Record<McpErrorCode, number> = {
  BAD_REQUEST: 400,
  STDIO_DISABLED: 403,
  TOO_MANY_CONNECTIONS: 429,
  NOT_CONNECTED: 404,
  CONNECT_FAILED: 502,
  UNAUTHORIZED: 502,
  FORBIDDEN: 502,
  TIMEOUT: 504,
  CANCELLED: 499,
  NOT_FOUND: 404,
  INVALID_PARAMS: 400,
  CAPABILITY_NOT_SUPPORTED: 400,
  CONNECTION_CLOSED: 410,
  SERVER_ERROR: 502,
  UNKNOWN: 500,
};

export class McpApiError extends Error {
  constructor(
    readonly code: McpErrorCode,
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "McpApiError";
  }

  get status(): number {
    return STATUS[this.code];
  }

  toBody(): McpApiErrorBody {
    return { code: this.code, message: this.message, ...(this.detail ? { detail: this.detail } : {}) };
  }
}

/** 메시지에서 env·헤더 값 같은 시크릿을 가린다. */
export function redact(text: string, secrets: string[] = []): string {
  let out = text;
  for (const s of secrets) if (s.length >= 4) out = out.split(s).join("***");
  return out.slice(0, 800);
}

/** 서버가 보낸 오류 문구는 인스펙터에서 디버깅에 필요하므로 가려서 보여 준다. */
function serverMessage(err: Error, secrets: string[]): string {
  return redact(err.message, secrets);
}

/** SDK·네트워크 예외를 고정 코드로 바꾼다. */
export function mapMcpError(err: unknown, phase: "connect" | "call", secrets: string[] = []): McpApiError {
  if (err instanceof McpApiError) return err;

  if (err instanceof Error && err.name === "AbortError") {
    return new McpApiError("CANCELLED", "요청을 취소했습니다.");
  }

  if (err instanceof SdkHttpError) {
    if (err.status === 401) {
      return new McpApiError("UNAUTHORIZED", "서버가 인증을 거부했습니다(401). 헤더의 토큰을 확인하세요.");
    }
    if (err.status === 403) {
      return new McpApiError("FORBIDDEN", "서버가 접근을 거부했습니다(403). 권한을 확인하세요.");
    }
    if (err.status === 404) {
      return new McpApiError("CONNECT_FAILED", "MCP 엔드포인트를 찾을 수 없습니다(404). URL 경로를 확인하세요.");
    }
    return new McpApiError("CONNECT_FAILED", `서버가 HTTP ${err.status} 오류를 돌려줬습니다.`, serverMessage(err, secrets));
  }

  if (err instanceof SdkError) {
    if (/fetch failed|ECONNREFUSED/i.test(err.message)) {
      return new McpApiError("CONNECT_FAILED", "서버에 연결할 수 없습니다. 주소와 서버 실행 여부를 확인하세요.");
    }
    switch (err.code) {
      case SdkErrorCode.RequestTimeout:
        return new McpApiError("TIMEOUT", "서버 응답 시간이 초과되었습니다.");
      case SdkErrorCode.ConnectionClosed:
      case SdkErrorCode.NotConnected:
        if (phase === "connect") {
          return new McpApiError("CONNECT_FAILED", "서버가 연결 도중 종료되었습니다. 명령어와 stderr를 확인하세요.");
        }
        return new McpApiError("CONNECTION_CLOSED", "서버와의 연결이 끊어졌습니다. 다시 연결하세요.");
      case SdkErrorCode.CapabilityNotSupported:
      case SdkErrorCode.MethodNotSupportedByProtocolVersion:
        return new McpApiError("CAPABILITY_NOT_SUPPORTED", "서버가 이 기능을 지원하지 않습니다.", serverMessage(err, secrets));
      default:
        return new McpApiError(
          phase === "connect" ? "CONNECT_FAILED" : "SERVER_ERROR",
          phase === "connect" ? "MCP 서버에 연결하지 못했습니다." : "요청을 처리하지 못했습니다.",
          serverMessage(err, secrets),
        );
    }
  }

  if (err instanceof ProtocolError) {
    if (err.code === ProtocolErrorCode.MethodNotFound) {
      return new McpApiError("CAPABILITY_NOT_SUPPORTED", "서버가 이 기능을 지원하지 않습니다.");
    }
    if (err.code === ProtocolErrorCode.InvalidParams) {
      return new McpApiError("INVALID_PARAMS", "입력값이 올바르지 않습니다.", serverMessage(err, secrets));
    }
    if (err.code === ProtocolErrorCode.ResourceNotFound) {
      return new McpApiError("NOT_FOUND", "리소스를 찾을 수 없습니다.", serverMessage(err, secrets));
    }
    return new McpApiError("SERVER_ERROR", "서버가 오류를 돌려줬습니다.", serverMessage(err, secrets));
  }

  if (err instanceof Error) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return new McpApiError("CONNECT_FAILED", "명령어를 찾을 수 없습니다. 설치 여부와 경로를 확인하세요.");
    if (code === "ECONNREFUSED" || /fetch failed/i.test(err.message)) {
      return new McpApiError("CONNECT_FAILED", "서버에 연결할 수 없습니다. 주소와 서버 실행 여부를 확인하세요.");
    }
    return new McpApiError(
      phase === "connect" ? "CONNECT_FAILED" : "UNKNOWN",
      phase === "connect" ? "MCP 서버에 연결하지 못했습니다." : "알 수 없는 오류가 발생했습니다.",
      serverMessage(err, secrets),
    );
  }
  return new McpApiError("UNKNOWN", "알 수 없는 오류가 발생했습니다.");
}
