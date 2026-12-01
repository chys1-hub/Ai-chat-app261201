/**
 * 브라우저 탭 안에서 MCP 연결 상태를 공유하는 작은 외부 스토어.
 * 인스펙터와 채팅이 같은 연결을 쓴다(페이지 이동 시 유지, 새로고침 시 정리).
 * 저장소에 쓰지 않는다: connectionId는 서버 메모리의 연결을 가리키는 세션 핸들이다.
 */
import type { McpConnection } from "@/lib/mcp/types";

type State = Record<string, McpConnection>;

let state: State = {};
const listeners = new Set<() => void>();
const EMPTY: State = {};

function emit() {
  for (const l of listeners) l();
}

export const connectionStore = {
  get: (): State => state,
  getServerSnapshot: (): State => EMPTY,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  set(serverId: string, connection: McpConnection) {
    state = { ...state, [serverId]: connection };
    emit();
  },
  patch(serverId: string, patch: Partial<McpConnection>) {
    const current = state[serverId];
    if (!current) return;
    state = { ...state, [serverId]: { ...current, ...patch } };
    emit();
  },
  remove(serverId: string) {
    if (!(serverId in state)) return;
    const next = { ...state };
    delete next[serverId];
    state = next;
    emit();
  },
};
