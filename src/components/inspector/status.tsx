import { cn } from "@/lib/utils";
import type { ConnectionStatus } from "@/lib/mcp/types";

const LABEL: Record<ConnectionStatus, string> = {
  disconnected: "연결 안 됨",
  connecting: "연결 중",
  connected: "연결됨",
  error: "오류",
};

const DOT: Record<ConnectionStatus, string> = {
  disconnected: "bg-muted-foreground/40",
  connecting: "bg-amber-500 animate-pulse",
  connected: "bg-emerald-500",
  error: "bg-destructive",
};

export function StatusDot({ status }: { status: ConnectionStatus }) {
  return (
    <span
      role="img"
      aria-label={LABEL[status]}
      className={cn("inline-block size-2 shrink-0 rounded-full", DOT[status])}
    />
  );
}

export function StatusLabel({ status }: { status: ConnectionStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <StatusDot status={status} />
      {LABEL[status]}
    </span>
  );
}
