import { Sparkles } from "lucide-react";
import { Notice, PageHeader } from "@/components/page-header";

export const metadata = { title: "AI 추천 · 명함 네트워크" };

export default function AiPage() {
  return (
    <>
      <PageHeader title="AI 추천" />
      <Notice icon={<Sparkles size={56} strokeWidth={1.5} />} title="5단계에서 만들어요">
        질문하면 만나야 할 사람과 소개 경로를 추천해 줄 거예요.
      </Notice>
    </>
  );
}
