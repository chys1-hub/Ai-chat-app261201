"use client";

import { FileText, Link2, Play } from "lucide-react";

import { useMcpSession } from "@/components/inspector/mcp-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMcpCall } from "@/hooks/use-mcp-call";
import { mcpApi } from "@/lib/mcp/api-client";
import type { McpContentBlock, McpResourceContents } from "@/lib/mcp/types";

/** base64 길이로 대략적인 바이트 수 */
function approxBytes(b64: string): string {
  const bytes = Math.floor((b64.length * 3) / 4);
  return bytes > 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
}

function TextBox({ text }: { text: string }) {
  return (
    <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap">
      {text}
    </pre>
  );
}

/** 이미지/오디오는 해당 MIME일 때만 data URI로 그린다. */
function Media({ data, mimeType }: { data: string; mimeType: string }) {
  const src = `data:${mimeType};base64,${data}`;
  if (mimeType.startsWith("image/")) {
    // eslint-disable-next-line @next/next/no-img-element -- 서버가 보낸 base64 이미지
    return <img src={src} alt="도구 결과 이미지" className="max-h-80 max-w-full rounded-lg border" />;
  }
  if (mimeType.startsWith("audio/")) return <audio controls src={src} className="w-full" />;
  return <p className="text-xs text-muted-foreground">{mimeType} · {approxBytes(data)}</p>;
}

export function ResourceContentsView({ contents }: { contents: McpResourceContents }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <FileText className="size-3.5" aria-hidden />
        <span className="font-mono break-all">{contents.uri}</span>
        {contents.mimeType && <Badge variant="outline">{contents.mimeType}</Badge>}
      </div>
      {contents.text !== undefined ? (
        <TextBox text={contents.text} />
      ) : contents.blob !== undefined ? (
        <Media data={contents.blob} mimeType={contents.mimeType ?? "application/octet-stream"} />
      ) : null}
    </div>
  );
}

/** 도구 결과의 resource_link: 눌러서 바로 읽는다. */
function ResourceLinkView({ block }: { block: Extract<McpContentBlock, { type: "resource_link" }> }) {
  const { connectionId, onConnectionLost } = useMcpSession();
  const call = useMcpCall(onConnectionLost);
  const contents = (call.result?.data as { contents?: McpResourceContents[] } | undefined)?.contents;

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link2 className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="font-medium">{block.name ?? "리소스 링크"}</span>
        <span className="font-mono text-xs break-all text-muted-foreground">{block.uri}</span>
        <Button
          size="xs"
          variant="outline"
          disabled={call.running}
          onClick={() => call.run((signal) => mcpApi.readResource(connectionId, block.uri, signal))}
        >
          <Play aria-hidden />
          읽기
        </Button>
      </div>
      {call.error && <p className="text-xs text-destructive">{call.error.message}</p>}
      {contents?.map((c, i) => <ResourceContentsView key={i} contents={c} />)}
    </div>
  );
}

export function ContentBlocks({ blocks }: { blocks: McpContentBlock[] }) {
  if (blocks.length === 0) return <p className="text-xs text-muted-foreground">내용 없음</p>;
  return (
    <div className="flex flex-col gap-2">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "text":
            return <TextBox key={i} text={block.text} />;
          case "image":
          case "audio":
            return <Media key={i} data={block.data} mimeType={block.mimeType} />;
          case "resource_link":
            return <ResourceLinkView key={i} block={block} />;
          case "resource":
            return <ResourceContentsView key={i} contents={block.resource} />;
          default:
            return (
              <p key={i} className="text-xs text-muted-foreground">
                지원하지 않는 내용 형식: {(block as { type?: string }).type}
              </p>
            );
        }
      })}
    </div>
  );
}
