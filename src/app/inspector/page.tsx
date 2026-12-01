import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { InspectorApp } from "@/components/inspector/inspector-app";
import { getCurrentUser } from "@/server/db/supabase";

export const metadata: Metadata = {
  title: "MCP Inspector",
  description: "MCP 서버의 Tools, Resources, Prompts를 확인하고 테스트합니다.",
};

export default async function InspectorPage() {
  if (!(await getCurrentUser())) redirect("/login");
  return <InspectorApp />;
}
