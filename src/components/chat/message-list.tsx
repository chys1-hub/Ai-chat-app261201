"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleStop, MessageCircle, Pencil, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MessageBubble, TypingIndicator } from "@/components/chat/message-bubble";
import { UserMessage } from "@/components/chat/user-message";
import type { ChatError, ChatMessage } from "@/lib/chat/types";
import type { ChatStatus } from "@/hooks/use-chat";

type Props = {
  messages: ChatMessage[];
  status: ChatStatus;
  error: ChatError | null;
  stopped: boolean;
  onRetry: () => void;
  onEditAndResend: (messageId: string, text: string) => void;
};

/** 바닥에서 이 거리(px) 안에 있을 때만 자동 스크롤한다. */
const STICK_THRESHOLD = 80;

export function MessageList({ messages, status, error, stopped, onRetry, onEditAndResend }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, status, error, stopped]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD;
  };

  const idle = status === "idle";
  const last = messages.at(-1);
  const lastUserId = messages.findLast((m) => m.role === "user")?.id;
  // 모델 응답 대기(첫 응답, 또는 도구 결과를 받은 뒤)일 때만 점 3개를 보인다. 도구 실행 중은 카드가 보여준다.
  const showTyping = status === "waiting";
  const visible = messages.filter((m) => m.content !== "" || (m.toolCalls?.length ?? 0) > 0);

  const submitEdit = (id: string, text: string) => {
    setEditingId(null);
    onEditAndResend(id, text);
  };

  return (
    <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
      <div
        role="log"
        aria-live="polite"
        aria-busy={!idle}
        className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6"
      >
        {visible.length === 0 && idle && !error && <EmptyState />}

        {visible.map((m) =>
          m.role === "user" ? (
            <UserMessage
              key={m.id}
              message={m}
              showActions={idle && m.id === lastUserId}
              editing={idle && editingId === m.id}
              onStartEdit={() => setEditingId(m.id)}
              onCancelEdit={() => setEditingId(null)}
              onSubmitEdit={(text) => submitEdit(m.id, text)}
              onResend={onRetry}
            />
          ) : (
            <MessageBubble
              key={m.id}
              message={m}
              streaming={status === "streaming" && m.id === last?.id}
            />
          ),
        )}

        {showTyping && <TypingIndicator />}

        {stopped && idle && !error && lastUserId && editingId === null && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-4 py-2.5 text-sm"
          >
            <span className="flex items-center gap-2 text-muted-foreground">
              <CircleStop className="size-4 shrink-0" aria-hidden />
              응답을 중단했습니다
            </span>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setEditingId(lastUserId)}>
                <Pencil aria-hidden />
                수정
              </Button>
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RotateCcw aria-hidden />
                다시 보내기
              </Button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
          >
            <div className="flex items-center gap-2 text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden />
              <span>{error.message}</span>
            </div>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw aria-hidden />
              다시 시도
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 py-24 text-center text-muted-foreground">
      <MessageCircle className="size-8" aria-hidden />
      <p className="text-sm font-medium text-foreground">무엇이든 물어보세요</p>
      <p className="text-xs">Enter로 전송, Shift+Enter로 줄바꿈</p>
    </div>
  );
}
