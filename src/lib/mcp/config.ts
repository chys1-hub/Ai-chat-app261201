/**
 * MCP 설정 JSON(`{ "mcpServers": { 이름: {...} } }`) 가져오기/내보내기와 서버 설정 검증.
 * Claude Desktop·Cursor·VS Code 형식을 받아들인다.
 */
import type { KeyValue, McpServerDraft } from "@/lib/mcp/types";

export type ImportSkip = { name: string; reason: string };
/** 예시용 자리표시 값이라 비워서 가져온 항목 */
export type ImportPlaceholder = { server: string; key: string };
export type ImportResult = {
  servers: McpServerDraft[];
  skipped: ImportSkip[];
  placeholders: ImportPlaceholder[];
};

/** "YOUR_API_KEY", "<token>", "${TOKEN}", "REPLACE_ME", "xxx" 같은 예시 값 */
const PLACEHOLDER = /^(your[_-]|<.*>$|\$\{.*\}$|replace|change[_-]?me|xxx+$|\.\.\.$)/i;

export function isPlaceholderValue(value: string): boolean {
  return PLACEHOLDER.test(value.trim());
}

function toKeyValues(value: unknown): KeyValue[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
  return Object.entries(value).map(([key, v]) => ({ key, value: String(v ?? "") }));
}

/** 자리표시 값은 비운다(보내면 서버가 그 값을 진짜 자격증명으로 쓰기 때문). */
function clearPlaceholders(draft: McpServerDraft, found: ImportPlaceholder[]): McpServerDraft {
  const clean = (list: KeyValue[]) =>
    list.map((kv) => {
      if (!isPlaceholderValue(kv.value)) return kv;
      found.push({ server: draft.name, key: kv.key });
      return { ...kv, value: "" };
    });
  return { ...draft, env: clean(draft.env), headers: clean(draft.headers) };
}

function fromKeyValues(list: KeyValue[]): Record<string, string> | undefined {
  const filled = list.filter((kv) => kv.key.trim() !== "");
  if (filled.length === 0) return undefined;
  return Object.fromEntries(filled.map((kv) => [kv.key.trim(), kv.value]));
}

function parseEntry(name: string, raw: unknown): McpServerDraft | ImportSkip {
  if (typeof raw !== "object" || raw === null) return { name, reason: "설정이 객체가 아닙니다" };
  const e = raw as Record<string, unknown>;
  const type = typeof e.type === "string" ? e.type : undefined;

  if (type === "sse") return { name, reason: "SSE 전송 방식은 지원하지 않습니다" };

  if (typeof e.command === "string" && e.command.trim() !== "") {
    return {
      name,
      transport: "stdio",
      command: e.command,
      args: Array.isArray(e.args) ? e.args.map(String) : [],
      env: toKeyValues(e.env),
      url: "",
      headers: [],
    };
  }

  const url = typeof e.url === "string" ? e.url : typeof e.serverUrl === "string" ? e.serverUrl : "";
  if (url) {
    return {
      name,
      transport: "streamable-http",
      command: "",
      args: [],
      env: [],
      url,
      headers: toKeyValues(e.headers),
    };
  }

  return { name, reason: "command 또는 url이 없습니다" };
}

/** 설정 JSON 문자열을 해석한다. 형식이 틀리면 사용자용 메시지로 예외를 던진다. */
export function parseMcpConfig(text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("JSON 형식이 올바르지 않습니다.");
  }
  if (typeof json !== "object" || json === null) throw new Error("JSON 객체가 아닙니다.");

  const root = json as Record<string, unknown>;
  // VS Code는 "servers" 키를 쓴다.
  const map = root.mcpServers ?? root.servers;
  if (typeof map !== "object" || map === null || Array.isArray(map)) {
    throw new Error('"mcpServers" 객체를 찾을 수 없습니다.');
  }

  const result: ImportResult = { servers: [], skipped: [], placeholders: [] };
  for (const [name, raw] of Object.entries(map)) {
    const parsed = parseEntry(name, raw);
    if ("reason" in parsed) result.skipped.push(parsed);
    else result.servers.push(clearPlaceholders(parsed, result.placeholders));
  }
  return result;
}

/** 서버 목록을 설정 JSON 문자열로 만든다. */
export function toMcpConfigJson(servers: McpServerDraft[]): string {
  const mcpServers = Object.fromEntries(
    servers.map((s) => {
      if (s.transport === "stdio") {
        const args = s.args.length > 0 ? s.args : undefined;
        return [s.name, { command: s.command, args, env: fromKeyValues(s.env) }];
      }
      return [s.name, { type: "http", url: s.url, headers: fromKeyValues(s.headers) }];
    }),
  );
  return JSON.stringify({ mcpServers }, null, 2);
}

export function hasSecretValues(servers: McpServerDraft[]): boolean {
  return servers.some((s) => [...s.env, ...s.headers].some((kv) => kv.value !== ""));
}

export type DraftErrors = Partial<Record<"name" | "command" | "url", string>>;

/** 서버 설정 검증. 이름 중복은 otherNames로 확인한다. */
export function validateDraft(draft: McpServerDraft, otherNames: string[]): DraftErrors {
  const errors: DraftErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = "이름을 입력하세요.";
  else if (otherNames.includes(name)) errors.name = "같은 이름의 서버가 있습니다.";

  if (draft.transport === "stdio") {
    if (!draft.command.trim()) errors.command = "실행할 명령어를 입력하세요.";
  } else {
    try {
      const url = new URL(draft.url);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        errors.url = "http:// 또는 https:// 주소를 입력하세요.";
      }
    } catch {
      errors.url = "올바른 URL을 입력하세요.";
    }
  }
  return errors;
}
