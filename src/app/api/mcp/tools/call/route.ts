import { handleCall } from "@/server/mcp/http";
import { MCP_LIMITS } from "@/server/mcp/policy";
import { parseToolCall } from "@/server/mcp/request";

export function POST(request: Request): Promise<Response> {
  return handleCall(
    request,
    "tools/call",
    parseToolCall,
    (entry, p, signal) =>
      entry.client.callTool(
        { name: p.name, arguments: p.arguments },
        { signal, timeout: MCP_LIMITS.requestTimeoutMs },
      ),
    // 도구 실패는 예외가 아니라 isError로 온다(스펙).
    (data) => !(data as { isError?: boolean }).isError,
  );
}
