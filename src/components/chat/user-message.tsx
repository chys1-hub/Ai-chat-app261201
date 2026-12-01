"use client";

import { useState, type KeyboardEvent } from "react";
import { Pencil, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ChatMessage } from "@/lib/chat/types";

type Props = {
  message: ChatMessage;
  /** 수정/다시 보내기 버튼 표시 여부(마지막 사용자 메시지 + 대기 상태) */
  showActions: boolean;
  editing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: (text: string) => void;
  onResend: () => void;
};

export function UserMessage(props: Props) {
  const { message, showActions, editing, onStartEdit, onCancelEdit, onSubmitEdit, onResend } =
    props;

  if (editing) {
    return <EditBox initial={message.content} onCancel={onCancelEdit} onSubmit={onSubmitEdit} />;
  }

  return (
    <div className="group flex flex-col items-end gap-1">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-primary-foreground">
        <span className="sr-only">나: </span>
        {message.content}
      </div>
      {showActions && (
        <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          <Button variant="ghost" size="xs" onClick={onStartEdit} aria-label="메시지 수정">
            <Pencil aria-hidden />
            수정
          </Button>
          <Button variant="ghost" size="xs" onClick={onResend} aria-label="다시 보내기">
            <RotateCcw aria-hidden />
            다시 보내기
          </Button>
        </div>
      )}
    </div>
  );
}

function EditBox({
  initial,
  onCancel,
  onSubmit,
}: {
  initial: string;
  onCancel: () => void;
  onSubmit: (text: string) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const canSubmit = draft.trim() !== "";

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSubmit) onSubmit(draft);
    }
  };

  return (
    <div className="ml-auto flex w-full max-w-[85%] flex-col gap-2 rounded-2xl border bg-background p-2">
      <label htmlFor="edit-message" className="sr-only">
        메시지 수정
      </label>
      <Textarea
        id="edit-message"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        className="max-h-60 min-h-16 resize-none border-0 focus-visible:ring-0"
        autoFocus
        onFocus={(e) => e.currentTarget.setSelectionRange(draft.length, draft.length)}
      />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          취소
        </Button>
        <Button size="sm" onClick={() => onSubmit(draft)} disabled={!canSubmit}>
          보내기
        </Button>
      </div>
    </div>
  );
}
