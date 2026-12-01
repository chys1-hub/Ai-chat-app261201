/** 대화를 Markdown 파일로 내보낸다(브라우저 전용). */
import type { ChatMessage } from "@/lib/chat/types";

export function toMarkdown(title: string, messages: ChatMessage[], date = new Date()): string {
  const header = `# ${title}\n\n> 저장 시각: ${date.toLocaleString("ko-KR")}\n`;
  const body = messages
    .filter((m) => m.content.trim() !== "")
    .map((m) => `## ${m.role === "user" ? "🙋 나" : "🤖 AI"}\n\n${m.content.trim()}\n`)
    .join("\n---\n\n");
  return `${header}\n${body}`;
}

/** 파일 이름에 쓸 수 없는 문자를 바꾸고 날짜를 붙인다. */
export function exportFileName(title: string, date = new Date()): string {
  const safe = title.replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${safe || "chat"}-${stamp}.md`;
}

export function downloadMarkdown(title: string, messages: ChatMessage[]): void {
  const blob = new Blob([toMarkdown(title, messages)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exportFileName(title);
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
