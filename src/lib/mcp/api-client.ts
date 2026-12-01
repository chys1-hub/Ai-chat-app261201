/** 브라우저 → 같은 출처 /api/mcp/* 호출. MCP 서버에 직접 요청하지 않는다. */
import type {
  McpApiErrorBody,
  McpCallResult,
  McpCapabilities,
  McpServerConfig,
} from "@/lib/mcp/types";

export class McpClientError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "McpClientError";
  }
}

/** 연결이 사라져 다시 연결해야 하는 오류 */
export function isConnectionLost(err: unknown): boolean {
  return err instanceof McpClientError && (err.code === "NOT_CONNECTED" || err.code === "CONNECTION_CLOSED");
}

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/mcp/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new McpClientError("NETWORK_ERROR", "앱 서버에 연결할 수 없습니다.");
  }
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as McpApiErrorBody | null;
    throw new McpClientError(err?.code ?? "UNKNOWN", err?.message ?? `요청 실패 (${res.status})`, err?.detail);
  }
  return (await res.json()) as T;
}

export type ConnectResult = { connectionId: string; capabilities: McpCapabilities };

export const mcpApi = {
  /** env·헤더 값은 이 요청으로만 서버에 전달되고 서버 메모리에만 남는다. */
  connect(server: McpServerConfig): Promise<ConnectResult> {
    const config: Partial<McpServerConfig> = { ...server };
    delete config.id;
    return post("connect", config);
  },

  disconnect(connectionId: string): Promise<void> {
    return post("disconnect", { connectionId });
  },

  /** 페이지를 떠날 때 쓰는 비동기 정리 요청 */
  disconnectOnUnload(connectionId: string): void {
    navigator.sendBeacon("/api/mcp/disconnect", JSON.stringify({ connectionId }));
  },

  list(connectionId: string): Promise<McpCallResult & { data: McpCapabilities }> {
    return post("list", { connectionId });
  },

  callTool(connectionId: string, name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    return post<McpCallResult>("tools/call", { connectionId, name, arguments: args }, signal);
  },

  readResource(connectionId: string, uri: string, signal?: AbortSignal) {
    return post<McpCallResult>("resources/read", { connectionId, uri }, signal);
  },

  getPrompt(connectionId: string, name: string, args: Record<string, string>, signal?: AbortSignal) {
    return post<McpCallResult>("prompts/get", { connectionId, name, arguments: args }, signal);
  },
};
