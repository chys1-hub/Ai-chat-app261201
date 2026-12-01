/** MCP 인스펙터에서 쓰는 타입. 클라이언트/서버 공용, 런타임 의존성 없음. */

export type McpTransport = "stdio" | "streamable-http";

export type KeyValue = { key: string; value: string };

/** 서버 설정. transport에 따라 stdio 필드 또는 http 필드를 쓴다. */
export type McpServerConfig = {
  id: string;
  name: string;
  transport: McpTransport;
  // stdio
  command: string;
  args: string[];
  env: KeyValue[];
  // streamable-http
  url: string;
  headers: KeyValue[];
};

export type McpServerDraft = Omit<McpServerConfig, "id">;

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

export type JsonSchema = {
  type?: string | string[];
  title?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  enum?: unknown[];
  default?: unknown;
  items?: JsonSchema;
};

export type McpToolAnnotations = {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
};

export type McpTool = {
  name: string;
  title?: string;
  description?: string;
  inputSchema: JsonSchema;
  outputSchema?: JsonSchema;
  annotations?: McpToolAnnotations;
};

export type McpResource = {
  uri: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
};

export type McpResourceTemplate = {
  uriTemplate: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
};

export type McpPromptArgument = {
  name: string;
  description?: string;
  required?: boolean;
};

export type McpPrompt = {
  name: string;
  title?: string;
  description?: string;
  arguments?: McpPromptArgument[];
};

export type McpServerInfo = { name: string; version: string; title?: string };

/** 연결 직후 서버가 알려 준 정보와 목록 */
export type McpCapabilities = {
  serverInfo: McpServerInfo;
  protocolVersion?: string;
  /** "modern"(2026-07-28) 또는 "legacy"(2025 이전) */
  era?: string;
  instructions?: string;
  tools: McpTool[];
  resources: McpResource[];
  resourceTemplates: McpResourceTemplate[];
  prompts: McpPrompt[];
};

export type McpConnection = {
  status: ConnectionStatus;
  connectionId?: string;
  error?: string;
  /** stdio 서버의 stderr 꼬리 등 오류 상세 */
  errorDetail?: string;
  capabilities?: McpCapabilities;
};

/** /api/mcp/* 오류 응답 */
export type McpApiErrorBody = { code: string; message: string; detail?: string };

// ---- 결과 내용 블록 (스펙 ContentBlock의 부분집합) ----

export type McpResourceContents = { uri: string; mimeType?: string; text?: string; blob?: string };

export type McpContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string }
  | { type: "audio"; data: string; mimeType: string }
  | { type: "resource_link"; uri: string; name?: string; mimeType?: string; description?: string }
  | { type: "resource"; resource: McpResourceContents };

/** 도구 실행, 리소스 읽기, 프롬프트 가져오기의 공통 결과 */
export type McpCallResult = {
  ok: boolean;
  durationMs: number;
  data: unknown;
};

export const TRANSPORT_LABEL: Record<McpTransport, string> = {
  stdio: "stdio",
  "streamable-http": "Streamable HTTP",
};

export function emptyDraft(): McpServerDraft {
  return {
    name: "",
    transport: "stdio",
    command: "",
    args: [],
    env: [],
    url: "",
    headers: [],
  };
}
