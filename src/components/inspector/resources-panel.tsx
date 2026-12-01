"use client";

import { useState } from "react";
import { Play } from "lucide-react";

import { ItemBrowser } from "@/components/inspector/item-browser";
import { useMcpSession } from "@/components/inspector/mcp-session";
import { ResultView } from "@/components/inspector/result-view";
import { DetailHeader, RunForm } from "@/components/inspector/run-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMcpCall } from "@/hooks/use-mcp-call";
import { mcpApi } from "@/lib/mcp/api-client";
import type { Field } from "@/lib/mcp/schema-form";
import type { McpResource, McpResourceTemplate } from "@/lib/mcp/types";
import { expandTemplate, templateVariables } from "@/lib/mcp/uri-template";

type Props = { resources: McpResource[]; templates: McpResourceTemplate[] };

/** 리소스와 리소스 템플릿을 한 목록에 보여 준다(키 접두사 r:/t:). */
export function ResourcesPanel({ resources, templates }: Props) {
  const items = [
    ...resources.map((r) => ({ key: `r:${r.uri}`, title: r.name, subtitle: r.uri })),
    ...templates.map((t) => ({ key: `t:${t.uriTemplate}`, title: t.name, subtitle: `템플릿 · ${t.uriTemplate}` })),
  ];
  const [selected, setSelected] = useState<string | null>(items[0]?.key ?? null);
  const resource = resources.find((r) => `r:${r.uri}` === selected);
  const template = templates.find((t) => `t:${t.uriTemplate}` === selected);

  return (
    <ItemBrowser
      label="리소스"
      items={items}
      selectedKey={selected}
      onSelect={setSelected}
      emptyText="이 서버는 리소스를 제공하지 않습니다."
    >
      {resource && <ResourceDetail key={resource.uri} resource={resource} />}
      {template && <TemplateDetail key={template.uriTemplate} template={template} />}
    </ItemBrowser>
  );
}

function Meta({ label, value, mimeType }: { label: string; value: string; mimeType?: string }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono text-xs break-all">{value}</dd>
      <dt className="text-muted-foreground">MIME</dt>
      <dd>{mimeType ? <Badge variant="outline">{mimeType}</Badge> : "-"}</dd>
    </dl>
  );
}

function ResourceDetail({ resource }: { resource: McpResource }) {
  const { connectionId, onConnectionLost } = useMcpSession();
  const call = useMcpCall(onConnectionLost);
  return (
    <div className="flex flex-col gap-5">
      <DetailHeader name={resource.name} title={resource.title} description={resource.description} />
      <Meta label="URI" value={resource.uri} mimeType={resource.mimeType} />
      <div>
        <Button
          disabled={call.running}
          onClick={() => call.run((signal) => mcpApi.readResource(connectionId, resource.uri, signal))}
        >
          <Play aria-hidden />
          리소스 읽기
        </Button>
      </div>
      <ResultView kind="resource" {...call} />
    </div>
  );
}

function TemplateDetail({ template }: { template: McpResourceTemplate }) {
  const { connectionId, onConnectionLost } = useMcpSession();
  const call = useMcpCall(onConnectionLost);
  const [lastUri, setLastUri] = useState<string | null>(null);
  const fields: Field[] = templateVariables(template.uriTemplate).map((name) => ({
    name,
    kind: "string",
    required: true,
  }));

  return (
    <div className="flex flex-col gap-5">
      <DetailHeader name={template.name} title={template.title} description={template.description}>
        <Badge variant="secondary" className="w-fit">
          리소스 템플릿
        </Badge>
      </DetailHeader>
      <Meta label="템플릿" value={template.uriTemplate} mimeType={template.mimeType} />
      <RunForm
        idPrefix={`template-${template.name}`}
        fields={fields}
        actionLabel="URI 만들어 읽기"
        disabled={call.running}
        onRun={(args) => {
          const uri = expandTemplate(template.uriTemplate, args as Record<string, string>);
          setLastUri(uri);
          void call.run((signal) => mcpApi.readResource(connectionId, uri, signal));
        }}
      />
      {lastUri && (
        <p className="text-xs text-muted-foreground">
          요청 URI: <code className="font-mono break-all">{lastUri}</code>
        </p>
      )}
      <ResultView kind="resource" {...call} />
    </div>
  );
}
