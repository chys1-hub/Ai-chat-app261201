import { TriangleAlert } from "lucide-react";

export function StorageBanner() {
  return (
    <div
      role="note"
      className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground"
    >
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      <p>
        대화 기록은 이 브라우저(localStorage)에 저장됩니다. 공용·공유 PC에서는 민감한 정보를
        입력하지 마세요.
      </p>
    </div>
  );
}
