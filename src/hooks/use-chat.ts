"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { ChatStreamError, streamChat } from "@/lib/chat/stream-client";
import type { ChatError, ChatMessage } from "@/lib/chat/types";

/** waiting: 모델 응답 대기, streaming: 조각 수신 중, tool: MCP 도구 실행 중 */
export type ChatStatus = "idle" | "waiting" | "streaming" | "tool";

const NO_IDS: string[] = [];

function newId(): string {
  return crypto.randomUUID();
}

/** 마지막 유저 메시지까지만 남긴다(재시도용). */
function upToLastUser(messages: ChatMessage[]): ChatMessage[] {
  const idx = messages.findLastIndex((m) => m.role === "user");
  return idx === -1 ? [] : messages.slice(0, idx + 1);
}

/**
 * 대화 하나의 상태. 세션을 바꿀 때는 이 훅을 쓰는 컴포넌트를 key로 다시 마운트한다.
 * onSave는 스트리밍이 끝났을 때만 불린다(조각마다 저장하지 않는다).
 */
export function useChat(
  initialMessages: ChatMessage[],
  onSave: (messages: ChatMessage[]) => void,
  /** 연결된 MCP 서버(도구를 모델에 제공) */
  mcpConnectionIds: string[] = NO_IDS,
) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [error, setError] = useState<ChatError | null>(null);
  /** 사용자가 중지 버튼으로 멈춘 직후인지 */
  const [stopped, setStopped] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const persist = useEffectEvent((list: ChatMessage[]) => onSave(list));

  useEffect(() => {
    if (status === "idle") persist(messages);
  }, [messages, status]);

  // 언마운트 시 진행 중인 요청을 끊는다.
  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(async (history: ChatMessage[], connectionIds: string[]) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const assistantId = newId();
    setMessages([...history, { id: assistantId, role: "assistant", content: "" }]);
    setError(null);
    setStopped(false);
    setStatus("waiting");

    const dropIfEmpty = () =>
      setMessages((prev) =>
        prev.filter((m) => m.id !== assistantId || m.content !== "" || (m.toolCalls?.length ?? 0) > 0),
      );
    const updateAssistant = (fn: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? fn(m) : m)));

    try {
      await streamChat(
        history,
        (event) => {
          if (event.type === "delta") {
            setStatus("streaming");
            updateAssistant((m) => ({ ...m, content: m.content + event.text }));
          } else if (event.type === "tool_call") {
            setStatus("tool");
            updateAssistant((m) => ({
              ...m,
              toolCalls: [...(m.toolCalls ?? []), { ...event.call, status: "running" }],
            }));
          } else if (event.type === "tool_result") {
            // 도구 결과를 받았으니 모델의 다음 응답을 기다린다.
            setStatus("waiting");
            updateAssistant((m) => ({
              ...m,
              toolCalls: m.toolCalls?.map((t) =>
                t.id === event.id
                  ? {
                      ...t,
                      status: event.ok ? "done" : "error",
                      content: event.content,
                      structured: event.structured,
                      error: event.error,
                      durationMs: event.durationMs,
                    }
                  : t,
              ),
            }));
          }
        },
        controller.signal,
        connectionIds,
      );
    } catch (err) {
      dropIfEmpty();
      // 실행 중이던 도구 카드는 '중단됨'으로 바꾼다.
      updateAssistant((m) => ({
        ...m,
        toolCalls: m.toolCalls?.map((t) =>
          t.status === "running" ? { ...t, status: "error", error: "중단됨" } : t,
        ),
      }));
      // 사용자가 멈춘 경우는 오류가 아니라 '중단됨'으로 보여준다.
      // (새 요청이 이전 요청을 끊은 경우는 abortRef가 이미 바뀌어 있으므로 제외)
      if (controller.signal.aborted) {
        if (abortRef.current === controller) setStopped(true);
      } else {
        setError(
          err instanceof ChatStreamError
            ? err.error
            : { code: "UNKNOWN", message: "알 수 없는 오류가 발생했습니다." },
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStatus("idle");
      }
    }
  }, []);

  const send = useCallback(
    (text: string) => {
      const content = text.trim();
      if (!content || status !== "idle") return;
      void run([...messages, { id: newId(), role: "user", content }], mcpConnectionIds);
    },
    [messages, status, run, mcpConnectionIds],
  );

  const retry = useCallback(() => {
    if (status !== "idle") return;
    const history = upToLastUser(messages);
    if (history.length > 0) void run(history, mcpConnectionIds);
  }, [messages, status, run, mcpConnectionIds]);

  /** 사용자 메시지를 고쳐서 그 지점부터 다시 보낸다. 이후 메시지는 버린다. */
  const editAndResend = useCallback(
    (messageId: string, text: string) => {
      const content = text.trim();
      if (!content || status !== "idle") return;
      const idx = messages.findIndex((m) => m.id === messageId && m.role === "user");
      if (idx === -1) return;
      void run([...messages.slice(0, idx), { ...messages[idx], content }], mcpConnectionIds);
    },
    [messages, status, run, mcpConnectionIds],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { messages, status, error, stopped, send, retry, editAndResend, stop };
}
