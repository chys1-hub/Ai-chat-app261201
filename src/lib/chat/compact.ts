/** 저장용 메시지 축소. 클라이언트·서버 공용, 런타임 의존성 없음. */
import type { ChatMessage } from "@/lib/chat/types";

const MAX_STORED_TOOL_TEXT = 4000;
const TITLE_LENGTH = 40;

/** 도구 결과의 이미지·오디오 데이터와 긴 텍스트는 저장 용량을 위해 줄인다. */
export function compactMessage(m: ChatMessage): ChatMessage {
  if (!m.toolCalls?.length) return m;
  return {
    ...m,
    toolCalls: m.toolCalls.map((t) => ({
      ...t,
      content: t.content?.map((b) =>
        b.type === "image" || b.type === "audio"
          ? { type: "text" as const, text: `[${b.mimeType} — 저장되지 않음]` }
          : b.type === "text" && b.text.length > MAX_STORED_TOOL_TEXT
            ? { ...b, text: `${b.text.slice(0, MAX_STORED_TOOL_TEXT)}\n…(생략)` }
            : b,
      ),
    })),
  };
}

/** 첫 사용자 메시지로 제목을 만든다. */
export function sessionTitle(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === "user")?.content ?? "새 대화";
  const oneLine = first.replace(/\s+/g, " ").trim() || "새 대화";
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH)}…` : oneLine;
}
