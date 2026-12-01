"use client";

import { useMemo, useRef, useState } from "react";
import { FileUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { parseMcpConfig, type ImportResult } from "@/lib/mcp/config";
import { TRANSPORT_LABEL, type McpServerDraft } from "@/lib/mcp/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingNames: string[];
  onImport: (drafts: McpServerDraft[]) => void;
};

const EXAMPLE = `{
  "mcpServers": {
    "everything": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-everything"]
    },
    "remote": { "type": "http", "url": "https://example.com/mcp" }
  }
}`;

export function ImportDialog({ open, onOpenChange, existingNames, onImport }: Props) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo((): ImportResult | { error: string } | null => {
    if (!text.trim()) return null;
    try {
      return parseMcpConfig(text);
    } catch (err) {
      return { error: err instanceof Error ? err.message : "읽을 수 없습니다." };
    }
  }, [text]);

  const servers = parsed && "servers" in parsed ? parsed.servers : [];

  const onFile = async (file?: File) => {
    if (file) setText(await file.text());
  };

  const close = (next: boolean) => {
    if (!next) setText("");
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>MCP 설정 가져오기</DialogTitle>
          <DialogDescription>
            Claude Desktop·Cursor 형식의 <code>mcpServers</code> JSON을 붙여 넣거나 파일을 고르세요.
            같은 이름의 서버는 덮어씁니다.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <FileUp aria-hidden />
              파일 선택
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <Textarea
            aria-label="설정 JSON"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE}
            className="min-h-48 font-mono text-xs"
          />
        </div>

        {parsed && "error" in parsed && (
          <p role="alert" className="text-sm text-destructive">
            {parsed.error}
          </p>
        )}

        {parsed && "servers" in parsed && (
          <ul className="flex flex-col gap-1 text-sm" aria-label="가져올 서버">
            {parsed.servers.map((s) => (
              <li key={s.name} className="flex items-center gap-2">
                <span className="font-medium">{s.name}</span>
                <Badge variant="outline">{TRANSPORT_LABEL[s.transport]}</Badge>
                {existingNames.includes(s.name) && <Badge variant="secondary">덮어씀</Badge>}
              </li>
            ))}
            {parsed.placeholders.length > 0 && (
              <li className="rounded-md bg-amber-500/10 px-2 py-1 text-xs">
                예시 값이라 비워서 가져옵니다:{" "}
                {parsed.placeholders.map((p) => `${p.server}.${p.key}`).join(", ")} — 비워 두면 MCP
                서버의 환경변수(.env)를 쓰고, 필요하면 편집에서 실제 값을 입력하세요.
              </li>
            )}
            {parsed.skipped.map((s) => (
              <li key={s.name} className="text-muted-foreground">
                <span className="line-through">{s.name}</span> — 건너뜀: {s.reason}
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            취소
          </Button>
          <Button
            disabled={servers.length === 0}
            onClick={() => {
              onImport(servers);
              close(false);
            }}
          >
            가져오기{servers.length > 0 && ` (${servers.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
