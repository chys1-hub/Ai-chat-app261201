/**
 * 스트리밍 중인 미완성 마크다운을 화면용으로 임시 보정한다. 저장 값은 바꾸지 않는다.
 * - 닫히지 않은 코드 펜스(```)를 닫는다.
 * - 코드 블록 밖의 짝이 안 맞는 인라인 코드(`), 굵게(**), 취소선(~~)을 닫는다.
 * - 끝에 걸린 미완성 링크 `[텍스트](url` 는 텍스트만 남긴다.
 */
export function repairMarkdown(text: string): string {
  const fenceCount = (text.match(/^\s*(```|~~~)/gm) ?? []).length;
  if (fenceCount % 2 === 1) {
    // 코드 블록 안에서는 인라인 기호를 건드리지 않는다.
    return text.endsWith("\n") ? `${text}\`\`\`` : `${text}\n\`\`\``;
  }

  // 마지막 줄 단위로만 보정한다(완성된 앞부분은 그대로 둔다).
  const lastBreak = text.lastIndexOf("\n");
  const head = text.slice(0, lastBreak + 1);
  let tail = text.slice(lastBreak + 1);

  tail = tail.replace(/\[([^\]]*)\]\([^)]*$/, "$1"); // [text](url... → text
  tail = tail.replace(/\[([^\]]*)$/, "$1"); // [text... → text

  const backticks = (tail.match(/`/g) ?? []).length;
  if (backticks % 2 === 1) tail += "`";

  const withoutCode = tail.replace(/`[^`]*`/g, "");
  if ((withoutCode.match(/\*\*/g) ?? []).length % 2 === 1) tail += "**";
  if ((withoutCode.match(/~~/g) ?? []).length % 2 === 1) tail += "~~";

  return head + tail;
}
