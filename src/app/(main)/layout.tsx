import { Suspense } from "react";
import { BottomNav, BottomNavFallback } from "@/components/bottom-nav";
import { createClient } from "@/lib/supabase/server";
import { todayKst } from "@/lib/follow-up";

// 로그인 후 화면들의 공통 틀: 가운데 휴대폰 폭 + 하단 탭
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 md:max-w-3xl flex-col pb-[calc(4rem+env(safe-area-inset-bottom))]">
      {children}
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNavWithBadge />
      </Suspense>
    </div>
  );
}

// 명함첩 탭에 "오늘 연락할 사람" 숫자 배지 (실패해도 메뉴는 보이게)
async function BottomNavWithBadge() {
  let due = 0;
  try {
    const supabase = await createClient();
    const { count } = await supabase
      .from("people")
      .select("id", { count: "exact", head: true })
      .eq("is_me", false)
      .lte("follow_up_on", todayKst());
    due = count ?? 0;
  } catch {}
  return <BottomNav dueCount={due} />;
}
