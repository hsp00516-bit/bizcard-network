import { PageHeader } from "@/components/page-header";
import { CardCapture } from "@/app/(main)/cards/new/card-capture";

export const metadata = { title: "내 명함 등록 · 명함 네트워크" };

export default function NewMyCardPage() {
  return (
    <>
      <PageHeader title="내 명함 등록" back={{ href: "/settings", label: "내 명함" }} />
      <CardCapture forMe />
    </>
  );
}
