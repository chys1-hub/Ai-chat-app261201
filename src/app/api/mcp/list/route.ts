import { listCapabilities } from "@/server/mcp/connect";
import { handleCall } from "@/server/mcp/http";
import { parseConnectionId } from "@/server/mcp/request";

/** 목록 새로고침. 채팅에서 쓰는 도구 목록도 함께 갱신한다. */
export function POST(request: Request): Promise<Response> {
  return handleCall(
    request,
    "list",
    (body) => {
      const connectionId = parseConnectionId(body);
      return connectionId ? { connectionId } : null;
    },
    async (entry) => {
      const capabilities = await listCapabilities(entry.client, entry.name);
      entry.tools = capabilities.tools;
      return capabilities;
    },
  );
}
