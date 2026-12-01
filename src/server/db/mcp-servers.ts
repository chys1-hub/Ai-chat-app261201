import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { McpServerConfig } from "@/lib/mcp/types";

/** 사용자별 MCP 서버 메타. env·헤더는 키 이름만 저장하고 값은 저장하지 않는다. */

type Row = {
  id: string;
  name: string;
  transport: McpServerConfig["transport"];
  command: string;
  args: string[];
  env_keys: string[];
  url: string;
  header_keys: string[];
};

export async function listServers(supabase: SupabaseClient): Promise<McpServerConfig[]> {
  const { data, error } = await supabase
    .from("mcp_servers")
    .select("id, name, transport, command, args, env_keys, url, header_keys")
    .order("position", { ascending: true });
  if (error) {
    console.error(`[db] listServers failed: ${error.code ?? ""} ${error.message.slice(0, 200)}`);
    throw new Error("listServers failed");
  }
  return (data as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    transport: r.transport,
    command: r.command,
    args: Array.isArray(r.args) ? r.args.map(String) : [],
    env: r.env_keys.map((key) => ({ key, value: "" })),
    url: r.url,
    headers: r.header_keys.map((key) => ({ key, value: "" })),
  }));
}

/** 목록 전체 교체(한 트랜잭션) */
export async function replaceServers(supabase: SupabaseClient, servers: McpServerConfig[]): Promise<void> {
  const payload = servers.map((s) => ({
    id: s.id,
    name: s.name,
    transport: s.transport,
    command: s.command,
    args: s.args,
    env_keys: s.env.map((kv) => kv.key).filter(Boolean),
    url: s.url,
    header_keys: s.headers.map((kv) => kv.key).filter(Boolean),
  }));
  const { error } = await supabase.rpc("replace_mcp_servers", { p_servers: payload });
  if (error) {
    console.error(`[db] replaceServers failed: ${error.code ?? ""} ${error.message.slice(0, 200)}`);
    throw new Error("replaceServers failed");
  }
}
