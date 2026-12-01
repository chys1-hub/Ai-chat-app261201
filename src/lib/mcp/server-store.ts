/**
 * MCP 서버 목록을 탭 안에서 공유하는 외부 스토어(인스펙터·채팅 공용).
 * 사용자가 입력한 env·헤더 값은 이 메모리에만 있고, localStorage에는 값을 지운 메타만 저장한다.
 * 그래서 페이지를 오가도 입력한 값이 유지되고, 새로고침하면 사라진다.
 */
import type { McpServerConfig } from "@/lib/mcp/types";
import { loadMcpServers, saveMcpServers } from "@/lib/storage";

let servers: McpServerConfig[] | null = null;
const listeners = new Set<() => void>();
const EMPTY: McpServerConfig[] = [];

function current(): McpServerConfig[] {
  servers ??= loadMcpServers();
  return servers;
}

export const serverStore = {
  get: current,
  getServerSnapshot: (): McpServerConfig[] => EMPTY,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  update(fn: (prev: McpServerConfig[]) => McpServerConfig[]) {
    servers = fn(current());
    saveMcpServers(servers); // 값은 지우고 저장된다
    for (const l of listeners) l();
  },
};
