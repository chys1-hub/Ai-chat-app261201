"use client";

import { LoaderCircle, Square } from "lucide-react";

import { CodeBlock } from "@/components/chat/code-block";
import { ContentBlocks, ResourceContentsView } from "@/components/inspector/content-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CallError } from "@/hooks/use-mcp-call";
import type { McpCallResult, McpContentBlock, McpResourceContents } from "@/lib/mcp/types";

type Kind = "tool" | "resource" | "prompt";

type Props = {
  kind: Kind;
  running: boolean;
  result: McpCallResult | null;
  error: CallError | null;
  cancelled: boolean;
  cancel: () => void;
};

type ToolData = { content?: McpContentBlock[]; structuredContent?: unknown; isError?: boolean };
type ResourceData = { contents?: McpResourceContents[] };
type PromptData = { description?: string; messages?: { role: string; content: McpContentBlock }[] };

function Body({ kind, data }: { kind: Kind; data: unknown }) {
  if (kind === "tool") {
    const d = data as ToolData;
    return (
      <div className="flex flex-col gap-3">
        <ContentBlocks blocks={d.content ?? []} />
        {d.structuredContent !== undefined && (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">structuredContent</span>
            <CodeBlock code={JSON.stringify(d.structuredContent, null, 2)} language="json" />
          </div>
        )}
      </div>
    );
  }
  if (kind === "resource") {
    const d = data as ResourceData;
    return (
      <div className="flex flex-col gap-3">
        {(d.contents ?? []).map((c, i) => (
          <ResourceContentsView key={i} contents={c} />
        ))}
      </div>
    );
  }
  const d = data as PromptData;
  return (
    <div className="flex flex-col gap-3">
      {d.description && <p className="text-sm text-muted-foreground">{d.description}</p>}
      {(d.messages ?? []).map((m, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <Badge variant="outline">{m.role}</Badge>
          <ContentBlocks blocks={[m.content]} />
        </div>
      ))}
    </div>
  );
}

/** 실행 상태와 결과. 내용 블록을 형식별로 그리고 원본 JSON도 볼 수 있다. */
export function ResultView({ kind, running, result, error, cancelled, cancel }: Props) {
  if (running) {
    return (
      <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
        실행 중…
        <Button size="xs" variant="outline" onClick={cancel}>
          <Square aria-hidden />
          취소
        </Button>
      </div>
    );
  }
  if (cancelled) {
    return <p role="status" className="text-sm text-muted-foreground">요청을 취소했습니다.</p>;
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
        <p className="text-sm text-destructive">{error.message}</p>
        {error.detail && (
          <pre className="max-h-48 overflow-auto font-mono text-xs whitespace-pre-wrap text-muted-foreground">
            {error.detail}
          </pre>
        )}
      </div>
    );
  }
  if (!result) {
    return <p className="text-sm text-muted-foreground">아직 실행하지 않았습니다.</p>;
  }

  return (
    <section aria-label="실행 결과" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge variant={result.ok ? "secondary" : "destructive"}>
          {result.ok ? "성공" : kind === "tool" ? "도구 오류 (isError)" : "오류"}
        </Badge>
        <span className="text-xs text-muted-foreground">{result.durationMs}ms</span>
      </div>
      <Body kind={kind} data={result.data} />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">원본 JSON</summary>
        <div className="mt-2">
          <CodeBlock code={JSON.stringify(result.data, null, 2)} language="json" />
        </div>
      </details>
    </section>
  );
}
