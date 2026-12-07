import Link from "next/link";
import { FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <FileQuestion size={56} strokeWidth={1.5} className="text-gray-300" />
      <h1 className="text-lg font-bold">페이지를 찾을 수 없어요</h1>
      <p className="text-sm text-gray-500">주소가 잘못되었거나, 지워진 사람일 수 있어요.</p>
      <Link
        href="/people"
        className="mt-4 inline-flex h-12 items-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white active:bg-brand-700"
      >
        사람 목록으로 가기
      </Link>
    </main>
  );
}
