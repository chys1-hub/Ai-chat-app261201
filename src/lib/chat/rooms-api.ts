/** 채팅방·MCP 서버 메타 API(같은 출처 /api만 호출) */
import { apiFetch } from "@/lib/api";
import type { ChatMessage, RoomDetail, RoomSummary } from "@/lib/chat/types";
import type { McpServerConfig } from "@/lib/mcp/types";
import type { LocalSession } from "@/lib/storage";

export const roomsApi = {
  list: () => apiFetch<{ rooms: RoomSummary[] }>("/api/rooms").then((r) => r.rooms),

  get: (id: string) => apiFetch<RoomDetail>(`/api/rooms/${id}`),

  save: (id: string, title: string, messages: ChatMessage[]) =>
    apiFetch<{ ok: true }>(`/api/rooms/${id}`, { method: "PUT", body: JSON.stringify({ title, messages }) }),

  remove: (id: string) => apiFetch<void>(`/api/rooms/${id}`, { method: "DELETE" }),

  importLocal: (sessions: LocalSession[], mcpServers: McpServerConfig[]) =>
    apiFetch<{ rooms: number; messages: number; mcpServers: number }>("/api/rooms/import", {
      method: "POST",
      body: JSON.stringify({ sessions, mcpServers }),
    }),
};

export const mcpServersApi = {
  list: () => apiFetch<{ servers: McpServerConfig[] }>("/api/mcp-servers").then((r) => r.servers),

  /** env·헤더 값은 보내지 않는다(키 이름만). */
  save: (servers: McpServerConfig[]) =>
    apiFetch<{ ok: true }>("/api/mcp-servers", {
      method: "PUT",
      body: JSON.stringify({
        servers: servers.map((s) => ({
          ...s,
          env: s.env.map(({ key }) => ({ key })),
          headers: s.headers.map(({ key }) => ({ key })),
        })),
      }),
    }),
};
