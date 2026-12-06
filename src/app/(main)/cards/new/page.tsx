import { PageHeader } from "@/components/page-header";
import { CardCapture } from "./card-capture";

export const metadata = { title: "명함 추가 · 명함 네트워크" };

export default function NewCardPage() {
  return (
    <>
      <PageHeader title="명함 추가" />
      <CardCapture />
    </>
  );
}
