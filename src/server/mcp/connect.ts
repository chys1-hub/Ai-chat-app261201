import "server-only";

import { Client, StreamableHTTPClientTransport, type Transport } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";

import type { McpCapabilities, McpServerDraft } from "@/lib/mcp/types";
import { mapMcpError, McpApiError } from "@/server/mcp/errors";
import { isHttpUrl, isStdioAllowed, MCP_LIMITS } from "@/server/mcp/policy";
import {
  connectionCount,
  forgetConnection,
  registerConnection,
  type McpEntry,
} from "@/server/mcp/registry";

const CLIENT_INFO = { name: "ai-chat-inspector", version: "0.1.0" };

const utf8 = new TextDecoder("utf-8");
// 한국어 Windows의 cmd·시스템 메시지는 CP949(EUC-KR)로 나온다.
const cp949 = process.platform === "win32" ? new TextDecoder("euc-kr") : null;

function decodeChunk(chunk: Buffer): string {
  const text = utf8.decode(chunk);
  return cp949 && text.includes("�") ? cp949.decode(chunk) : text;
}

/**
 * 값이 빈 항목은 보내지 않는다. MCP 서버가 빈 헤더 대신 자기 환경변수(.env)를 쓰게 하고,
 * stdio에서는 기본 환경변수를 빈 값으로 덮어쓰지 않게 한다.
 */
function toRecord(list: McpServerDraft["env"]): Record<string, string> {
  // 공백만 있는 값도 빈 값으로 본다(서버가 "값 있음"으로 받아 .env 대신 쓰는 것을 막는다).
  return Object.fromEntries(
    list.filter((kv) => kv.value.trim() !== "").map((kv) => [kv.key, kv.value.trim()]),
  );
}

/** 설정으로 transport를 만든다. stdio는 stderr를 링버퍼에 모은다. */
function createTransport(config: McpServerDraft, stderr: string[]): Transport {
  if (config.transport === "stdio") {
    if (!isStdioAllowed()) {
      throw new McpApiError("STDIO_DISABLED", "이 환경에서는 stdio 서버를 실행할 수 없습니다.");
    }
    const transport = new StdioClientTransport({
      command: config.command,
      args: config.args,
      // env를 넘기면 기본 환경(PATH 등)을 대체하므로 직접 합친다.
      // process.env 전체(GEMINI_API_KEY 등)는 넘기지 않는다.
      env: { ...getDefaultEnvironment(), ...toRecord(config.env) },
      stderr: "pipe",
    });
    transport.stderr?.on("data", (chunk: Buffer) => {
      for (const line of decodeChunk(chunk).split(/\r?\n/)) {
        if (!line.trim()) continue;
        stderr.push(line);
        if (stderr.length > MCP_LIMITS.stderrLines) stderr.shift();
      }
    });
    return transport;
  }

  if (!isHttpUrl(config.url)) {
    throw new McpApiError("BAD_REQUEST", "http:// 또는 https:// URL만 사용할 수 있습니다.");
  }
  return new StreamableHTTPClientTransport(new URL(config.url), {
    requestInit: { headers: toRecord(config.headers) },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new McpApiError("TIMEOUT", message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** 서버가 선언한 capability만 조회한다. 목록은 SDK가 모든 페이지를 모아 준다. */
export async function listCapabilities(client: Client, fallbackName: string): Promise<McpCapabilities> {
  const caps = client.getServerCapabilities() ?? {};
  const opts = { timeout: MCP_LIMITS.requestTimeoutMs };
  const [tools, resources, resourceTemplates, prompts] = await Promise.all([
    caps.tools ? client.listTools(undefined, opts).then((r) => r.tools) : [],
    caps.resources ? client.listResources(undefined, opts).then((r) => r.resources) : [],
    caps.resources
      ? client
          .listResourceTemplates(undefined, opts)
          .then((r) => r.resourceTemplates)
          .catch(() => []) // 템플릿 미지원 서버
      : [],
    caps.prompts ? client.listPrompts(undefined, opts).then((r) => r.prompts) : [],
  ]);

  const info = client.getServerVersion();
  return {
    serverInfo: { name: info?.name ?? fallbackName, version: info?.version ?? "?", title: info?.title },
    protocolVersion: client.getNegotiatedProtocolVersion(),
    era: client.getProtocolEra(),
    instructions: client.getInstructions(),
    // SDK 타입은 우리 타입의 상위 집합이다. JSON으로 직렬화해 그대로 내려보낸다.
    tools: tools as McpCapabilities["tools"],
    resources: resources as McpCapabilities["resources"],
    resourceTemplates: resourceTemplates as McpCapabilities["resourceTemplates"],
    prompts: prompts as McpCapabilities["prompts"],
  };
}

/** 연결하고 레지스트리에 등록한다. 실패하면 프로세스·세션을 정리하고 매핑된 오류를 던진다. */
export async function openConnection(
  config: McpServerDraft,
  ownerId: string,
): Promise<{ connectionId: string; capabilities: McpCapabilities }> {
  if (connectionCount() >= MCP_LIMITS.maxConnections) {
    throw new McpApiError("TOO_MANY_CONNECTIONS", "동시에 연결할 수 있는 서버 수를 넘었습니다. 다른 연결을 해제하세요.");
  }

  const secrets = [...config.env, ...config.headers].map((kv) => kv.value).filter(Boolean);
  const stderr: string[] = [];
  const client = new Client(CLIENT_INFO, { versionNegotiation: { mode: "auto" } });

  try {
    const transport = createTransport(config, stderr);
    const timeoutMs =
      config.transport === "stdio" ? MCP_LIMITS.stdioConnectTimeoutMs : MCP_LIMITS.connectTimeoutMs;
    await withTimeout(client.connect(transport), timeoutMs, "연결 시간이 초과되었습니다.");
    const capabilities = await listCapabilities(client, config.name);

    const entry: McpEntry = {
      id: crypto.randomUUID(),
      ownerId,
      name: config.name,
      client,
      secrets,
      stderr,
      lastUsed: Date.now(),
      tools: capabilities.tools,
    };
    client.onclose = () => forgetConnection(entry.id);
    registerConnection(entry);
    return { connectionId: entry.id, capabilities };
  } catch (err) {
    await client.close().catch(() => {});
    const mapped = mapMcpError(err, "connect", secrets);
    const tail = stderr.slice(-15).join("\n");
    if (!tail) throw mapped;
    const detail = [mapped.detail, `stderr:\n${tail}`].filter(Boolean).join("\n\n");
    throw new McpApiError(mapped.code, mapped.message, detail);
  }
}
