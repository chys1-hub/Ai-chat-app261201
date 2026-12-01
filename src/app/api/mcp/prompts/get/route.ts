import { handleCall } from "@/server/mcp/http";
import { MCP_LIMITS } from "@/server/mcp/policy";
import { parsePromptGet } from "@/server/mcp/request";

export function POST(request: Request): Promise<Response> {
  return handleCall(request, "prompts/get", parsePromptGet, (entry, p, signal) =>
    entry.client.getPrompt(
      { name: p.name, arguments: p.arguments },
      { signal, timeout: MCP_LIMITS.requestTimeoutMs },
    ),
  );
}
