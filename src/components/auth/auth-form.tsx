"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MailCheck, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Mode = "login" | "signup";
type Notice = { kind: "error" | "info"; text: string; canResend?: boolean };

async function post(path: string, body: object): Promise<{ ok: boolean; code?: string; message?: string }> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    return { ok: res.ok, ...data };
  } catch {
    return { ok: false, message: "앱 서버에 연결할 수 없습니다." };
  }
}

/** 로그인·회원가입(이메일 인증 필수). 요청은 같은 출처 /api/auth/*로만 보낸다. */
export function AuthForm({ initialError }: { initialError: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(
    initialError ? { kind: "error", text: initialError } : null,
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const r = await post(`/api/auth/${mode}`, { email, password });
    if (r.ok && mode === "login") {
      router.replace("/");
      router.refresh();
      return;
    }
    setBusy(false);
    if (r.ok) {
      setNotice({ kind: "info", text: r.message ?? "인증 메일을 보냈습니다.", canResend: true });
      setPassword("");
      return;
    }
    setNotice({
      kind: "error",
      text: r.message ?? "요청을 처리하지 못했습니다.",
      canResend: r.code === "EMAIL_NOT_CONFIRMED",
    });
  };

  const resend = async () => {
    setBusy(true);
    const r = await post("/api/auth/resend", { email });
    setBusy(false);
    setNotice({ kind: r.ok ? "info" : "error", text: r.message ?? "요청을 처리하지 못했습니다.", canResend: !r.ok });
  };

  const fields = (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">이메일</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">비밀번호</Label>
        <Input
          id="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === "signup" && <p className="text-xs text-muted-foreground">8자 이상</p>}
      </div>
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" aria-hidden />}
        {mode === "login" ? "로그인" : "가입하고 인증 메일 받기"}
      </Button>
    </form>
  );

  return (
    <div className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border bg-background p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-muted-foreground" aria-hidden />
        <h1 className="text-lg font-semibold">AI 채팅</h1>
      </div>

      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v as Mode);
          setNotice(null);
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="login">로그인</TabsTrigger>
          <TabsTrigger value="signup">회원가입</TabsTrigger>
        </TabsList>
        <TabsContent value="login" className="pt-4">
          {fields}
        </TabsContent>
        <TabsContent value="signup" className="pt-4">
          {fields}
        </TabsContent>
      </Tabs>

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={
            notice.kind === "error"
              ? "flex flex-col gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              : "flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm"
          }
        >
          <p className="flex items-start gap-2">
            {notice.kind === "info" && <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden />}
            {notice.text}
          </p>
          {notice.canResend && email && (
            <Button variant="outline" size="sm" onClick={resend} disabled={busy} className="self-start">
              인증 메일 다시 보내기
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
