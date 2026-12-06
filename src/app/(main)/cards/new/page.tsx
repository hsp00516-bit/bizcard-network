import { Camera } from "lucide-react";
import { Notice, PageHeader } from "@/components/page-header";

export const metadata = { title: "명함 추가 · 명함 네트워크" };

export default function NewCardPage() {
  return (
    <>
      <PageHeader title="명함 추가" />
      <Notice icon={<Camera size={56} strokeWidth={1.5} />} title="준비 중이에요">
        다음 단계에서 명함 촬영·사진 업로드를 만들어요.
      </Notice>
    </>
  );
}
