"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileUp, Plus, TriangleAlert } from "lucide-react";

import { ImportDialog } from "@/components/inspector/import-dialog";
import { ServerDetail } from "@/components/inspector/server-detail";
import { ServerFormDialog } from "@/components/inspector/server-form-dialog";
import { ServerList } from "@/components/inspector/server-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { useMcpServers } from "@/hooks/use-mcp-servers";
import { hasSecretValues, toMcpConfigJson } from "@/lib/mcp/config";
import type { McpServerConfig } from "@/lib/mcp/types";

const noopSubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function downloadJson(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function InspectorApp() {
  const isClient = useIsClient();
  return (
    <div className="flex h-dvh flex-col">
      {isClient ? <Inspector /> : <Header />}
    </div>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Link href="/" className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label="채팅으로 돌아가기">
          <ArrowLeft />
        </Link>
        <h1 className="truncate text-sm font-semibold">MCP Inspector</h1>
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </header>
  );
}

type FormState = { mode: "add" } | { mode: "edit"; server: McpServerConfig } | null;

function Inspector() {
  const mcp = useMcpServers();
  const [form, setForm] = useState<FormState>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedId = mcp.selected?.id ?? "";
  const { markLost } = mcp;
  const onConnectionLost = useCallback(() => markLost(selectedId), [markLost, selectedId]);

  const editing = form?.mode === "edit" ? form.server : undefined;
  const otherNames = mcp.servers.filter((s) => s.id !== editing?.id).map((s) => s.name);

  const exportConfig = () => {
    if (
      hasSecretValues(mcp.servers) &&
      !window.confirm("내보낸 파일에 env·헤더 값(API 키 등)이 포함됩니다. 계속할까요?")
    ) {
      return;
    }
    downloadJson(toMcpConfigJson(mcp.servers), "mcp.json");
  };

  return (
    <>
      <Header>
        <Button variant="ghost" size="sm" onClick={() => setImportOpen(true)}>
          <FileUp aria-hidden />
          <span className="max-sm:sr-only">가져오기</span>
        </Button>
        <Button variant="ghost" size="sm" onClick={exportConfig} disabled={mcp.servers.length === 0}>
          <Download aria-hidden />
          <span className="max-sm:sr-only">내보내기</span>
        </Button>
        <Button size="sm" onClick={() => setForm({ mode: "add" })}>
          <Plus aria-hidden />
          서버 추가
        </Button>
      </Header>

      <div role="note" className="flex items-start gap-2 border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
        <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
        <p>
          <strong className="font-medium text-foreground">로컬 개발용 도구</strong> — stdio 서버는 이
          앱 서버에서 명령을 직접 실행합니다. 신뢰할 수 있는 서버만 연결하세요. 서버 목록은 내
          계정에 저장되고 env·헤더 값은 저장하지 않습니다(새로고침하면 다시 입력). 공용 PC에서는 사용 후
          로그아웃하세요.
        </p>
      </div>

      {mcp.loadState === "error" && (
        <div role="alert" className="flex items-center justify-between gap-2 border-b bg-destructive/10 px-4 py-2 text-xs text-destructive">
          <span>계정의 서버 목록을 불러오지 못했습니다.</span>
          <Button variant="outline" size="xs" onClick={mcp.reloadServers}>
            다시 시도
          </Button>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-center justify-between gap-2 border-b bg-emerald-500/10 px-4 py-2 text-xs">
          <span>{notice}</span>
          <Button variant="ghost" size="xs" onClick={() => setNotice(null)}>
            닫기
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <aside className="flex shrink-0 flex-col border-b bg-muted/30 max-md:max-h-56 md:w-72 md:border-r md:border-b-0">
          <div className="flex h-10 shrink-0 items-center px-4 text-xs font-semibold text-muted-foreground">
            서버 {mcp.servers.length > 0 && `(${mcp.servers.length})`}
          </div>
          <ServerList
            servers={mcp.servers}
            selectedId={mcp.selected?.id ?? null}
            connectionOf={mcp.connectionOf}
            onSelect={mcp.select}
            onEdit={(server) => setForm({ mode: "edit", server })}
            onRemove={(server) => {
              if (window.confirm(`"${server.name}" 서버를 삭제할까요?`)) mcp.remove(server.id);
            }}
          />
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto">
          {mcp.selected ? (
            <ServerDetail
              key={mcp.selected.id}
              server={mcp.selected}
              connection={mcp.connectionOf(mcp.selected.id)}
              onConnect={() => void mcp.connect(selectedId)}
              onDisconnect={() => mcp.disconnect(selectedId)}
              onRefresh={() => mcp.refresh(selectedId)}
              onConnectionLost={onConnectionLost}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
              <p className="text-sm">MCP 서버를 추가해 Tools · Resources · Prompts를 확인하세요.</p>
              <div className="flex gap-2">
                <Button onClick={() => setForm({ mode: "add" })}>
                  <Plus aria-hidden />
                  서버 추가
                </Button>
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <FileUp aria-hidden />
                  JSON 가져오기
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>

      <ServerFormDialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        initial={editing}
        otherNames={otherNames}
        onSubmit={(draft) => (editing ? mcp.update(editing.id, draft) : mcp.add(draft))}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        existingNames={mcp.servers.map((s) => s.name)}
        onImport={(drafts) => {
          const { added, updated } = mcp.importDrafts(drafts);
          setNotice(`가져오기 완료: ${added}개 추가, ${updated}개 덮어씀`);
        }}
      />
    </>
  );
}
