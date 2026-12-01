/** JSON Schema(도구 입력)를 폼 값으로 다루는 순수 함수들. */
import type { JsonSchema, McpPromptArgument } from "@/lib/mcp/types";

export type FieldKind = "string" | "number" | "boolean" | "enum" | "json";
export type FormValue = string | boolean;
export type FormValues = Record<string, FormValue>;

export type Field = {
  name: string;
  kind: FieldKind;
  required: boolean;
  description?: string;
  options?: string[];
};

function typeOf(schema: JsonSchema): string | undefined {
  return Array.isArray(schema.type) ? schema.type.find((t) => t !== "null") : schema.type;
}

export function fieldsFromSchema(schema: JsonSchema): Field[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, prop]) => {
    const t = typeOf(prop);
    const kind: FieldKind = prop.enum
      ? "enum"
      : t === "number" || t === "integer"
        ? "number"
        : t === "boolean"
          ? "boolean"
          : t === "string" || t === undefined
            ? "string"
            : "json";
    return {
      name,
      kind,
      required: required.has(name),
      description: prop.description,
      options: prop.enum?.map(String),
    };
  });
}

export function fieldsFromPromptArgs(args: McpPromptArgument[] = []): Field[] {
  return args.map((a) => ({
    name: a.name,
    kind: "string",
    required: a.required ?? false,
    description: a.description,
  }));
}

export function initialValues(fields: Field[], schema?: JsonSchema): FormValues {
  return Object.fromEntries(
    fields.map((f) => {
      const def = schema?.properties?.[f.name]?.default;
      if (f.kind === "boolean") return [f.name, def === true];
      if (f.kind === "json") return [f.name, def === undefined ? "" : JSON.stringify(def, null, 2)];
      return [f.name, def === undefined ? "" : String(def)];
    }),
  );
}

export type BuildResult = { args: Record<string, unknown>; errors: Record<string, string> };

/** 폼 값을 도구 인자로 바꾼다. 빈 선택 필드는 생략한다. */
export function buildArgs(fields: Field[], values: FormValues): BuildResult {
  const args: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const f of fields) {
    const v = values[f.name];
    if (f.kind === "boolean") {
      args[f.name] = v === true;
      continue;
    }
    const text = typeof v === "string" ? v.trim() : "";
    if (text === "") {
      if (f.required) errors[f.name] = "필수 항목입니다.";
      continue;
    }
    if (f.kind === "number") {
      const n = Number(text);
      if (Number.isNaN(n)) errors[f.name] = "숫자를 입력하세요.";
      else args[f.name] = n;
    } else if (f.kind === "json") {
      try {
        args[f.name] = JSON.parse(text);
      } catch {
        errors[f.name] = "올바른 JSON이 아닙니다.";
      }
    } else {
      args[f.name] = text;
    }
  }
  return { args, errors };
}
