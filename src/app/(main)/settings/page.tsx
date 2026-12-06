import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { logout } from "@/app/login/actions";

export const metadata = { title: "설정 · 명함 네트워크" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="설정" />
      <div className="flex flex-col gap-6 px-5 py-5">
        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-500">내 계정</h2>
          <div className="rounded-2xl border border-gray-200 px-4 py-3">
            <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
              <AccountEmail />
            </Suspense>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-500">분류 관리</h2>
          <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-3 text-sm text-gray-400">
            조직 유형·전문 분야·역할·관계 유형을 고치는 화면은 나중에 만들어요.
          </p>
        </section>

        <form action={logout}>
          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
          >
            <LogOut size={18} />
            로그아웃
          </button>
        </form>
      </div>
    </>
  );
}

async function AccountEmail() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return <p className="font-medium">{user.email}</p>;
}
