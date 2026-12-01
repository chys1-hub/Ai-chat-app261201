import { TriangleAlert } from "lucide-react";

export function StorageBanner() {
  return (
    <div
      role="note"
      className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground"
    >
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      <p>대화는 내 계정에 저장됩니다. 공용·공유 PC에서는 사용 후 로그아웃하세요.</p>
    </div>
  );
}
