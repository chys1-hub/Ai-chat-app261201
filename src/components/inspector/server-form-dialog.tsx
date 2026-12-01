"use client";

import { useState, type FormEvent } from "react";

import { KeyValueEditor } from "@/components/inspector/key-value-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { validateDraft, type DraftErrors } from "@/lib/mcp/config";
import { emptyDraft, type McpServerDraft, type McpTransport } from "@/lib/mcp/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 편집 모드일 때의 기존 값 */
  initial?: McpServerDraft;
  /** 중복 검사용(편집 중인 서버 이름 제외) */
  otherNames: string[];
  onSubmit: (draft: McpServerDraft) => void;
};

export function ServerFormDialog({ open, onOpenChange, initial, otherNames, onSubmit }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "서버 편집" : "MCP 서버 추가"}</DialogTitle>
          <DialogDescription>
            env·헤더 값은 브라우저에 저장되지 않습니다. 새로고침하면 다시 입력해야 합니다.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <ServerForm
            initial={initial ?? emptyDraft()}
            otherNames={otherNames}
            onCancel={() => onOpenChange(false)}
            onSubmit={(d) => {
              onSubmit(d);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ServerForm({
  initial,
  otherNames,
  onCancel,
  onSubmit,
}: {
  initial: McpServerDraft;
  otherNames: string[];
  onCancel: () => void;
  onSubmit: (draft: McpServerDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [argsText, setArgsText] = useState(initial.args.join("\n"));
  const [errors, setErrors] = useState<DraftErrors>({});
  const set = (patch: Partial<McpServerDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    // 고친 필드의 오류 문구는 바로 지운다(전송 방식을 바꾸면 전부 지운다).
    setErrors((prev) => {
      if ("transport" in patch) return {};
      const next = { ...prev };
      for (const key of Object.keys(patch)) delete next[key as keyof DraftErrors];
      return next;
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const args = argsText.split("\n").map((a) => a.trim()).filter(Boolean);
    const next = { ...draft, name: draft.name.trim(), args };
    const found = validateDraft(next, otherNames);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(next);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="server-name" label="이름" error={errors.name}>
        <Input
          id="server-name"
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="my-server"
          aria-invalid={!!errors.name}
          autoFocus
        />
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">전송 방식</span>
        <Tabs value={draft.transport} onValueChange={(v) => set({ transport: v as McpTransport })}>
          <TabsList className="w-full">
            <TabsTrigger value="stdio">stdio</TabsTrigger>
            <TabsTrigger value="streamable-http">Streamable HTTP</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {draft.transport === "stdio" ? (
        <>
          <Field id="server-command" label="명령어" error={errors.command}>
            <Input
              id="server-command"
              value={draft.command}
              onChange={(e) => set({ command: e.target.value })}
              placeholder="npx"
              className="font-mono"
              aria-invalid={!!errors.command}
            />
          </Field>
          <Field id="server-args" label="인자 (한 줄에 하나)">
            <Textarea
              id="server-args"
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              placeholder={"-y\n@modelcontextprotocol/server-everything"}
              className="min-h-20 font-mono text-xs"
            />
          </Field>
          <KeyValueEditor
            label="환경 변수"
            items={draft.env}
            onChange={(env) => set({ env })}
            keyPlaceholder="API_KEY"
            valuePlaceholder="값"
          />
        </>
      ) : (
        <>
          <Field id="server-url" label="URL" error={errors.url}>
            <Input
              id="server-url"
              value={draft.url}
              onChange={(e) => set({ url: e.target.value })}
              placeholder="https://example.com/mcp"
              className="font-mono"
              aria-invalid={!!errors.url}
            />
          </Field>
          <KeyValueEditor
            label="헤더"
            items={draft.headers}
            onChange={(headers) => set({ headers })}
            keyPlaceholder="Authorization"
            valuePlaceholder="Bearer ..."
          />
        </>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit">저장</Button>
      </DialogFooter>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
