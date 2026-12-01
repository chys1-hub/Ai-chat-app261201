"use client";

import { Download, Ellipsis, MessageSquare, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { StoredSession } from "@/lib/storage";

type Props = {
  sessions: StoredSession[];
  activeId: string;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onExport: (session: StoredSession) => void;
  onRemove: (id: string) => void;
};

const dayFormat = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" });

function formatTime(ts: number): string {
  const date = new Date(ts);
  return date.toDateString() === new Date().toDateString()
    ? timeFormat.format(date)
    : dayFormat.format(date);
}

export function ChatHistory({
  sessions,
  activeId,
  disabled = false,
  onSelect,
  onExport,
  onRemove,
}: Props) {
  if (sessions.length === 0) {
    return <p className="px-3 py-6 text-center text-xs text-muted-foreground">대화 기록이 없습니다</p>;
  }

  return (
    <nav aria-label="대화 기록" className="min-h-0 flex-1 overflow-y-auto p-2">
      <ul className="flex flex-col gap-0.5">
        {sessions.map((s) => {
          const active = s.id === activeId;
          return (
            <li key={s.id} className="group relative">
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                disabled={disabled}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg py-2 pr-9 pl-2.5 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60",
                  active ? "bg-muted font-medium" : "hover:bg-muted/60",
                )}
              >
                <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground group-focus-within:invisible group-hover:invisible max-md:hidden">
                  {formatTime(s.updatedAt)}
                </span>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`${s.title} 옵션`}
                      className="absolute top-1/2 right-1.5 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 max-md:opacity-100"
                    />
                  }
                >
                  <Ellipsis aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => onExport(s)}>
                    <Download aria-hidden />
                    Markdown으로 저장
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm(`"${s.title}" 대화를 삭제할까요?`)) onRemove(s.id);
                    }}
                  >
                    <Trash2 aria-hidden />
                    삭제
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
