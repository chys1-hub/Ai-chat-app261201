import { ChatApp } from "@/components/chat/chat-app";
import { getModelName } from "@/server/llm/gemini";

export default function Home() {
  // 모델 이름만 넘긴다. API 키는 서버 밖으로 나가지 않는다.
  return <ChatApp modelName={getModelName()} />;
}
