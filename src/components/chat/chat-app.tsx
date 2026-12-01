"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { History, LoaderCircle, RotateCw } from "lucide-react";

import { UserMenu } from "@/components/auth/user-menu";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatHeader } from "@/components/chat/chat-header";
import { ChatHistory } from "@/components/chat/chat-history";
import { ImportLocalButton } from "@/components/chat/import-local-button";
import { McpSheet } from "@/components/chat/mcp-sheet";
import { MessageList } from "@/components/chat/message-list";
import { StorageBanner } from "@/components/chat/storage-banner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useChat } from "@/hooks/use-chat";
import { useMcpServers } from "@/hooks/use-mcp-servers";
import { useSessions } from "@/hooks/use-sessions";
import { sessionTitle } from "@/lib/chat/compact";
import { downloadMarkdown } from "@/lib/chat/export";
import type { ChatMessage } from "@/lib/chat/types";

const noopSubscribe = () => () => {};

/** 서버 렌더에서는 false, 브라우저에서는 true. 클라이언트 전용 화면의 하이드레이션 불일치를 막는다. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

type AppProps = { modelName: string; email: string };

export function ChatApp(props: AppProps) {
  const isClient = useIsClient();
  if (!isClient) {
    return (
      <div className="flex h-dvh">
        <aside className="hidden w-64 shrink-0 border-r bg-muted/30 md:block" />
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatHeader modelName={props.modelName} />
          <StorageBanner />
          <div className="flex-1" aria-busy="true" />
        </div>
      </div>
    );
  }
  return <ChatWorkspace {...props} />;
}

/** 불러오기 중·실패 표시(문구 + 다시 시도) */
function LoadState({ error, onRetry, children }: { error: boolean; onRetry: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground" aria-busy={!error}>
      {error ? (
        <>
          <p role="alert">{children}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden />
            다시 시도
          </Button>
        </>
      ) : (
        <LoaderCircle className="size-5 animate-spin" aria-label="불러오는 중" />
      )}
    </div>
  );
}

function ChatWorkspace({ modelName, email }: AppProps) {
  const s = useSessions();
  // MCP 연결은 탭 안에서 공유된다(인스펙터에서 연결한 서버도 여기서 보인다).
  const mcp = useMcpServers();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const exportRoom = async (id: string, title: string) => {
    try {
      downloadMarkdown(title, await s.messagesOf(id));
    } catch {
      window.alert("대화를 불러오지 못해 저장할 수 없습니다.");
    }
  };

  const sidebar = (
    <>
      {s.listStatus === "ready" ? (
        <ChatHistory
          sessions={s.rooms}
          activeId={s.activeId}
          disabled={busy}
          onSelect={(id) => {
            setHistoryOpen(false);
            s.select(id);
          }}
          onExport={(r) => void exportRoom(r.id, r.title)}
          onRemove={(id) => void s.remove(id)}
        />
      ) : (
        <LoadState error={s.listStatus === "error"} onRetry={s.reloadList}>
          채팅방 목록을 불러오지 못했습니다.
        </LoadState>
      )}
      <div className="border-t p-3 empty:hidden">
        <ImportLocalButton
          disabled={busy}
          onImported={() => {
            void s.reloadList();
            mcp.reloadServers();
          }}
        />
      </div>
    </>
  );

  const header = (messages: ChatMessage[], canAct: boolean) => (
    <ChatHeader
      modelName={modelName}
      onNewChat={s.create}
      canNewChat={canAct && messages.length > 0}
      onExport={() => downloadMarkdown(sessionTitle(messages), messages)}
      canExport={canAct && messages.length > 0}
      mcpTrigger={<McpSheet mcp={mcp} disabled={!canAct} />}
      account={<UserMenu email={email} />}
      historyTrigger={
        <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
          <SheetTrigger
            render={<Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="대화 기록 열기" />}
          >
            <History />
          </SheetTrigger>
          <SheetContent side="left" className="w-72 gap-0 p-0">
            <SheetHeader className="border-b">
              <SheetTitle>대화 기록</SheetTitle>
            </SheetHeader>
            {sidebar}
          </SheetContent>
        </Sheet>
      }
    />
  );

  return (
    <div className="flex h-dvh">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-muted/30 md:flex">
        <div className="flex h-14 shrink-0 items-center border-b px-4 text-sm font-semibold">대화 기록</div>
        {sidebar}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {s.activeMessages ? (
          // 방이 바뀌면 key로 대화 화면을 다시 마운트한다(진행 중 요청은 언마운트 시 중단).
          <ChatView
            key={s.activeId}
            initialMessages={s.activeMessages}
            onSave={(messages) => s.save(s.activeId, messages)}
            connectedIds={mcp.connectedIds}
            onBusyChange={setBusy}
            renderHeader={header}
          />
        ) : (
          <>
            {header([], false)}
            <StorageBanner />
            <LoadState error={s.roomStatus === "error" || s.listStatus === "error"} onRetry={s.listStatus === "error" ? s.reloadList : s.reloadRoom}>
              대화를 불러오지 못했습니다.
            </LoadState>
          </>
        )}
        {s.saveError && (
          <div role="alert" className="flex items-center justify-between gap-2 border-t bg-destructive/10 px-4 py-2 text-xs text-destructive">
            <span>{s.saveError}</span>
            <Button variant="outline" size="xs" onClick={s.retrySave}>
              다시 저장
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

type ChatViewProps = {
  initialMessages: ChatMessage[];
  onSave: (messages: ChatMessage[]) => void;
  connectedIds: string[];
  onBusyChange: (busy: boolean) => void;
  renderHeader: (messages: ChatMessage[], canAct: boolean) => ReactNode;
};

function ChatView({ initialMessages, onSave, connectedIds, onBusyChange, renderHeader }: ChatViewProps) {
  const { messages, status, error, stopped, send, retry, editAndResend, stop } = useChat(
    initialMessages,
    onSave,
    connectedIds,
  );
  const busy = status !== "idle";
  // 응답 중에는 사이드바(방 전환·삭제·가져오기)를 막는다. 언마운트 시 해제.
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);

  return (
    <>
      {renderHeader(messages, !busy)}
      <StorageBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <MessageList
          messages={messages}
          status={status}
          error={error}
          stopped={stopped}
          onRetry={retry}
          onEditAndResend={editAndResend}
        />
        <ChatComposer status={status} onSend={send} onStop={stop} />
      </main>
    </>
  );
}
