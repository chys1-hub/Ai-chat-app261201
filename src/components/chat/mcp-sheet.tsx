"use client";

import Link from "next/link";
import { LoaderCircle, Plug, PlugZap, Settings2, Unplug } from "lucide-react";

import { StatusDot } from "@/components/inspector/status";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { useMcpServers } from "@/hooks/use-mcp-servers";
import { TRANSPORT_LABEL } from "@/lib/mcp/types";

type Mcp = ReturnType<typeof useMcpServers>;

/** 채팅에서 쓸 MCP 서버를 연결/해제한다. 연결된 서버의 도구는 다음 메시지부터 모델에 제공된다. */
export function McpSheet({ mcp, disabled }: { mcp: Mcp; disabled?: boolean }) {
  const connected = mcp.servers.filter((s) => mcp.connectionOf(s.id).status === "connected");
  const toolCount = connected.reduce(
    (n, s) => n + (mcp.connectionOf(s.id).capabilities?.tools.length ?? 0),
    0,
  );

  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`MCP 도구 (${toolCount}개 사용 중)`}
            title="채팅에서 쓸 MCP 서버"
          />
        }
      >
        <Plug aria-hidden />
        <span className="max-sm:sr-only">MCP</span>
        {toolCount > 0 && (
          <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
            {toolCount}
          </Badge>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-80 gap-0 p-0">
        <SheetHeader className="border-b">
          <SheetTitle>MCP 도구</SheetTitle>
          <SheetDescription>
            연결된 서버의 도구를 AI가 필요할 때 호출합니다. 파괴적 작업으로 표시된 도구는 제외됩니다.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
          {mcp.servers.length === 0 && (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              등록된 MCP 서버가 없습니다.
            </p>
          )}
          {mcp.servers.map((s) => {
            const c = mcp.connectionOf(s.id);
            const missing = [...s.env, ...s.headers].filter((kv) => kv.key && !kv.value);
            return (
              <div key={s.id} className="flex flex-col gap-1 rounded-lg border px-3 py-2">
                <div className="flex items-center gap-2">
                  <StatusDot status={c.status} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                  <span className="text-[10px] text-muted-foreground">{TRANSPORT_LABEL[s.transport]}</span>
                </div>
                {c.status === "connected" && (
                  <p className="text-xs text-muted-foreground">도구 {c.capabilities?.tools.length ?? 0}개 사용 가능</p>
                )}
                {c.status === "error" && <p className="text-xs text-destructive">{c.error}</p>}
                {missing.length > 0 && c.status !== "connected" && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    값 없음: {missing.map((kv) => kv.key).join(", ")} — 서버 자체 설정(.env)을 씁니다
                  </p>
                )}
                <div className="flex justify-end">
                  {c.status === "connected" ? (
                    <Button size="xs" variant="outline" disabled={disabled} onClick={() => mcp.disconnect(s.id)}>
                      <Unplug aria-hidden />
                      연결 해제
                    </Button>
                  ) : (
                    <Button
                      size="xs"
                      disabled={disabled || c.status === "connecting"}
                      onClick={() => void mcp.connect(s.id)}
                    >
                      {c.status === "connecting" ? (
                        <LoaderCircle className="animate-spin" aria-hidden />
                      ) : (
                        <PlugZap aria-hidden />
                      )}
                      {c.status === "connecting" ? "연결 중" : "연결"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t p-3">
          <Link href="/inspector" className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}>
            <Settings2 aria-hidden />
            Inspector에서 서버 관리·테스트
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
