import "server-only";

/**
 * stdio는 서버에서 임의 명령을 실행한다. 개발 환경에서만 허용하고,
 * 운영에서는 MCP_ALLOW_STDIO=true일 때만 허용한다.
 */
export function isStdioAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.MCP_ALLOW_STDIO === "true";
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** 연결 수명 정책 */
export const MCP_LIMITS = {
  maxConnections: 10,
  idleMs: 10 * 60_000,
  connectTimeoutMs: 30_000,
  /** stdio는 처음 실행 시 npx가 패키지를 내려받으므로 더 길게 둔다. */
  stdioConnectTimeoutMs: 120_000,
  requestTimeoutMs: 60_000,
  stderrLines: 50,
} as const;
