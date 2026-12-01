import "server-only";

import type { Client } from "@modelcontextprotocol/client";

import type { McpTool } from "@/lib/mcp/types";
import { MCP_LIMITS } from "@/server/mcp/policy";

export type McpEntry = {
  id: string;
  /** 연결을 연 사용자. 다른 사용자는 이 연결을 쓸 수 없다. */
  ownerId: string;
  name: string;
  client: Client;
  /** 오류 메시지·로그에서 가릴 값(env·헤더 값) */
  secrets: string[];
  stderr: string[];
  lastUsed: number;
  /** 최근 조회한 도구 목록(채팅에서 모델에 제공) */
  tools: McpTool[];
};

type Store = { connections: Map<string, McpEntry>; sweeper?: ReturnType<typeof setInterval> };

// dev HMR로 모듈이 다시 로드돼도 연결(자식 프로세스)을 잃지 않도록 globalThis에 둔다.
const g = globalThis as typeof globalThis & { __mcpStore?: Store };
const store: Store = (g.__mcpStore ??= { connections: new Map() });

function closeEntry(entry: McpEntry): void {
  store.connections.delete(entry.id);
  entry.client.close().catch(() => {});
}

function ensureSweeper(): void {
  if (store.sweeper) return;
  store.sweeper = setInterval(() => {
    const now = Date.now();
    for (const entry of store.connections.values()) {
      if (now - entry.lastUsed > MCP_LIMITS.idleMs) {
        console.info(`[mcp] idle close ${entry.name}`);
        closeEntry(entry);
      }
    }
  }, 60_000);
  store.sweeper.unref?.();
}

export function connectionCount(): number {
  return store.connections.size;
}

export function registerConnection(entry: McpEntry): void {
  ensureSweeper();
  store.connections.set(entry.id, entry);
}

/** 본인 연결만 찾는다. 찾으면 마지막 사용 시각을 갱신한다. */
export function getConnection(id: string, ownerId: string): McpEntry | undefined {
  const entry = store.connections.get(id);
  if (!entry || entry.ownerId !== ownerId) return undefined;
  entry.lastUsed = Date.now();
  return entry;
}

export function closeConnection(id: string, ownerId: string): boolean {
  const entry = store.connections.get(id);
  if (!entry || entry.ownerId !== ownerId) return false;
  closeEntry(entry);
  return true;
}

/** 로그아웃 시 그 사용자의 연결을 모두 닫는다. */
export function closeConnectionsOf(ownerId: string): void {
  for (const entry of [...store.connections.values()]) {
    if (entry.ownerId === ownerId) closeEntry(entry);
  }
}

/** 서버 쪽에서 연결이 끊긴 경우(프로세스 종료 등) 목록에서만 뺀다. */
export function forgetConnection(id: string): void {
  store.connections.delete(id);
}
