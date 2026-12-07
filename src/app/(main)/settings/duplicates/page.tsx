import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, CopyCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { findDuplicatePairs, type DupPerson } from "@/lib/duplicates";
import { Notice, PageHeader } from "@/components/page-header";
import { ListSkeleton } from "@/components/skeleton";

export const metadata = { title: "중복 정리 · 명함 네트워크" };

export default function DuplicatesPage() {
  return (
    <>
      <PageHeader title="중복 정리" back={{ href: "/settings", label: "내 명함" }} />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Pairs />
      </Suspense>
    </>
  );
}

async function Pairs() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("people")
    .select("id, name, company, mobile, email, created_at")
    .eq("is_me", false);
  const pairs = findDuplicatePairs((data ?? []) as DupPerson[]);

  if (pairs.length === 0) {
    return (
      <Notice icon={<CopyCheck size={52} strokeWidth={1.5} />} title="중복으로 보이는 사람이 없어요">
        휴대폰·이메일·이름+회사가 같은 사람을 찾아요. 다른 사람과 직접 합치려면 사람 상세 맨 아래 &lsquo;다른 사람과 합치기&rsquo;를 쓰세요.
      </Notice>
    );
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <p className="px-1 text-sm text-gray-500">같은 사람이 두 번 저장된 것 같아요. 눌러서 비교하고 합치세요.</p>
      <ul className="card divide-y divide-gray-100">
        {pairs.map((p) => (
          <li key={`${p.a.id}-${p.b.id}`}>
            <Link
              href={`/settings/duplicates/merge?keep=${p.a.id}&drop=${p.b.id}`}
              className="flex items-center gap-3 px-4 py-3 active:bg-gray-50"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <span className="font-semibold">{p.a.name}</span>
                  <span className="text-gray-400"> ↔ </span>
                  <span className="font-semibold">{p.b.name}</span>
                </p>
                <p className="truncate text-sm text-gray-500">
                  {[p.a.company, p.b.company].filter(Boolean).join(" / ") || "회사 정보 없음"}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-1">
                  {p.reasons.map((r) => (
                    <span key={r} className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700">
                      {r}
                    </span>
                  ))}
                </p>
              </div>
              <ChevronRight size={18} className="shrink-0 text-gray-300" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
