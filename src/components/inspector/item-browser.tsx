"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Item = { key: string; title: string; subtitle?: string };

type Props = {
  label: string;
  items: Item[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  emptyText: string;
  children: ReactNode;
};

/** 왼쪽 검색 목록 + 오른쪽 상세. Tools/Resources/Prompts 탭이 공유한다. */
export function ItemBrowser({ label, items, selectedKey, onSelect, emptyText, children }: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) => `${i.title} ${i.subtitle ?? ""}`.toLowerCase().includes(q))
    : items;

  if (items.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <div className="grid min-h-0 gap-4 lg:grid-cols-[16rem_1fr]">
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            aria-label={`${label} 검색`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="검색"
            className="pl-8"
          />
        </div>
        <ul aria-label={label} className="flex flex-col gap-0.5 lg:max-h-[60dvh] lg:overflow-y-auto">
          {filtered.map((i) => (
            <li key={i.key}>
              <button
                type="button"
                onClick={() => onSelect(i.key)}
                aria-current={i.key === selectedKey ? "true" : undefined}
                className={cn(
                  "flex w-full flex-col rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  i.key === selectedKey ? "bg-muted" : "hover:bg-muted/60",
                )}
              >
                <span className="truncate font-mono text-sm">{i.title}</span>
                {i.subtitle && (
                  <span className="truncate text-xs text-muted-foreground">{i.subtitle}</span>
                )}
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-2.5 py-2 text-xs text-muted-foreground">검색 결과가 없습니다</li>
          )}
        </ul>
      </div>
      <div className="min-w-0 rounded-xl border p-4">{children}</div>
    </div>
  );
}
