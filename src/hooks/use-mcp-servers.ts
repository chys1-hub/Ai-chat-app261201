"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { mcpApi, McpClientError } from "@/lib/mcp/api-client";
import { connectionStore } from "@/lib/mcp/connection-store";
import type { McpConnection, McpServerConfig, McpServerDraft } from "@/lib/mcp/types";
import { serverStore } from "@/lib/mcp/server-store";

export type ImportSummary = { added: number; updated: number };

const DISCONNECTED: McpConnection = { status: "disconnected" };

/** 서버 목록 변경(입력한 env·헤더 값은 메모리에만, 저장은 값 없이) */
function setServers(next: McpServerConfig[] | ((prev: McpServerConfig[]) => McpServerConfig[])) {
  serverStore.update(typeof next === "function" ? next : () => next);
}

/**
 * MCP 서버 목록과 연결 상태. 둘 다 탭 안에서 공유된다(인스펙터·채팅).
 * 그래서 인스펙터에서 입력한 헤더 값으로 채팅에서도 연결할 수 있다.
 * 브라우저에서만 마운트되는 컴포넌트에서 쓴다.
 */
export function useMcpServers() {
  const servers = useSyncExternalStore(
    serverStore.subscribe,
    serverStore.get,
    serverStore.getServerSnapshot,
  );
  /** 계정에서 서버 목록을 불러오는 상태(loading/error 표시용) */
  const loadState = useSyncExternalStore(
    serverStore.subscribe,
    serverStore.getLoadState,
    serverStore.getServerLoadState,
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => servers[0]?.id ?? null);
  const connections = useSyncExternalStore(
    connectionStore.subscribe,
    connectionStore.get,
    connectionStore.getServerSnapshot,
  );

  // 페이지를 떠나면(새로고침·탭 닫기) 서버 쪽 연결(자식 프로세스·세션)을 정리한다.
  useEffect(() => {
    const onHide = () => {
      for (const c of Object.values(connectionStore.get())) {
        if (c.connectionId) mcpApi.disconnectOnUnload(c.connectionId);
      }
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  /** 서버 쪽 연결을 닫고 상태를 초기화한다. */
  const release = useCallback((id: string) => {
    const connectionId = connectionStore.get()[id]?.connectionId;
    if (connectionId) void mcpApi.disconnect(connectionId).catch(() => {});
    connectionStore.set(id, DISCONNECTED);
  }, []);

  const add = useCallback((draft: McpServerDraft) => {
    const server = { ...draft, id: crypto.randomUUID() };
    setServers((prev) => [...prev, server]);
    setSelectedId(server.id);
  }, []);

  /** 설정이 바뀌면 연결을 끊는다. */
  const update = useCallback(
    (id: string, draft: McpServerDraft) => {
      setServers((prev) => prev.map((s) => (s.id === id ? { ...draft, id } : s)));
      release(id);
    },
    [release],
  );

  const remove = useCallback(
    (id: string) => {
      release(id);
      connectionStore.remove(id);
      const next = servers.filter((s) => s.id !== id);
      setServers(next);
      setSelectedId((cur) => (cur === id ? (next[0]?.id ?? null) : cur));
    },
    [servers, release],
  );

  /** 같은 이름은 덮어쓰고(id 유지), 새 이름은 추가한다. */
  const importDrafts = useCallback(
    (drafts: McpServerDraft[]): ImportSummary => {
      const byName = new Map(servers.map((s) => [s.name, s]));
      let added = 0;
      let updated = 0;
      const next = [...servers];
      for (const d of drafts) {
        const existing = byName.get(d.name);
        if (existing) {
          next[next.indexOf(existing)] = { ...d, id: existing.id };
          release(existing.id);
          updated++;
        } else {
          const server = { ...d, id: crypto.randomUUID() };
          next.push(server);
          byName.set(d.name, server);
          added++;
        }
      }
      setServers(next);
      if (!selectedId && next[0]) setSelectedId(next[0].id);
      return { added, updated };
    },
    [servers, selectedId, release],
  );

  const connect = useCallback(
    async (id: string) => {
      const server = servers.find((s) => s.id === id);
      if (!server) return;
      const previous = connectionStore.get()[id]?.connectionId;
      if (previous) void mcpApi.disconnect(previous).catch(() => {});
      connectionStore.set(id, { status: "connecting" });
      try {
        const { connectionId, capabilities } = await mcpApi.connect(server);
        connectionStore.set(id, { status: "connected", connectionId, capabilities });
      } catch (err) {
        connectionStore.set(id, {
          status: "error",
          error: err instanceof Error ? err.message : "연결에 실패했습니다.",
          errorDetail: err instanceof McpClientError ? err.detail : undefined,
        });
      }
    },
    [servers],
  );

  const disconnect = useCallback((id: string) => release(id), [release]);

  /** 호출 중 연결이 사라진 것을 알게 됐을 때 */
  const markLost = useCallback((id: string) => {
    connectionStore.set(id, { status: "error", error: "서버와의 연결이 끊어졌습니다. 다시 연결하세요." });
  }, []);

  /** 목록 새로고침(list_changed 대신 수동) */
  const refresh = useCallback(async (id: string) => {
    const current = connectionStore.get()[id];
    if (!current?.connectionId) return;
    const { data } = await mcpApi.list(current.connectionId);
    connectionStore.patch(id, { capabilities: data });
  }, []);

  const connectionOf = useCallback((id: string) => connections[id] ?? DISCONNECTED, [connections]);

  /** 채팅에 넘길 연결 id(연결된 서버만) */
  const connectedIds = servers
    .map((s) => connections[s.id])
    .filter((c): c is McpConnection & { connectionId: string } => c?.status === "connected" && !!c.connectionId)
    .map((c) => c.connectionId);

  // 목록을 비동기로 불러오므로, 선택이 없으면 첫 서버를 보여 준다.
  const selected = servers.find((s) => s.id === selectedId) ?? servers[0] ?? null;

  return {
    servers,
    loadState,
    reloadServers: serverStore.reload,
    selected,
    select: setSelectedId,
    connectionOf,
    connectedIds,
    add,
    update,
    remove,
    importDrafts,
    connect,
    disconnect,
    markLost,
    refresh,
  };
}
