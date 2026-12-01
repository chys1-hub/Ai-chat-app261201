"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { sessionTitle } from "@/lib/chat/compact";
import { roomsApi } from "@/lib/chat/rooms-api";
import type { ChatMessage, RoomSummary } from "@/lib/chat/types";
import { loadActiveRoomId, saveActiveRoomId } from "@/lib/storage";

export type LoadStatus = "loading" | "ready" | "error";

const EMPTY: ChatMessage[] = [];

/**
 * 내 채팅방 목록과 현재 방(계정 저장, /api/rooms).
 * - 목록을 불러온 뒤 이 기기에서 마지막으로 연 방(없으면 가장 최근 방, 그것도 없으면 새 방)을 연다.
 * - 저장은 턴이 끝날 때 메시지 전체를 보낸다. 같은 방 저장은 순서대로 실행한다.
 */
export function useSessions() {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [listStatus, setListStatus] = useState<LoadStatus>("loading");
  const [activeId, setActiveId] = useState<string>("");
  /** 현재 방의 불러오기 상태. id가 activeId와 다르면 아직 불러오는 중이다. */
  const [room, setRoom] = useState<{ id: string; status: LoadStatus; messages: ChatMessage[] }>({
    id: "",
    status: "loading",
    messages: EMPTY,
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  /** 방별로 불러왔거나 저장한 메시지(같은 참조면 다시 저장하지 않는다) */
  const cache = useRef(new Map<string, ChatMessage[]>());
  /** 아직 서버에 없는 새 방 */
  const fresh = useRef(new Set<string>());
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingSave = useRef<{ id: string; messages: ChatMessage[] } | null>(null);

  const newRoom = useCallback(() => {
    const id = crypto.randomUUID();
    fresh.current.add(id);
    cache.current.set(id, EMPTY);
    return id;
  }, []);

  const loadList = useCallback(async () => {
    setListStatus("loading");
    try {
      const list = await roomsApi.list();
      setRooms(list);
      setListStatus("ready");
      setActiveId((cur) => {
        if (cur) return cur;
        const stored = loadActiveRoomId();
        return (stored && list.some((r) => r.id === stored) ? stored : list[0]?.id) ?? newRoom();
      });
    } catch {
      setListStatus("error");
    }
  }, [newRoom]);

  useEffect(() => {
    // 마운트 시 한 번 목록을 불러온다(외부 시스템과 동기화).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 비동기 로드 시작 표시
    void loadList();
  }, [loadList]);

  // 방을 바꾸면 메시지를 불러온다(캐시에 있으면 바로).
  const loadRoom = useCallback(async (id: string) => {
    const cached = cache.current.get(id);
    if (cached) {
      setRoom({ id, status: "ready", messages: cached });
      return;
    }
    setRoom({ id, status: "loading", messages: EMPTY });
    try {
      const detail = await roomsApi.get(id);
      cache.current.set(id, detail.messages);
      setRoom((cur) => (cur.id === id ? { id, status: "ready", messages: detail.messages } : cur));
    } catch {
      setRoom((cur) => (cur.id === id ? { id, status: "error", messages: EMPTY } : cur));
    }
  }, []);

  useEffect(() => {
    if (!activeId) return;
    if (!fresh.current.has(activeId)) saveActiveRoomId(activeId);
    void loadRoom(activeId);
  }, [activeId, loadRoom]);

  const runSave = useCallback((id: string, messages: ChatMessage[]) => {
    const title = sessionTitle(messages);
    pendingSave.current = { id, messages };
    saveQueue.current = saveQueue.current
      .catch(() => {})
      .then(() => roomsApi.save(id, title, messages))
      .then(() => {
        fresh.current.delete(id);
        saveActiveRoomId(id);
        if (pendingSave.current?.messages === messages) pendingSave.current = null;
        setSaveError(null);
      })
      .catch((err: unknown) => {
        setSaveError(err instanceof Error ? err.message : "대화를 저장하지 못했습니다.");
      });
  }, []);

  /** 대화 내용을 저장한다. 빈 대화와 바뀌지 않은 대화는 저장하지 않는다. */
  const save = useCallback(
    (id: string, messages: ChatMessage[]) => {
      if (messages.length === 0 || cache.current.get(id) === messages) return;
      cache.current.set(id, messages);
      const summary: RoomSummary = { id, title: sessionTitle(messages), updatedAt: Date.now() };
      setRooms((prev) => [summary, ...prev.filter((r) => r.id !== id)]);
      runSave(id, messages);
    },
    [runSave],
  );

  const retrySave = useCallback(() => {
    const p = pendingSave.current;
    if (p) runSave(p.id, p.messages);
  }, [runSave]);

  const create = useCallback(() => setActiveId(newRoom()), [newRoom]);

  const select = useCallback((id: string) => setActiveId(id), []);

  const remove = useCallback(
    async (id: string) => {
      try {
        await roomsApi.remove(id);
      } catch (err) {
        // 이미 없는 방(404)은 목록에서만 지운다.
        if (!(err instanceof Error && "status" in err && err.status === 404)) {
          setSaveError(err instanceof Error ? err.message : "채팅방을 삭제하지 못했습니다.");
          return;
        }
      }
      cache.current.delete(id);
      setRooms((prev) => prev.filter((r) => r.id !== id));
      if (id === activeId) setActiveId(newRoom());
    },
    [activeId, newRoom],
  );

  /** 내보내기용: 방 메시지(캐시에 없으면 불러온다) */
  const messagesOf = useCallback(async (id: string) => {
    const cached = cache.current.get(id);
    if (cached) return cached;
    const detail = await roomsApi.get(id);
    cache.current.set(id, detail.messages);
    return detail.messages;
  }, []);

  const roomStatus: LoadStatus = room.id === activeId ? room.status : "loading";
  const activeMessages = roomStatus === "ready" ? room.messages : null;

  return {
    rooms,
    listStatus,
    reloadList: loadList,
    activeId,
    activeMessages,
    roomStatus,
    reloadRoom: () => loadRoom(activeId),
    saveError,
    retrySave,
    save,
    create,
    select,
    remove,
    messagesOf,
  };
}
