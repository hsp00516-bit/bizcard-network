import { Network } from "lucide-react";
import { Notice, PageHeader } from "@/components/page-header";

export const metadata = { title: "네트워크 지도 · 명함 네트워크" };

export default function NetworkPage() {
  return (
    <>
      <PageHeader title="네트워크 지도" />
      <Notice icon={<Network size={56} strokeWidth={1.5} />} title="4단계에서 만들어요">
        나를 중심으로 만난 사람들을 연결해 지도로 보여 줄 거예요.
      </Notice>
    </>
  );
}
