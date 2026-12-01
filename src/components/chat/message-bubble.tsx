import { Markdown } from "@/components/chat/markdown";
import { ToolCallCard } from "@/components/chat/tool-call-card";
import type { ChatMessage } from "@/lib/chat/types";

type Props = {
  message: ChatMessage;
  streaming?: boolean;
};

/** AI 응답: MCP 결과 카드(있으면) + 답변 버블. 사용자 메시지는 UserMessage가 그린다. */
export function MessageBubble({ message, streaming = false }: Props) {
  const toolCalls = message.toolCalls ?? [];
  return (
    <div className="flex flex-col items-start gap-2">
      {toolCalls.length > 0 && (
        <div className="flex w-full max-w-[85%] flex-col gap-2" aria-label="MCP 도구 호출">
          {toolCalls.map((call) => (
            <ToolCallCard key={call.id} call={call} />
          ))}
        </div>
      )}
      {message.content !== "" && (
        <div className="min-w-0 max-w-[85%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5">
          <span className="sr-only">AI: </span>
          <Markdown content={message.content} streaming={streaming} />
          {streaming && (
            <span
              aria-hidden
              className="mt-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-foreground/60"
            />
          )}
        </div>
      )}
    </div>
  );
}

export function TypingIndicator() {
  return (
    <div className="flex justify-start" role="status" aria-label="AI가 응답을 준비하고 있습니다">
      <div className="flex gap-1 rounded-2xl rounded-bl-md bg-muted px-4 py-3.5">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
