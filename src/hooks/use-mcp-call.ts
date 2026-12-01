"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { isConnectionLost, McpClientError } from "@/lib/mcp/api-client";
import type { McpCallResult } from "@/lib/mcp/types";

export type CallError = { message: string; detail?: string };

/**
 * 도구 실행·리소스 읽기·프롬프트 가져오기의 공통 실행 상태.
 * cancel()은 브라우저 요청을 끊고, 서버는 요청 signal로 MCP 호출을 취소한다.
 */
export function useMcpCall(onConnectionLost?: () => void) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<McpCallResult | null>(null);
  const [error, setError] = useState<CallError | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(
    async (call: (signal: AbortSignal) => Promise<McpCallResult>) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(true);
      setError(null);
      setCancelled(false);
      try {
        setResult(await call(controller.signal));
      } catch (err) {
        if (controller.signal.aborted) {
          setCancelled(true);
        } else {
          setResult(null);
          setError(
            err instanceof McpClientError
              ? { message: err.message, detail: err.detail }
              : { message: "실행에 실패했습니다." },
          );
          if (isConnectionLost(err)) onConnectionLost?.();
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setRunning(false);
        }
      }
    },
    [onConnectionLost],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  return { running, result, error, cancelled, run, cancel };
}
