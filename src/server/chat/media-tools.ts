import "server-only";

import type { FunctionDeclaration } from "@google/genai";

import type { McpContentBlock } from "@/lib/mcp/types";
import { getGeminiClient } from "@/server/llm/gemini";

/**
 * MCP 서버 연결 없이도 채팅에서 쓰는 내장 미디어 도구(이미지·음성 생성).
 * 모두 서버에서만 호출하며, 결과는 MCP 결과 카드와 같은 형식(McpContentBlock)으로 돌려준다.
 */

const LIMITS = { prompt: 2000, speech: 3000, timeoutMs: 90_000 } as const;
const CF_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image";
const DEFAULT_TTS_MODEL = "gemini-3.8-flash-tts";
const VOICES = ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"] as const;

/** 서버 표시명(결과 카드의 "· 서버" 자리) */
export const MEDIA_SERVER_NAME = "내장";

export const MEDIA_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "generate_image",
    description:
      "텍스트 설명으로 이미지를 생성해 사용자 화면에 보여 줍니다. 사용자가 그림·이미지·일러스트·사진 생성을 요청하면 호출하세요. 프롬프트는 영어로 구체적으로 쓰면 품질이 좋습니다.",
    parametersJsonSchema: {
      type: "object",
      properties: { prompt: { type: "string", description: "그릴 장면에 대한 구체적인 설명(영어 권장)" } },
      required: ["prompt"],
    },
  },
  {
    name: "generate_speech",
    description:
      "텍스트를 자연스러운 음성(오디오)으로 읽어 사용자 화면에서 재생할 수 있게 합니다. 사용자가 소리·음성·읽어 주기·발음 듣기를 요청하면 호출하세요.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "읽을 텍스트" },
        voice: { type: "string", enum: [...VOICES], description: "목소리(기본 Kore)" },
      },
      required: ["text"],
    },
  },
];

export function isMediaTool(name: string): boolean {
  return name === "generate_image" || name === "generate_speech";
}

export type MediaRun = { ok: boolean; content: McpContentBlock[]; error?: string; forModel: Record<string, unknown> };

const fail = (error: string): MediaRun => ({ ok: false, content: [], error, forModel: { error } });

function arg(args: Record<string, unknown>, key: string, max: number): string | null {
  const v = args[key];
  return typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;
}

/** Cloudflare Workers AI(FLUX.1 schnell). 무료 한도가 있어 설정돼 있으면 우선 쓴다. */
async function imageViaCloudflare(prompt: string, signal: AbortSignal): Promise<McpContentBlock> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "";
  if (!/^[0-9a-fA-F]{32}$/.test(accountId)) throw new Error("CLOUDFLARE_ACCOUNT_ID 형식이 올바르지 않습니다.");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CF_IMAGE_MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN?.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt }),
    signal,
  });
  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: { image?: string };
    errors?: { code?: number; message?: string }[];
  } | null;
  if (!res.ok || !data?.success || !data.result?.image) {
    const detail = data?.errors?.map((e) => `${e.code ?? ""} ${e.message ?? ""}`.trim()).join("; ");
    throw new Error(`Cloudflare 이미지 생성 실패(HTTP ${res.status}${detail ? `, ${detail}` : ""})`);
  }
  return { type: "image", data: data.result.image, mimeType: "image/jpeg" };
}

/** Gemini 이미지 모델. 무료 등급에서는 한도가 0일 수 있다(결제 필요). */
async function imageViaGemini(prompt: string, signal: AbortSignal): Promise<McpContentBlock> {
  const res = await getGeminiClient().models.generateContent({
    model: process.env.GEMINI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL,
    contents: prompt,
    config: { responseModalities: ["IMAGE"], abortSignal: signal },
  });
  const inline = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inline?.data) throw new Error("이미지가 생성되지 않았습니다. 다른 설명으로 다시 시도해 주세요.");
  return { type: "image", data: inline.data, mimeType: inline.mimeType ?? "image/png" };
}

/** 원시 PCM(audio/L16, audio/pcm)은 브라우저가 재생하지 못하므로 WAV 헤더를 붙인다. */
function toPlayableAudio(data: string, mimeType: string): McpContentBlock {
  if (!/audio\/(L16|pcm)/i.test(mimeType)) return { type: "audio", data, mimeType };
  const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1] ?? 24000);
  const pcm = Buffer.from(data, "base64");
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); // fmt 청크 크기
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // 모노
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28); // 바이트/초(16bit 모노)
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return { type: "audio", data: Buffer.concat([header, pcm]).toString("base64"), mimeType: "audio/wav" };
}

async function speech(text: string, voice: string, signal: AbortSignal): Promise<McpContentBlock> {
  const res = await getGeminiClient().models.generateContent({
    model: process.env.GEMINI_TTS_MODEL || DEFAULT_TTS_MODEL,
    contents: text,
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      abortSignal: signal,
      // SDK 기본은 v1인데 speechConfig는 v1beta에만 있다.
      httpOptions: { apiVersion: "v1beta" },
    },
  });
  const inline = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inline?.data) throw new Error("음성이 생성되지 않았습니다.");
  return toPlayableAudio(inline.data, inline.mimeType ?? "audio/wav");
}

/** 외부 API 오류 문구에서 키·토큰이 새지 않게 짧게 줄인다. */
function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return "생성 모델의 사용 한도를 넘었습니다(무료 등급은 이미지 생성 한도가 0일 수 있음). 잠시 후 다시 시도하거나 결제·다른 제공자를 설정해 주세요.";
  }
  return raw.replace(/(Bearer\s+|key=)[^\s&"]+/gi, "$1***").slice(0, 300);
}

export async function runMediaTool(name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<MediaRun> {
  const timed = AbortSignal.any([signal, AbortSignal.timeout(LIMITS.timeoutMs)]);
  try {
    if (name === "generate_image") {
      const prompt = arg(args, "prompt", LIMITS.prompt);
      if (!prompt) return fail(`prompt는 1~${LIMITS.prompt}자 문자열이어야 합니다.`);
      const useCf = Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
      const block = useCf ? await imageViaCloudflare(prompt, timed) : await imageViaGemini(prompt, timed);
      return {
        ok: true,
        content: [block],
        forModel: { result: "이미지를 생성해 사용자 화면에 이미 표시했습니다. 이미지 데이터나 링크를 답변에 쓰지 말고 짧게 설명만 하세요." },
      };
    }
    const text = arg(args, "text", LIMITS.speech);
    if (!text) return fail(`text는 1~${LIMITS.speech}자 문자열이어야 합니다.`);
    const voice = VOICES.find((v) => v === args.voice) ?? VOICES[0];
    const block = await speech(text, voice, timed);
    return {
      ok: true,
      content: [block],
      forModel: { result: "음성을 생성해 사용자 화면에 재생 버튼으로 표시했습니다. 오디오 데이터를 답변에 쓰지 마세요." },
    };
  } catch (err) {
    if (signal.aborted) throw err;
    return fail(errorText(err));
  }
}
