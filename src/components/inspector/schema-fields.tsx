"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Field, FormValue, FormValues } from "@/lib/mcp/schema-form";

type Props = {
  idPrefix: string;
  fields: Field[];
  values: FormValues;
  errors: Record<string, string>;
  onChange: (name: string, value: FormValue) => void;
};

/** JSON Schema에서 만든 필드 목록을 입력 컨트롤로 그린다. */
export function SchemaFields({ idPrefix, fields, values, errors, onChange }: Props) {
  if (fields.length === 0) {
    return <p className="text-xs text-muted-foreground">입력값이 없습니다.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.name}`;
        const error = errors[f.name];
        const value = values[f.name];
        return (
          <div key={f.name} className="flex flex-col gap-1.5">
            {f.kind === "boolean" ? (
              <div className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={value === true}
                  onCheckedChange={(checked) => onChange(f.name, checked === true)}
                />
                <Label htmlFor={id} className="font-mono text-xs">
                  {f.name}
                </Label>
              </div>
            ) : (
              <Label htmlFor={id} className="font-mono text-xs">
                {f.name}
                {f.required && <span className="text-destructive"> *</span>}
                <span className="font-sans font-normal text-muted-foreground"> · {f.kind}</span>
              </Label>
            )}

            {f.kind === "enum" && (
              <Select value={String(value ?? "")} onValueChange={(v) => onChange(f.name, v ?? "")}>
                <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
                  <SelectValue placeholder="선택" />
                </SelectTrigger>
                <SelectContent>
                  {f.options?.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {(f.kind === "string" || f.kind === "number") && (
              <Input
                id={id}
                type={f.kind === "number" ? "number" : "text"}
                value={String(value ?? "")}
                onChange={(e) => onChange(f.name, e.target.value)}
                aria-invalid={!!error}
              />
            )}
            {f.kind === "json" && (
              <Textarea
                id={id}
                value={String(value ?? "")}
                onChange={(e) => onChange(f.name, e.target.value)}
                placeholder="{}"
                className="min-h-20 font-mono text-xs"
                aria-invalid={!!error}
              />
            )}

            {f.description && <p className="text-xs text-muted-foreground">{f.description}</p>}
            {error && (
              <p className="text-xs text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
