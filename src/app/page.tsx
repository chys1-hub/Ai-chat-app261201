import { redirect } from "next/navigation";

import { ChatApp } from "@/components/chat/chat-app";
import { getCurrentUser } from "@/server/db/supabase";
import { getModelName } from "@/server/llm/gemini";

export default async function Home() {
  // proxy의 리다이렉트와 별개로 서버에서 다시 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // 모델 이름과 이메일만 넘긴다. API 키는 서버 밖으로 나가지 않는다.
  return <ChatApp modelName={getModelName()} email={user.email ?? ""} />;
}
