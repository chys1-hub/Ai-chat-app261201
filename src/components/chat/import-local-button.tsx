"use client";

import { useState } from "react";
import { HardDriveUpload, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { roomsApi } from "@/lib/chat/rooms-api";
import { loadLocalMcpServers, loadLocalSessions } from "@/lib/storage";

type Result = { ok: boolean; text: string };

/**
 * 예전 버전이 이 브라우저(localStorage)에 남긴 대화·MCP 서버 메타를 내 계정으로 가져온다.
 * 사용자가 직접 누를 때만 실행한다. 가져온 뒤에도 브라우저 데이터는 지우지 않는다.
 */
export function ImportLocalButton({ disabled, onImported }: { disabled?: boolean; onImported: () => void }) {
  const [local] = useState(() => ({ sessions: loadLocalSessions(), servers: loadLocalMcpServers() }));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  if (local.sessions.length === 0 && local.servers.length === 0) return null;

  const run = async () => {
    const messages = local.sessions.reduce((n, s) => n + s.messages.length, 0);
    const ok = window.confirm(
      `이 브라우저에 남아 있는 예전 기록을 내 계정으로 가져옵니다.\n\n` +
        `· 대화 ${local.sessions.length}개 (메시지 ${messages}개) → 새 채팅방으로 추가\n` +
        `· MCP 서버 ${local.servers.length}개 (키 이름만, 값 제외)\n\n` +
        `여러 번 누르면 대화가 중복으로 추가됩니다. 계속할까요?`,
    );
    if (!ok) return;

    setBusy(true);
    setResult(null);
    try {
      const r = await roomsApi.importLocal(local.sessions, local.servers);
      setResult({ ok: true, text: `가져오기 완료: 대화 ${r.rooms}개, 메시지 ${r.messages}개, MCP 서버 ${r.mcpServers}개` });
      onImported();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "가져오기에 실패했습니다." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" size="sm" onClick={run} disabled={disabled || busy} className="w-full">
        {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <HardDriveUpload aria-hidden />}
        이 브라우저 기록 가져오기
      </Button>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
          {result.text}
        </p>
      )}
    </div>
  );
}
