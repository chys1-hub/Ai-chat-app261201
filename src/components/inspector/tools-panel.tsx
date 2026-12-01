"use client";

import { useState } from "react";

import { ItemBrowser } from "@/components/inspector/item-browser";
import { useMcpSession } from "@/components/inspector/mcp-session";
import { ResultView } from "@/components/inspector/result-view";
import { DetailHeader, RunForm, SchemaPreview } from "@/components/inspector/run-form";
import { Badge } from "@/components/ui/badge";
import { useMcpCall } from "@/hooks/use-mcp-call";
import { mcpApi } from "@/lib/mcp/api-client";
import { fieldsFromSchema } from "@/lib/mcp/schema-form";
import type { McpTool, McpToolAnnotations } from "@/lib/mcp/types";

export function ToolsPanel({ tools }: { tools: McpTool[] }) {
  const [selected, setSelected] = useState<string | null>(tools[0]?.name ?? null);
  const tool = tools.find((t) => t.name === selected);
  return (
    <ItemBrowser
      label="도구"
      items={tools.map((t) => ({ key: t.name, title: t.name, subtitle: t.title ?? t.description }))}
      selectedKey={selected}
      onSelect={setSelected}
      emptyText="이 서버는 도구를 제공하지 않습니다."
    >
      {tool && <ToolDetail key={tool.name} tool={tool} />}
    </ItemBrowser>
  );
}

/** 스펙의 도구 힌트를 배지로. 값이 명시된 것만 보여 준다. */
function AnnotationBadges({ a }: { a?: McpToolAnnotations }) {
  if (!a) return null;
  const badges: { label: string; destructive?: boolean }[] = [];
  if (a.readOnlyHint) badges.push({ label: "읽기 전용" });
  if (a.destructiveHint) badges.push({ label: "파괴적 작업", destructive: true });
  if (a.idempotentHint) badges.push({ label: "멱등" });
  if (a.openWorldHint) badges.push({ label: "외부 시스템 접근" });
  if (badges.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {badges.map((b) => (
        <Badge key={b.label} variant={b.destructive ? "destructive" : "outline"}>
          {b.label}
        </Badge>
      ))}
    </div>
  );
}

function ToolDetail({ tool }: { tool: McpTool }) {
  const { connectionId, onConnectionLost } = useMcpSession();
  const call = useMcpCall(onConnectionLost);
  // 스펙 권고: 파괴적 도구는 실행 전에 사람이 확인한다.
  const needsConfirm = tool.annotations?.destructiveHint === true && tool.annotations?.readOnlyHint !== true;

  return (
    <div className="flex flex-col gap-5">
      <DetailHeader name={tool.name} title={tool.title ?? tool.annotations?.title} description={tool.description}>
        <AnnotationBadges a={tool.annotations} />
      </DetailHeader>
      <RunForm
        idPrefix={`tool-${tool.name}`}
        fields={fieldsFromSchema(tool.inputSchema)}
        schema={tool.inputSchema}
        actionLabel="도구 실행"
        disabled={call.running}
        onRun={(args) => {
          if (needsConfirm && !window.confirm(`"${tool.name}"은(는) 파괴적 작업으로 표시된 도구입니다. 실행할까요?`)) {
            return;
          }
          void call.run((signal) => mcpApi.callTool(connectionId, tool.name, args, signal));
        }}
      />
      <SchemaPreview label="입력 스키마 보기" schema={tool.inputSchema} />
      {tool.outputSchema && <SchemaPreview label="출력 스키마 보기" schema={tool.outputSchema} />}
      <ResultView kind="tool" {...call} />
    </div>
  );
}
