"use client";

import { useCallback, useEffect, useState } from "react";

import type { ChatMessage } from "@/lib/chat/types";
import {
  loadActiveId,
  loadSessions,
  MAX_SESSIONS,
  saveActiveId,
  saveSessions,
  sessionTitle,
  type StoredSession,
} from "@/lib/storage";

type State = { sessions: StoredSession[]; activeId: string };

/** 마지막으로 연 세션을 다시 연다. 없으면 가장 최근 세션, 그것도 없으면 빈 새 대화. */
function initState(): State {
  const sessions = loadSessions();
  const stored = loadActiveId();
  const activeId =
    (stored && sessions.some((s) => s.id === stored) ? stored : sessions[0]?.id) ??
    crypto.randomUUID();
  return { sessions, activeId };
}

/** 세션 목록과 현재 세션. 브라우저에서만 마운트되는 컴포넌트에서 쓴다. */
export function useSessions() {
  const [initial] = useState(initState);
  const [sessions, setSessions] = useState(initial.sessions);
  const [activeId, setActiveId] = useState(initial.activeId);

  useEffect(() => saveSessions(sessions), [sessions]);
  useEffect(() => saveActiveId(activeId), [activeId]);

  /** 대화 내용을 저장한다. 빈 대화는 목록에 넣지 않는다. */
  const save = useCallback((id: string, messages: ChatMessage[]) => {
    if (messages.length === 0) return;
    setSessions((prev) => {
      if (prev.find((s) => s.id === id)?.messages === messages) return prev;
      const next: StoredSession = {
        id,
        title: sessionTitle(messages),
        messages,
        updatedAt: Date.now(),
      };
      return [next, ...prev.filter((s) => s.id !== id)].slice(0, MAX_SESSIONS);
    });
  }, []);

  const create = useCallback(() => setActiveId(crypto.randomUUID()), []);

  const select = useCallback((id: string) => setActiveId(id), []);

  const remove = useCallback(
    (id: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (id === activeId) setActiveId(crypto.randomUUID());
    },
    [activeId],
  );

  const active = sessions.find((s) => s.id === activeId);

  return { sessions, activeId, active, save, create, select, remove };
}
