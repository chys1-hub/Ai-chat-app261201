import "server-only";

import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type GenerateContentResponse,
} from "@google/genai";

import type { ChatRequestBody } from "@/lib/chat/types";

// 2026-12 기준 gemini-2.5-flash는 목록에는 있지만 호출 시 404(지원 종료)다.
const DEFAULT_MODEL = "gemini-3.5-flash";

let client: GoogleGenAI | null = null;

function getClient(apiKey: string): GoogleGenAI {
  client ??= new GoogleGenAI({
    apiKey,
    httpOptions: {
      // 일시적 과부하(429·503 등)는 짧게 재시도한다. 도구 실행 뒤 답변 생성 단계에서
      // 한 번의 429로 턴 전체가 실패하던 문제를 막는다. 스트림이 시작된 뒤에는 재시도하지 않는다.
      retryOptions: { attempts: 3, initialDelay: 1, maxDelay: 8 },
    },
  });
  return client;
}

export function getApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || undefined;
}

/** 채팅 외 호출(이미지·음성 생성)용. 키가 없으면 호출부가 오류로 처리한다. */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
  return getClient(apiKey);
}

export function getModelName(): string {
  // 규칙 문서는 LLM_MODEL, 기존 .env.local은 GEMINI_MODEL을 쓴다. 둘 다 지원한다.
  return process.env.LLM_MODEL || process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

export function toContents(messages: ChatRequestBody["messages"]): Content[] {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
}

/**
 * Gemini 스트림을 시작한다. HTTP 오류(401/403/429/5xx)는 첫 조각 전에 예외로 던져진다.
 * 도구가 있으면 function calling을 켠다.
 */
/** 도구가 있을 때 붙이는 시스템 지침: 도구 결과를 근거로 답하게 한다. */
const TOOL_INSTRUCTION = [
  "도구를 쓸 수 있습니다.",
  "그림·이미지를 그려 달라고 하면 generate_image를, 소리·음성으로 들려 달라고 하면 generate_speech를 호출하세요. 텍스트(ASCII 아트 등)로 대신하지 마세요.",
  "최신 정보·계산·외부 데이터가 필요하면 추측하지 말고 알맞은 도구를 호출하세요.",
  "도구를 호출했다면 최종 답변은 도구 결과를 근거로 작성하고, 결과에 없는 내용은 지어내지 마세요.",
  "도구가 오류를 돌려주면 그 사실과 이유를 사용자에게 알려 주세요.",
].join(" ");

export function startGeminiStream(
  apiKey: string,
  contents: Content[],
  functionDeclarations: FunctionDeclaration[],
  signal: AbortSignal,
): Promise<AsyncGenerator<GenerateContentResponse>> {
  const hasTools = functionDeclarations.length > 0;
  return getClient(apiKey).models.generateContentStream({
    model: getModelName(),
    contents,
    config: {
      abortSignal: signal,
      ...(hasTools ? { tools: [{ functionDeclarations }], systemInstruction: TOOL_INSTRUCTION } : {}),
    },
  });
}
