"use client";

import { useState } from "react";
import { CloudUpload, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { loadActiveId, loadMcpServers, loadSessions } from "@/lib/storage";

type Result = { ok: true; text: string } | { ok: false; text: string };

/**
 * 이 브라우저의 localStorage 데이터를 Supabase로 한 번 올린다(같은 출처 /api/data/upload만 호출).
 * MCP 서버는 env·헤더의 키 이름만 올라가고 값은 올라가지 않는다.
 */
export function UploadDataButton({ disabled }: { disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const upload = async () => {
    const sessions = loadSessions();
    const mcpServers = loadMcpServers();
    const messages = sessions.reduce((n, s) => n + s.messages.length, 0);
    const ok = window.confirm(
      `이 브라우저의 데이터를 Supabase(클라우드)에 업로드합니다.\n\n` +
        `· 대화 ${sessions.length}개 (메시지 ${messages}개)\n· MCP 서버 ${mcpServers.length}개 (키 이름만, 값 제외)\n\n` +
        `대화에 민감한 내용이 없는지 확인하세요. 계속할까요?`,
    );
    if (!ok) return;

    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/data/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessions, activeSessionId: loadActiveId(), mcpServers }),
      });
      const body = (await res.json().catch(() => null)) as
        | { sessions: number; messages: number; mcpServers: number; message?: string }
        | null;
      setResult(
        res.ok && body
          ? { ok: true, text: `업로드 완료: 대화 ${body.sessions}개, 메시지 ${body.messages}개, MCP 서버 ${body.mcpServers}개` }
          : { ok: false, text: body?.message ?? `업로드 실패 (${res.status})` },
      );
    } catch {
      setResult({ ok: false, text: "앱 서버에 연결할 수 없습니다." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" size="sm" onClick={upload} disabled={disabled || busy} className="w-full">
        {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <CloudUpload aria-hidden />}
        Supabase에 업로드
      </Button>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
          {result.text}
        </p>
      )}
    </div>
  );
}
