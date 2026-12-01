"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ChatStatus } from "@/hooks/use-chat";

type Props = {
  status: ChatStatus;
  onSend: (text: string) => void;
  onStop: () => void;
};

export function ChatComposer({ status, onSend, onStop }: Props) {
  const [text, setText] = useState("");
  const busy = status !== "idle";
  const canSend = !busy && text.trim() !== "";
  const showPromptHint = text.startsWith("/");

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText("");
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter는 전송하지 않는다.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="shrink-0 border-t bg-background">
      <form onSubmit={onSubmit} className="mx-auto w-full max-w-3xl px-4 py-3">
        {showPromptHint && (
          <p className="mb-2 text-xs text-muted-foreground" role="status">
            <kbd className="rounded border px-1 font-mono">/</kbd> 는 프롬프트 전용입니다. 등록된
            프롬프트는 MCP 서버를 연결하면 사용할 수 있습니다.
          </p>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            메시지 입력
          </label>
          <Textarea
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="메시지를 입력하세요 ( / 프롬프트)"
            rows={1}
            className="max-h-48 min-h-10 resize-none"
            autoFocus
          />
          {busy ? (
            <Button
              type="button"
              size="icon-lg"
              variant="secondary"
              onClick={onStop}
              aria-label="응답 중지"
            >
              <Square className="fill-current" />
            </Button>
          ) : (
            <Button type="submit" size="icon-lg" disabled={!canSend} aria-label="전송">
              <ArrowUp />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
