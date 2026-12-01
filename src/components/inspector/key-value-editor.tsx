"use client";

import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { KeyValue } from "@/lib/mcp/types";

type Props = {
  label: string;
  items: KeyValue[];
  onChange: (items: KeyValue[]) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
};

/** env·헤더 편집기. 값은 비밀번호 입력으로 가린다. */
export function KeyValueEditor({ label, items, onChange, keyPlaceholder, valuePlaceholder }: Props) {
  const set = (i: number, patch: Partial<KeyValue>) =>
    onChange(items.map((kv, idx) => (idx === i ? { ...kv, ...patch } : kv)));

  return (
    <fieldset className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <legend className="text-sm font-medium">{label}</legend>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => onChange([...items, { key: "", value: "" }])}
        >
          <Plus aria-hidden />
          추가
        </Button>
      </div>
      {items.length === 0 && <p className="text-xs text-muted-foreground">없음</p>}
      {items.map((kv, i) => (
        <div key={i} className="flex gap-2">
          <Input
            aria-label={`${label} ${i + 1} 이름`}
            value={kv.key}
            onChange={(e) => set(i, { key: e.target.value })}
            placeholder={keyPlaceholder}
            className="font-mono text-xs"
          />
          <Input
            aria-label={`${label} ${i + 1} 값`}
            type="password"
            autoComplete="off"
            value={kv.value}
            onChange={(e) => set(i, { value: e.target.value })}
            placeholder={kv.key && !kv.value ? "비우면 보내지 않음" : valuePlaceholder}
            className="font-mono text-xs"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onChange(items.filter((_, idx) => idx !== i))}
            aria-label={`${label} ${i + 1} 삭제`}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
    </fieldset>
  );
}
