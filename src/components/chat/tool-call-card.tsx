"use client";

import { CircleAlert, CircleCheck, LoaderCircle, Wrench } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ToolCallRecord } from "@/lib/chat/types";
import type { McpContentBlock } from "@/lib/mcp/types";

function formatArg(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  const text = JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

function Block({ block }: { block: McpContentBlock }) {
  switch (block.type) {
    case "text":
      return (
        <pre className="max-h-60 overflow-auto rounded-md bg-background/70 p-2 font-mono text-xs break-words whitespace-pre-wrap">
          {block.text}
        </pre>
      );
    case "image":
      return block.mimeType.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- MCP 도구가 보낸 base64 이미지
        <img
          src={`data:${block.mimeType};base64,${block.data}`}
          alt="도구 결과 이미지"
          className="max-h-96 max-w-full rounded-md border"
        />
      ) : null;
    case "audio":
      return <audio controls src={`data:${block.mimeType};base64,${block.data}`} className="w-full" />;
    case "resource_link":
      return <p className="font-mono text-xs break-all text-muted-foreground">🔗 {block.uri}</p>;
    case "resource":
      return block.resource.text !== undefined ? (
        <pre className="max-h-60 overflow-auto rounded-md bg-background/70 p-2 font-mono text-xs whitespace-pre-wrap">
          {block.resource.text}
        </pre>
      ) : (
        <p className="font-mono text-xs break-all text-muted-foreground">📄 {block.resource.uri}</p>
      );
    default:
      return null;
  }
}

/** 타임라인의 MCP 결과 카드: 어떤 서버의 어떤 도구를 어떤 인자로 불렀고 무엇이 돌아왔는지. */
export function ToolCallCard({ call }: { call: ToolCallRecord }) {
  const running = call.status === "running";
  const failed = call.status === "error";
  const hasArgs = Object.keys(call.args).length > 0;
  // 이미지·오디오 결과는 펼친 채로 보여 준다(접혀 있으면 생성 결과가 안 보인다).
  const hasMedia = call.content?.some((b) => b.type === "image" || b.type === "audio") ?? false;

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm",
        failed && "border-destructive/40",
      )}
      aria-busy={running}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Wrench className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="font-mono font-medium">{call.name}</span>
        <span className="text-xs text-muted-foreground">· {call.server}</span>
        <span className="ml-auto flex items-center gap-1 text-xs">
          {running && (
            <>
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              <span className="text-muted-foreground">도구 실행 중…</span>
            </>
          )}
          {call.status === "done" && (
            <>
              <CircleCheck className="size-3.5 text-emerald-600" aria-hidden />
              <span className="text-muted-foreground">완료 {call.durationMs}ms</span>
            </>
          )}
          {failed && (
            <>
              <CircleAlert className="size-3.5 text-destructive" aria-hidden />
              <span className="text-destructive">실패</span>
            </>
          )}
        </span>
      </div>

      {/* 어떤 매개변수로 불렀는지 항상 보여 준다 */}
      <dl className="flex flex-wrap gap-1.5 text-xs" aria-label="매개변수">
        {hasArgs ? (
          Object.entries(call.args).map(([key, value]) => (
            <div key={key} className="flex max-w-full items-baseline gap-1 rounded-md bg-muted px-2 py-0.5">
              <dt className="font-mono text-muted-foreground">{key}</dt>
              <dd className="truncate font-mono" title={formatArg(value)}>
                {formatArg(value)}
              </dd>
            </div>
          ))
        ) : (
          <span className="text-muted-foreground">매개변수 없음</span>
        )}
      </dl>

      {call.error && <p className="text-xs text-destructive">{call.error}</p>}

      {(call.content?.length ?? 0) > 0 && (
        <details className="text-xs" open={failed || hasMedia}>
          <summary className="cursor-pointer text-muted-foreground">결과</summary>
          <div className="mt-1 flex flex-col gap-1.5">
            {call.content!.map((b, i) => (
              <Block key={i} block={b} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
