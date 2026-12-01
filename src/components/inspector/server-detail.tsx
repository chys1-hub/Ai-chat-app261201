"use client";

import { useMemo, useState } from "react";
import { LoaderCircle, Plug, PlugZap, RefreshCw, Unplug } from "lucide-react";

import { McpSessionProvider } from "@/components/inspector/mcp-session";
import { PromptsPanel } from "@/components/inspector/prompts-panel";
import { ResourcesPanel } from "@/components/inspector/resources-panel";
import { StatusLabel } from "@/components/inspector/status";
import { ToolsPanel } from "@/components/inspector/tools-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  TRANSPORT_LABEL,
  type McpCapabilities,
  type McpConnection,
  type McpServerConfig,
} from "@/lib/mcp/types";

type Props = {
  server: McpServerConfig;
  connection: McpConnection;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => Promise<void>;
  onConnectionLost: () => void;
};

export function ServerDetail(props: Props) {
  const { server, connection, onConnect, onDisconnect, onRefresh, onConnectionLost } = props;
  const { status, capabilities, error, errorDetail, connectionId } = connection;
  const target =
    server.transport === "stdio" ? [server.command, ...server.args].join(" ") : server.url;
  const missingSecrets = [...server.env, ...server.headers].filter((kv) => kv.key && !kv.value);
  const session = useMemo(
    () => (connectionId ? { connectionId, onConnectionLost } : null),
    [connectionId, onConnectionLost],
  );

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <section aria-label="서버 정보" className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{server.name}</h2>
            <Badge variant="outline">{TRANSPORT_LABEL[server.transport]}</Badge>
            <StatusLabel status={status} />
          </div>
          <code className="truncate font-mono text-xs text-muted-foreground">{target}</code>
          {capabilities && <ServerMeta capabilities={capabilities} />}
        </div>
        <div className="flex gap-2">
          {status === "connected" && <RefreshButton onRefresh={onRefresh} />}
          <ConnectButton status={status} onConnect={onConnect} onDisconnect={onDisconnect} />
        </div>
      </section>

      {missingSecrets.length > 0 && status !== "connected" && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
          값이 비어 있는 항목: {missingSecrets.map((kv) => kv.key).join(", ")} — 빈 항목은 보내지
          않으므로 MCP 서버가 자체 설정(.env 등)을 씁니다. 직접 값을 넘겨야 하면 편집에서 입력하세요
          (브라우저에 저장되지 않음).
        </p>
      )}

      {status === "error" && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
          <p className="text-sm text-destructive">{error}</p>
          {errorDetail && (
            <pre className="max-h-60 overflow-auto font-mono text-xs whitespace-pre-wrap text-muted-foreground">
              {errorDetail}
            </pre>
          )}
        </div>
      )}

      {status === "connected" && capabilities && session ? (
        <McpSessionProvider value={session}>
          {capabilities.instructions && (
            <details className="rounded-lg border px-3 py-2 text-sm">
              <summary className="cursor-pointer text-muted-foreground">서버 안내(instructions)</summary>
              <p className="mt-2 whitespace-pre-wrap">{capabilities.instructions}</p>
            </details>
          )}
          <CapabilityTabs capabilities={capabilities} />
        </McpSessionProvider>
      ) : (
        status !== "error" && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-center text-muted-foreground">
            <Plug className="size-6" aria-hidden />
            <p className="text-sm">
              {status === "connecting"
                ? "연결하는 중입니다… (stdio 서버는 처음 실행 시 패키지 설치로 오래 걸릴 수 있습니다)"
                : "연결하면 Tools · Resources · Prompts를 확인할 수 있습니다."}
            </p>
          </div>
        )
      )}
    </div>
  );
}

function ServerMeta({ capabilities }: { capabilities: McpCapabilities }) {
  const { serverInfo, protocolVersion, era } = capabilities;
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>
        {serverInfo.title ?? serverInfo.name} v{serverInfo.version}
      </span>
      {protocolVersion && (
        <Badge variant="outline" title={era === "modern" ? "2026 스펙(modern)" : "2025 이전 스펙(legacy)"}>
          MCP {protocolVersion}
        </Badge>
      )}
    </p>
  );
}

function RefreshButton({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onRefresh();
        } catch {
          // 연결 오류는 다음 호출에서 표시된다.
        } finally {
          setBusy(false);
        }
      }}
      aria-label="목록 새로고침"
    >
      <RefreshCw className={busy ? "animate-spin" : undefined} aria-hidden />
      <span className="max-sm:sr-only">새로고침</span>
    </Button>
  );
}

function ConnectButton({
  status,
  onConnect,
  onDisconnect,
}: {
  status: McpConnection["status"];
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  if (status === "connected") {
    return (
      <Button variant="outline" onClick={onDisconnect}>
        <Unplug aria-hidden />
        연결 해제
      </Button>
    );
  }
  return (
    <Button onClick={onConnect} disabled={status === "connecting"}>
      {status === "connecting" ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : (
        <PlugZap aria-hidden />
      )}
      {status === "error" ? "다시 연결" : "연결"}
    </Button>
  );
}

function CapabilityTabs({ capabilities }: { capabilities: McpCapabilities }) {
  const [tab, setTab] = useState("tools");
  const { tools, resources, resourceTemplates, prompts } = capabilities;
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
      <TabsList>
        <TabsTrigger value="tools">Tools ({tools.length})</TabsTrigger>
        <TabsTrigger value="resources">
          Resources ({resources.length + resourceTemplates.length})
        </TabsTrigger>
        <TabsTrigger value="prompts">Prompts ({prompts.length})</TabsTrigger>
      </TabsList>
      {/* 목록이 새로고침되면 선택 상태를 다시 잡도록 key를 준다 */}
      <TabsContent value="tools" className="pt-2">
        <ToolsPanel key={tools.map((t) => t.name).join()} tools={tools} />
      </TabsContent>
      <TabsContent value="resources" className="pt-2">
        <ResourcesPanel
          key={resources.length + ":" + resourceTemplates.length}
          resources={resources}
          templates={resourceTemplates}
        />
      </TabsContent>
      <TabsContent value="prompts" className="pt-2">
        <PromptsPanel key={prompts.map((p) => p.name).join()} prompts={prompts} />
      </TabsContent>
    </Tabs>
  );
}
