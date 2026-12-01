import "server-only";

import type { FunctionDeclaration } from "@google/genai";

import type { McpContentBlock, McpTool } from "@/lib/mcp/types";
import { mapMcpError } from "@/server/mcp/errors";
import { MCP_LIMITS } from "@/server/mcp/policy";
import { getConnection, type McpEntry } from "@/server/mcp/registry";

/** 모델에 넘기는 도구 수 상한(컨텍스트·지연 관리) */
const MAX_TOOLS = 64;
/** 모델에 돌려주는 도구 결과 텍스트 상한 */
const MAX_RESULT_CHARS = 20_000;
/** 화면에 보내는 이미지·오디오 base64 상한 */
const MAX_MEDIA_CHARS = 2_000_000;

export type ToolTarget = { entry: McpEntry; tool: McpTool };

export type ToolSet = {
  declarations: FunctionDeclaration[];
  byName: Map<string, ToolTarget>;
  /** 요청했지만 연결이 없어 빠진 수 */
  missing: number;
};

/** Gemini 함수 이름 규칙(영문·숫자·_ . -, 64자)에 맞춘다. */
function safeName(raw: string): string {
  const name = raw.replace(/[^a-zA-Z0-9_.-]/g, "_").replace(/^[^a-zA-Z_]+/, "_");
  return name.slice(0, 64);
}

/** JSON Schema에서 Gemini가 받지 않는 메타 키를 뺀다. */
function cleanSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(cleanSchema);
  if (typeof schema !== "object" || schema === null) return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "$schema" || k === "$id" || k === "$comment") continue;
    out[k] = cleanSchema(v);
  }
  return out;
}

/**
 * 요청한 연결들의 도구를 모델용 함수 선언으로 바꾼다.
 * 파괴적 작업으로 표시된 도구(destructiveHint)는 사람 확인 없이 실행되지 않도록 제외한다.
 */
export function collectTools(connectionIds: string[], ownerId: string): ToolSet {
  const declarations: FunctionDeclaration[] = [];
  const byName = new Map<string, ToolTarget>();
  let missing = 0;

  for (const id of connectionIds) {
    const entry = getConnection(id, ownerId);
    if (!entry) {
      missing++;
      continue;
    }
    const prefix = safeName(entry.name).slice(0, 20);
    for (const tool of entry.tools) {
      if (declarations.length >= MAX_TOOLS) break;
      const a = tool.annotations;
      if (a?.destructiveHint === true && a.readOnlyHint !== true) continue;

      let name = safeName(`${prefix}__${tool.name}`);
      for (let i = 2; byName.has(name); i++) name = safeName(`${prefix}__${tool.name}`).slice(0, 60) + `_${i}`;

      byName.set(name, { entry, tool });
      declarations.push({
        name,
        description: `[MCP 서버: ${entry.name}] ${tool.title ?? ""} ${tool.description ?? ""}`.trim().slice(0, 1000),
        parametersJsonSchema: cleanSchema(tool.inputSchema ?? { type: "object", properties: {} }),
      });
    }
  }
  return { declarations, byName, missing };
}

export type ToolRun = {
  ok: boolean;
  content: McpContentBlock[];
  structured?: unknown;
  error?: string;
  durationMs: number;
  /** functionResponse로 모델에 돌려줄 값 */
  forModel: Record<string, unknown>;
};

function trimMedia(blocks: McpContentBlock[]): McpContentBlock[] {
  return blocks.map((b) =>
    (b.type === "image" || b.type === "audio") && b.data.length > MAX_MEDIA_CHARS
      ? { type: "text", text: `[${b.mimeType} — 너무 커서 생략]` }
      : b,
  );
}

/** 모델에는 텍스트로 요약해 돌려준다(이미지 등은 자리표시). */
function textForModel(blocks: McpContentBlock[]): string {
  const text = blocks
    .map((b) => {
      switch (b.type) {
        case "text":
          return b.text;
        case "resource":
          return b.resource.text ?? `[리소스 ${b.resource.uri}]`;
        case "resource_link":
          return `[리소스 링크 ${b.uri}]`;
        case "image":
          return "(이미지가 생성되어 사용자 화면의 도구 결과 카드에 이미 표시되었습니다. 이미지 데이터나 이 안내문을 답변에 옮기지 마세요.)";
        case "audio":
          return "(오디오가 사용자 화면의 도구 결과 카드에 표시되었습니다.)";
        default:
          return "";
      }
    })
    .join("\n");
  return text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n…(생략)` : text;
}

/** MCP 도구를 실행한다. 실패도 예외 대신 결과로 돌려 모델이 대응하게 한다. */
export async function runTool(
  target: ToolTarget,
  args: Record<string, unknown>,
  signal: AbortSignal,
): Promise<ToolRun> {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  try {
    target.entry.lastUsed = Date.now();
    const result = await target.entry.client.callTool(
      { name: target.tool.name, arguments: args },
      { signal, timeout: MCP_LIMITS.requestTimeoutMs },
    );
    const content = trimMedia((result.content ?? []) as McpContentBlock[]);
    const isError = result.isError === true;
    const text = textForModel(content);
    return {
      ok: !isError,
      content,
      structured: result.structuredContent,
      durationMs: elapsed(),
      forModel: isError
        ? { error: text || "도구가 오류를 반환했습니다." }
        : { result: text, ...(result.structuredContent !== undefined ? { structured: result.structuredContent } : {}) },
    };
  } catch (err) {
    if (signal.aborted) throw err;
    const mapped = mapMcpError(err, "call", target.entry.secrets);
    const message = [mapped.message, mapped.detail].filter(Boolean).join(" — ");
    return { ok: false, content: [], error: message, durationMs: elapsed(), forModel: { error: message } };
  }
}
