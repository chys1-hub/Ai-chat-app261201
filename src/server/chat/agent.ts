import "server-only";

import type { Content, FunctionCall, Part } from "@google/genai";

import type { ChatRequestBody, ChatStreamEvent } from "@/lib/chat/types";
import { isMediaTool, MEDIA_DECLARATIONS, MEDIA_SERVER_NAME, runMediaTool } from "@/server/chat/media-tools";
import { collectTools, runTool } from "@/server/chat/mcp-tools";
import { startGeminiStream, toContents } from "@/server/llm/gemini";

/** 도구 호출 → 결과 → 재응답을 반복하는 최대 횟수 */
const MAX_TOOL_ROUNDS = 5;

type Options = {
  apiKey: string;
  /** 로그인 사용자 id: 본인 MCP 연결만 쓴다. */
  userId: string;
  body: ChatRequestBody;
  signal: AbortSignal;
};

/**
 * 채팅 한 턴을 실행한다. 연결된 MCP 서버의 도구를 Gemini에 제공하고,
 * 모델이 도구를 부르면 실행해 결과를 돌려준 뒤 이어서 응답을 받는다.
 * 첫 Gemini 호출의 HTTP 오류는 첫 yield 전에 예외로 던져진다(호출부가 상태 코드로 응답).
 */
export async function* runChatTurn({ apiKey, userId, body, signal }: Options): AsyncGenerator<ChatStreamEvent> {
  const tools = collectTools(body.mcpConnectionIds ?? [], userId);
  if (tools.missing > 0) {
    console.warn(`[chat] ${tools.missing} MCP connection(s) not found; continuing without them`);
  }
  const contents: Content[] = toContents(body.messages);
  // 내장 미디어 도구(이미지·음성)는 MCP 연결과 무관하게 항상 제공한다.
  const declarations = [...MEDIA_DECLARATIONS, ...tools.declarations];

  for (let round = 0; ; round++) {
    const stream = await startGeminiStream(apiKey, contents, declarations, signal);

    // 다음 요청에 모델 응답을 그대로(thought signature 포함) 돌려줘야 하므로 parts를 모은다.
    const modelParts: Part[] = [];
    const calls: FunctionCall[] = [];
    for await (const chunk of stream) {
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        modelParts.push(part);
        if (part.functionCall) calls.push(part.functionCall);
        else if (part.text && !part.thought) yield { type: "delta", text: part.text };
      }
    }

    if (calls.length === 0) return;
    if (round >= MAX_TOOL_ROUNDS) {
      yield { type: "delta", text: "\n\n(도구 호출 횟수 한도에 도달해 여기서 멈췄습니다.)" };
      return;
    }

    contents.push({ role: "model", parts: modelParts });
    const responses: Part[] = [];

    for (const call of calls) {
      const name = call.name ?? "";
      const target = tools.byName.get(name);
      const args = (call.args ?? {}) as Record<string, unknown>;
      const id = call.id ?? crypto.randomUUID();

      if (isMediaTool(name)) {
        yield { type: "tool_call", call: { id, server: MEDIA_SERVER_NAME, name, args } };
        const start = performance.now();
        const run = await runMediaTool(name, args, signal);
        const durationMs = Math.round(performance.now() - start);
        console.info(`[chat] media ${name} ${run.ok ? "ok" : "error"} ${durationMs}ms`);
        yield { type: "tool_result", id, ok: run.ok, content: run.content, error: run.error, durationMs };
        responses.push({ functionResponse: { id: call.id, name, response: run.forModel } });
        continue;
      }

      yield {
        type: "tool_call",
        call: { id, server: target?.entry.name ?? "?", name: target?.tool.name ?? name, args },
      };

      if (!target) {
        const error = `알 수 없는 도구입니다: ${name}`;
        yield { type: "tool_result", id, ok: false, error, durationMs: 0 };
        responses.push({ functionResponse: { id: call.id, name, response: { error } } });
        continue;
      }

      const run = await runTool(target, args, signal);
      console.info(`[chat] tool ${target.entry.name}/${target.tool.name} ${run.ok ? "ok" : "error"} ${run.durationMs}ms`);
      yield {
        type: "tool_result",
        id,
        ok: run.ok,
        content: run.content,
        structured: run.structured,
        error: run.error,
        durationMs: run.durationMs,
      };
      responses.push({ functionResponse: { id: call.id, name, response: run.forModel } });
    }

    contents.push({ role: "user", parts: responses });
  }
}
