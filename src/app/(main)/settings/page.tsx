import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { TAXONOMY_KINDS } from "./taxonomy/kinds";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { logout } from "@/app/login/actions";
import { GoogleSection } from "./google-section";
import { BackupSection } from "./backup-section";
import { PushSection } from "./push-section";
import { BlockSkeleton } from "@/components/skeleton";
import { MyCardSection } from "./my-card-section";

export const metadata = { title: "내 명함 · 명함 네트워크" };

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const googleStatus = searchParams.then((s) => (typeof s.google === "string" ? s.google : undefined));
  return (
    <>
      <PageHeader title="내 명함" />
      <div className="flex flex-col gap-6 px-4 py-4">
        <Suspense fallback={<div className="card p-4"><BlockSkeleton lines={4} /></div>}>
          <MyCardSection />
        </Suspense>

        <h2 className="-mb-3 px-1 text-base font-bold">설정</h2>
        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">내 계정</h2>
          <div className="card px-4 py-3">
            <Suspense fallback={<BlockSkeleton />}>
              <AccountEmail />
            </Suspense>
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">알림</h2>
          <PushSection />
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">구글 주소록 동기화</h2>
          <Suspense fallback={<BlockSkeleton />}>
            <GoogleSection status={googleStatus} />
          </Suspense>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">명함첩 정리</h2>
          <div className="card divide-y divide-gray-100">
            <Link href="/settings/groups" className="flex items-center justify-between gap-3 px-4 py-3 active:bg-gray-50">
              <span className="min-w-0">
                <span className="block font-medium">그룹 관리</span>
                <span className="block truncate text-xs text-gray-500">프로젝트·모임별 묶음 만들기·이름 바꾸기·색깔·삭제</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-gray-300" />
            </Link>
            <Link href="/settings/duplicates" className="flex items-center justify-between gap-3 px-4 py-3 active:bg-gray-50">
              <span className="min-w-0">
                <span className="block font-medium">중복 정리</span>
                <span className="block truncate text-xs text-gray-500">두 번 저장된 사람 찾아서 하나로 합치기</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-gray-300" />
            </Link>
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">데이터 백업</h2>
          <BackupSection />
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">분류 관리</h2>
          <ul className="divide-y divide-gray-100 card">
            {(Object.keys(TAXONOMY_KINDS) as (keyof typeof TAXONOMY_KINDS)[]).map((k) => (
              <li key={k}>
                <Link
                  href={`/settings/taxonomy/${k}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 active:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{TAXONOMY_KINDS[k].title}</span>
                    <span className="block truncate text-xs text-gray-500">{TAXONOMY_KINDS[k].hint}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-gray-300" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <form action={logout} className="card overflow-hidden">
          <button
            type="submit"
            className="flex h-12 w-full items-center gap-2 px-4 text-base font-medium text-red-600 active:bg-red-50"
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
