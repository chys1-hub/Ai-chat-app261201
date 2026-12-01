"use client";

import { createContext, useContext } from "react";

type McpSession = {
  connectionId: string;
  /** 호출 중 서버 연결이 사라졌을 때 */
  onConnectionLost: () => void;
};

const SessionContext = createContext<McpSession | null>(null);

export const McpSessionProvider = SessionContext.Provider;

/** 연결된 서버 상세 화면 안에서만 쓴다. */
export function useMcpSession(): McpSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useMcpSession must be used inside McpSessionProvider");
  return session;
}
