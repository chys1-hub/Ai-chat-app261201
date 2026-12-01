"use client";

import { Ellipsis, Pencil, Server, Trash2 } from "lucide-react";

import { StatusDot } from "@/components/inspector/status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { TRANSPORT_LABEL, type McpConnection, type McpServerConfig } from "@/lib/mcp/types";

type Props = {
  servers: McpServerConfig[];
  selectedId: string | null;
  connectionOf: (id: string) => McpConnection;
  onSelect: (id: string) => void;
  onEdit: (server: McpServerConfig) => void;
  onRemove: (server: McpServerConfig) => void;
};

export function ServerList({ servers, selectedId, connectionOf, onSelect, onEdit, onRemove }: Props) {
  if (servers.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-muted-foreground">
        <Server className="size-6" aria-hidden />
        <p className="text-sm">등록된 서버가 없습니다</p>
        <p className="text-xs">서버를 추가하거나 설정 JSON을 가져오세요.</p>
      </div>
    );
  }

  return (
    <nav aria-label="MCP 서버" className="min-h-0 flex-1 overflow-y-auto p-2">
      <ul className="flex flex-col gap-0.5">
        {servers.map((s) => {
          const active = s.id === selectedId;
          const target = s.transport === "stdio" ? [s.command, ...s.args].join(" ") : s.url;
          return (
            <li key={s.id} className="group relative">
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg py-2 pr-9 pl-2.5 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  active ? "bg-muted" : "hover:bg-muted/60",
                )}
              >
                <span className="flex items-center gap-2">
                  <StatusDot status={connectionOf(s.id).status} />
                  <span className="min-w-0 truncate font-medium">{s.name}</span>
                  <span className="ml-auto shrink-0 rounded border px-1 text-[10px] text-muted-foreground">
                    {TRANSPORT_LABEL[s.transport]}
                  </span>
                </span>
                <span className="truncate pl-4 font-mono text-[11px] text-muted-foreground">
                  {target}
                </span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`${s.name} 옵션`}
                      className="absolute top-2 right-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 max-md:opacity-100"
                    />
                  }
                >
                  <Ellipsis aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36">
                  <DropdownMenuItem onClick={() => onEdit(s)}>
                    <Pencil aria-hidden />
                    편집
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => onRemove(s)}>
                    <Trash2 aria-hidden />
                    삭제
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
