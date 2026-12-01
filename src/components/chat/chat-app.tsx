"use client";

import { useState, useSyncExternalStore } from "react";
import { History } from "lucide-react";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatHeader } from "@/components/chat/chat-header";
import { ChatHistory } from "@/components/chat/chat-history";
import { McpSheet } from "@/components/chat/mcp-sheet";
import { UploadDataButton } from "@/components/chat/upload-data-button";
import { MessageList } from "@/components/chat/message-list";
import { StorageBanner } from "@/components/chat/storage-banner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useChat } from "@/hooks/use-chat";
import { useMcpServers } from "@/hooks/use-mcp-servers";
import { useSessions } from "@/hooks/use-sessions";
import { downloadMarkdown } from "@/lib/chat/export";
import type { ChatMessage } from "@/lib/chat/types";
import { sessionTitle } from "@/lib/storage";

const noopSubscribe = () => () => {};
const EMPTY: ChatMessage[] = [];

/** 서버 렌더에서는 false, 브라우저에서는 true. localStorage 기반 화면의 하이드레이션 불일치를 막는다. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function ChatApp({ modelName }: { modelName: string }) {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="flex h-dvh">
        <aside className="hidden w-64 shrink-0 border-r bg-muted/30 md:block" />
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatHeader modelName={modelName} />
          <StorageBanner />
          <div className="flex-1" aria-busy="true" />
        </div>
      </div>
    );
  }
  return <ChatWorkspace modelName={modelName} />;
}

function ChatWorkspace({ modelName }: { modelName: string }) {
  const { sessions, activeId, active, save, create, select, remove } = useSessions();

  // 세션이 바뀌면 key로 대화 화면을 다시 마운트한다(진행 중 요청은 언마운트 시 중단).
  return (
    <ChatView
      key={activeId}
      modelName={modelName}
      initialMessages={active?.messages ?? EMPTY}
      onSave={(messages) => save(activeId, messages)}
      sessions={sessions}
      activeId={activeId}
      onNewChat={create}
      onSelect={select}
      onRemove={remove}
    />
  );
}

type ChatViewProps = {
  modelName: string;
  initialMessages: ChatMessage[];
  onSave: (messages: ChatMessage[]) => void;
  sessions: ReturnType<typeof useSessions>["sessions"];
  activeId: string;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
};

function ChatView(props: ChatViewProps) {
  const { modelName, initialMessages, onSave, sessions, activeId, onNewChat, onSelect, onRemove } =
    props;
  // MCP 연결은 탭 안에서 공유된다(인스펙터에서 연결한 서버도 여기서 보인다).
  const mcp = useMcpServers();
  const { messages, status, error, stopped, send, retry, editAndResend, stop } = useChat(
    initialMessages,
    onSave,
    mcp.connectedIds,
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const busy = status !== "idle";

  const history = (
    <ChatHistory
      sessions={sessions}
      activeId={activeId}
      disabled={busy}
      onSelect={(id) => {
        setHistoryOpen(false);
        onSelect(id);
      }}
      onExport={(s) => downloadMarkdown(s.title, s.messages)}
      onRemove={onRemove}
    />
  );

  return (
    <div className="flex h-dvh">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-muted/30 md:flex">
        <div className="flex h-14 shrink-0 items-center border-b px-4 text-sm font-semibold">
          대화 기록
        </div>
        {history}
        <div className="border-t p-3">
          <UploadDataButton disabled={busy} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          modelName={modelName}
          onNewChat={onNewChat}
          canNewChat={!busy && messages.length > 0}
          onExport={() => downloadMarkdown(sessionTitle(messages), messages)}
          canExport={!busy && messages.length > 0}
          mcpTrigger={<McpSheet mcp={mcp} disabled={busy} />}
          historyTrigger={
            <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
              <SheetTrigger
                render={
                  <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="대화 기록 열기" />
                }
              >
                <History />
              </SheetTrigger>
              <SheetContent side="left" className="w-72 gap-0 p-0">
                <SheetHeader className="border-b">
                  <SheetTitle>대화 기록</SheetTitle>
                </SheetHeader>
                {history}
                <div className="border-t p-3">
                  <UploadDataButton disabled={busy} />
                </div>
              </SheetContent>
            </Sheet>
          }
        />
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
      </div>
    </div>
  );
}
