/**
 * MCP 서버 목록을 탭 안에서 공유하는 외부 스토어(인스펙터·채팅 공용).
 * 메타(이름·URL·명령·키 이름)는 계정(/api/mcp-servers)에 저장하고,
 * 사용자가 입력한 env·헤더 값은 이 메모리에만 둔다(새로고침하면 사라짐).
 */
import { mcpServersApi } from "@/lib/chat/rooms-api";
import type { McpServerConfig } from "@/lib/mcp/types";

export type ServerLoadState = "idle" | "loading" | "ready" | "error";

const SAVE_DELAY_MS = 400;
const EMPTY: McpServerConfig[] = [];

let servers: McpServerConfig[] = EMPTY;
let loadState: ServerLoadState = "idle";
/** 불러오기 전에 사용자가 바꾼 적이 있는지(불러온 값으로 덮어쓰지 않기 위해) */
let dirty = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

function scheduleSave(): void {
  if (loadState !== "ready") return; // 불러오기 전에는 서버 목록을 덮어쓰지 않는다
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    mcpServersApi.save(servers).catch((err) => console.warn("[mcp] 서버 목록 저장 실패", err));
  }, SAVE_DELAY_MS);
}

async function load(): Promise<void> {
  if (loadState === "loading" || loadState === "ready") return;
  loadState = "loading";
  emit();
  try {
    const remote = await mcpServersApi.list();
    if (dirty) {
      // 불러오는 사이 추가한 서버는 유지하고 서버 목록 뒤에 붙인다.
      const ids = new Set(remote.map((s) => s.id));
      servers = [...remote, ...servers.filter((s) => !ids.has(s.id))];
    } else {
      servers = remote;
    }
    loadState = "ready";
    if (dirty) scheduleSave();
  } catch {
    loadState = "error";
  }
  emit();
}

export const serverStore = {
  get: (): McpServerConfig[] => servers,
  getServerSnapshot: (): McpServerConfig[] => EMPTY,
  getLoadState: (): ServerLoadState => loadState,
  getServerLoadState: (): ServerLoadState => "idle",
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (loadState === "idle") void load();
    return () => listeners.delete(listener);
  },
  /** 불러오기에 실패했을 때 다시 시도 */
  reload(): void {
    if (loadState === "error") loadState = "idle";
    void load();
  },
  update(fn: (prev: McpServerConfig[]) => McpServerConfig[]) {
    servers = fn(servers);
    dirty = true;
    scheduleSave();
    emit();
  },
};
