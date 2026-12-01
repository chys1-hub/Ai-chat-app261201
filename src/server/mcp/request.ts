import "server-only";

import type { KeyValue, McpServerDraft } from "@/lib/mcp/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.length <= max ? v : null;
}

function keyValues(v: unknown): KeyValue[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 50) return null;
  const out: KeyValue[] = [];
  for (const kv of v) {
    if (!isObj(kv)) return null;
    const key = str(kv.key, 200);
    const value = str(kv.value, 8000);
    if (key === null || value === null) return null;
    if (key.trim()) out.push({ key: key.trim(), value });
  }
  return out;
}

export function parseServerConfig(body: unknown): McpServerDraft | null {
  if (!isObj(body)) return null;
  const name = str(body.name, 100);
  const transport = body.transport;
  if (!name?.trim() || (transport !== "stdio" && transport !== "streamable-http")) return null;

  const env = keyValues(body.env);
  const headers = keyValues(body.headers);
  if (!env || !headers) return null;

  if (transport === "stdio") {
    const command = str(body.command, 500);
    const args = body.args;
    if (!command?.trim() || !Array.isArray(args) || args.length > 100) return null;
    if (!args.every((a) => typeof a === "string" && a.length <= 2000)) return null;
    return { name, transport, command, args: args as string[], env, url: "", headers: [] };
  }

  const url = str(body.url, 2000);
  if (!url) return null;
  return { name, transport, command: "", args: [], env: [], url, headers };
}

export function parseConnectionId(body: unknown): string | null {
  if (!isObj(body)) return null;
  const id = body.connectionId;
  return typeof id === "string" && UUID.test(id) ? id : null;
}

export function parseToolCall(body: unknown) {
  const connectionId = parseConnectionId(body);
  if (!connectionId || !isObj(body)) return null;
  const name = str(body.name, 300);
  const args = body.arguments ?? {};
  if (!name || !isObj(args)) return null;
  return { connectionId, name, arguments: args };
}

export function parseResourceRead(body: unknown) {
  const connectionId = parseConnectionId(body);
  if (!connectionId || !isObj(body)) return null;
  const uri = str(body.uri, 4000);
  return uri ? { connectionId, uri } : null;
}

export function parsePromptGet(body: unknown) {
  const connectionId = parseConnectionId(body);
  if (!connectionId || !isObj(body)) return null;
  const name = str(body.name, 300);
  const args = body.arguments ?? {};
  if (!name || !isObj(args)) return null;
  const stringArgs: Record<string, string> = {};
  for (const [k, v] of Object.entries(args)) {
    if (typeof v !== "string") return null;
    stringArgs[k] = v;
  }
  return { connectionId, name, arguments: stringArgs };
}
