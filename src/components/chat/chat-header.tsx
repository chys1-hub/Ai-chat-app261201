import type { ReactNode } from "react";
import Link from "next/link";
import { Download, MessageSquarePlus, Plug, Sparkles } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";

type Props = {
  modelName: string;
  onNewChat?: () => void;
  canNewChat?: boolean;
  onExport?: () => void;
  canExport?: boolean;
  /** 모바일에서 기록 패널을 여는 버튼 */
  historyTrigger?: ReactNode;
  /** 채팅에서 쓸 MCP 서버 패널을 여는 버튼(없으면 인스펙터 링크) */
  mcpTrigger?: ReactNode;
  /** 계정 메뉴(이메일·로그아웃) */
  account?: ReactNode;
};

export function ChatHeader({
  modelName,
  onNewChat,
  canNewChat = false,
  onExport,
  canExport = false,
  historyTrigger,
  mcpTrigger,
  account,
}: Props) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
      <div className="flex min-w-0 items-center gap-2">
        {historyTrigger}
        <Sparkles className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <h1 className="shrink-0 text-sm font-semibold">AI 채팅</h1>
        <span
          className="truncate rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground"
          title="사용 중인 모델"
        >
          {modelName}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {mcpTrigger ?? (
          <Link
            href="/inspector"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            title="MCP 서버 관리 (Inspector)"
          >
            <Plug aria-hidden />
            <span className="max-sm:sr-only">MCP</span>
          </Link>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={onExport}
          disabled={!canExport}
          aria-label="대화를 Markdown 파일로 저장"
          title="대화를 Markdown 파일로 저장"
        >
          <Download aria-hidden />
          <span className="hidden sm:inline">저장</span>
        </Button>
        <Button variant="ghost" size="sm" onClick={onNewChat} disabled={!canNewChat}>
          <MessageSquarePlus aria-hidden />
          새 대화
        </Button>
        {account}
      </div>
    </header>
  );
}
