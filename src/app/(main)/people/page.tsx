import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Contact } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Notice, PageHeader } from "@/components/page-header";

export const metadata = { title: "사람 · 명함 네트워크" };

export default function PeoplePage() {
  return (
    <>
      <PageHeader title="사람" />
      <Suspense fallback={<p className="px-5 py-8 text-gray-500">불러오는 중…</p>}>
        <PeopleList />
      </Suspense>
    </>
  );
}

type PersonRow = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
};

async function PeopleList() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("people")
    .select("id, name, company, title")
    .eq("is_me", false)
    .order("name");

  if (error) {
    return (
      <p className="m-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        목록을 불러오지 못했어요: {error.message}
      </p>
    );
  }

  const people = (data ?? []) as PersonRow[];

  if (people.length === 0) {
    return (
      <Notice icon={<Contact size={56} strokeWidth={1.5} />} title="아직 등록된 명함이 없어요">
        <p>아래 ＋추가에서 명함을 찍어 보세요.</p>
        <Link
          href="/cards/new"
          className="mt-5 inline-flex h-12 items-center rounded-xl bg-blue-600 px-6 text-base font-semibold text-white active:bg-blue-700"
        >
          명함 추가하기
        </Link>
      </Notice>
    );
  }

  return (
    <>
      <p className="px-5 pt-3 text-sm text-gray-500">총 {people.length}명</p>
      <ul className="divide-y divide-gray-100">
        {people.map((p) => (
          <li key={p.id}>
            <Link
              href={`/people/${p.id}`}
              className="flex items-center gap-3 px-5 py-3 active:bg-gray-50"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                {p.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-sm text-gray-500">
                  {[p.company, p.title].filter(Boolean).join(" · ") || "소속 정보 없음"}
                </p>
              </div>
              <ChevronRight size={18} className="text-gray-300" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
