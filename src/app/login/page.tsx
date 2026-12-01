import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "로그인 · AI 채팅" };

const ERRORS: Record<string, string> = {
  confirm: "인증 링크가 만료되었거나 올바르지 않습니다. 로그인 화면에서 인증 메일을 다시 받아 주세요.",
  config: "서버에 Supabase 설정이 없습니다.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/30 p-4">
      <AuthForm initialError={error ? (ERRORS[error] ?? null) : null} />
    </main>
  );
}
