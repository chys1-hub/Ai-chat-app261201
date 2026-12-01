"use client";

import { useState, type ReactNode } from "react";
import { Play } from "lucide-react";

import { SchemaFields } from "@/components/inspector/schema-fields";
import { Button } from "@/components/ui/button";
import { buildArgs, initialValues, type Field, type FormValues } from "@/lib/mcp/schema-form";
import type { JsonSchema } from "@/lib/mcp/types";

/** 입력 폼 + 실행 버튼. 검증을 통과하면 onRun(args)을 부른다. */
export function RunForm({
  idPrefix,
  fields,
  schema,
  actionLabel,
  disabled,
  onRun,
}: {
  idPrefix: string;
  fields: Field[];
  schema?: JsonSchema;
  actionLabel: string;
  disabled?: boolean;
  onRun: (args: Record<string, unknown>) => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(fields, schema));
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const built = buildArgs(fields, values);
        setErrors(built.errors);
        if (Object.keys(built.errors).length === 0) onRun(built.args);
      }}
      noValidate
    >
      <SchemaFields
        idPrefix={idPrefix}
        fields={fields}
        values={values}
        errors={errors}
        onChange={(name, v) => setValues((prev) => ({ ...prev, [name]: v }))}
      />
      <div>
        <Button type="submit" disabled={disabled}>
          <Play aria-hidden />
          {actionLabel}
        </Button>
      </div>
    </form>
  );
}

export function DetailHeader({
  name,
  title,
  description,
  children,
}: {
  name: string;
  title?: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="font-mono text-base font-semibold break-all">{name}</h3>
      {title && title !== name && <p className="text-sm">{title}</p>}
      {children}
      {description && (
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

export function SchemaPreview({ label, schema }: { label: string; schema: unknown }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">{label}</summary>
      <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
        {JSON.stringify(schema, null, 2)}
      </pre>
    </details>
  );
}
