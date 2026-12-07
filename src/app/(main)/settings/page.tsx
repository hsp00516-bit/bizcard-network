import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, IdCard, LogOut, QrCode } from "lucide-react";
import { TAXONOMY_KINDS } from "./taxonomy/kinds";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { logout } from "@/app/login/actions";
import { GoogleSection } from "./google-section";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata = { title: "내 명함 · 명함 네트워크" };

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const googleStatus = searchParams.then((s) => (typeof s.google === "string" ? s.google : undefined));
  return (
    <>
      <PageHeader title="내 명함" />
      <div className="flex flex-col gap-6 px-4 py-4">
        {/* 내 명함 등록·QR은 다음 단계(2단계)에서 */}
        <section className="card flex items-center gap-4 p-4">
          <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-gray-300 text-gray-300">
            <IdCard size={30} strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <p className="font-semibold">내 명함</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-500">
              <QrCode size={14} className="shrink-0" /> 내 명함 등록과 QR 전달은 곧 추가돼요
            </p>
          </div>
        </section>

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
          <h2 className="mb-2 px-1 text-sm font-semibold text-gray-500">구글 주소록 동기화</h2>
          <Suspense fallback={<BlockSkeleton />}>
            <GoogleSection status={googleStatus} />
          </Suspense>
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
