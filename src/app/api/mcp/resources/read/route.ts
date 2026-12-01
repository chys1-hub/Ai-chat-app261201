import { handleCall } from "@/server/mcp/http";
import { MCP_LIMITS } from "@/server/mcp/policy";
import { parseResourceRead } from "@/server/mcp/request";

export function POST(request: Request): Promise<Response> {
  return handleCall(request, "resources/read", parseResourceRead, (entry, p, signal) =>
    entry.client.readResource({ uri: p.uri }, { signal, timeout: MCP_LIMITS.requestTimeoutMs }),
  );
}
