"use client";

import { useState } from "react";

import { ItemBrowser } from "@/components/inspector/item-browser";
import { useMcpSession } from "@/components/inspector/mcp-session";
import { ResultView } from "@/components/inspector/result-view";
import { DetailHeader, RunForm } from "@/components/inspector/run-form";
import { useMcpCall } from "@/hooks/use-mcp-call";
import { mcpApi } from "@/lib/mcp/api-client";
import { fieldsFromPromptArgs } from "@/lib/mcp/schema-form";
import type { McpPrompt } from "@/lib/mcp/types";

export function PromptsPanel({ prompts }: { prompts: McpPrompt[] }) {
  const [selected, setSelected] = useState<string | null>(prompts[0]?.name ?? null);
  const prompt = prompts.find((p) => p.name === selected);
  return (
    <ItemBrowser
      label="프롬프트"
      items={prompts.map((p) => ({ key: p.name, title: p.name, subtitle: p.title ?? p.description }))}
      selectedKey={selected}
      onSelect={setSelected}
      emptyText="이 서버는 프롬프트를 제공하지 않습니다."
    >
      {prompt && <PromptDetail key={prompt.name} prompt={prompt} />}
    </ItemBrowser>
  );
}

function PromptDetail({ prompt }: { prompt: McpPrompt }) {
  const { connectionId, onConnectionLost } = useMcpSession();
  const call = useMcpCall(onConnectionLost);
  return (
    <div className="flex flex-col gap-5">
      <DetailHeader name={prompt.name} title={prompt.title} description={prompt.description} />
      <RunForm
        idPrefix={`prompt-${prompt.name}`}
        fields={fieldsFromPromptArgs(prompt.arguments)}
        actionLabel="프롬프트 가져오기"
        disabled={call.running}
        onRun={(args) =>
          void call.run((signal) =>
            mcpApi.getPrompt(connectionId, prompt.name, args as Record<string, string>, signal),
          )
        }
      />
      <ResultView kind="prompt" {...call} />
    </div>
  );
}
