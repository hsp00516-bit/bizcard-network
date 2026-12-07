import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { TAXONOMY_KINDS } from "./taxonomy/kinds";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { logout } from "@/app/login/actions";
import { GoogleSection } from "./google-section";

export const metadata = { title: "설정 · 명함 네트워크" };

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const googleStatus = searchParams.then((s) => (typeof s.google === "string" ? s.google : undefined));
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
          <h2 className="mb-2 text-sm font-semibold text-gray-500">구글 주소록 동기화</h2>
          <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
            <GoogleSection status={googleStatus} />
          </Suspense>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-500">분류 관리</h2>
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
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
