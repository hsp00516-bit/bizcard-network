import { Suspense } from "react";
import { BottomNav, BottomNavFallback } from "@/components/bottom-nav";

// 로그인 후 화면들의 공통 틀: 가운데 휴대폰 폭 + 하단 탭
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 md:max-w-3xl flex-col bg-white pb-[calc(4rem+env(safe-area-inset-bottom))]">
      {children}
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
