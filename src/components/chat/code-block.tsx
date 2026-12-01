"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

type Props = {
  code: string;
  language?: string;
};

export function CodeBlock({ code, language }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // 권한 거부 등. 버튼 상태만 그대로 둔다.
    }
  };

  return (
    <div className="not-prose my-3 overflow-hidden rounded-lg border bg-zinc-950 text-zinc-50">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1">
        <span className="font-mono text-xs text-zinc-400">{language ?? "text"}</span>
        <Button
          variant="ghost"
          size="xs"
          onClick={copy}
          className="text-zinc-300 hover:bg-white/10 hover:text-white"
          aria-label={copied ? "복사됨" : "코드 복사"}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "복사됨" : "복사"}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}
