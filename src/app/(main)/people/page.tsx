import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Contact, Download, SearchX } from "lucide-react";
import { buildSearchFilter } from "@/lib/people-search";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";
import { Notice, PageHeader } from "@/components/page-header";
import { SearchBox, SearchBoxFallback } from "./search-box";
import { BulkSuggest } from "./bulk-suggest";
import { ListSkeleton } from "@/components/skeleton";

export const metadata = { title: "명함첩 · 명함 네트워크" };

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <>
      <PageHeader title="명함첩" />
      <div className="px-5 pt-3">
        <Suspense fallback={<SearchBoxFallback />}>
          <SearchBox />
        </Suspense>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <PeopleList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

type PersonRow = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  org_type_id: string | null;
  ai_suggestion: unknown;
};

async function PeopleList({ searchParams }: { searchParams: PageProps<"/people">["searchParams"] }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let request = supabase
    .from("people")
    .select("id, name, company, title, org_type_id, ai_suggestion")
    .eq("is_me", false)
    .order("name");
  if (query) request = request.or(buildSearchFilter(query));

  const [{ data, error }, taxonomy] = await Promise.all([request, loadTaxonomy(supabase)]);

  if (error) {
    return (
      <p className="m-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        목록을 불러오지 못했어요: {error.message}
      </p>
    );
  }

  const people = (data ?? []) as PersonRow[];

  if (people.length === 0 && query) {
    return (
      <Notice icon={<SearchX size={48} strokeWidth={1.5} />} title="검색 결과가 없어요">
        &lsquo;{query}&rsquo;와 맞는 사람을 찾지 못했어요.
      </Notice>
    );
  }

  if (people.length === 0) {
    return (
      <Notice icon={<Contact size={56} strokeWidth={1.5} />} title="아직 등록된 명함이 없어요">
        <p>아래 ＋추가에서 명함을 찍어 보세요.</p>
        <Link
          href="/cards/new"
          className="mt-5 inline-flex h-12 items-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white active:bg-brand-700"
        >
          명함 추가하기
        </Link>
      </Notice>
    );
  }

  return (
    <>
      {!query && (
        <BulkSuggest personIds={people.filter((p) => !p.org_type_id && !p.ai_suggestion).map((p) => p.id)} />
      )}
      <p className="px-5 pt-3 text-sm text-gray-500">
        {query ? `검색 결과 ${people.length}명` : `총 ${people.length}명`}
      </p>
      <ul className="card mx-4 mt-2 divide-y divide-gray-100 overflow-hidden">
        {people.map((p) => {
          // 조직 유형이 정해진 사람은 그 색깔 동그라미 (네트워크 지도와 같은 색)
          const org = describeOrgType(taxonomy, p.org_type_id);
          return (
            <li key={p.id}>
              <Link
                href={`/people/${p.id}`}
                className="flex items-center gap-3 px-4 py-3 active:bg-gray-50"
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-semibold ${
                    org ? "text-white" : "bg-gray-100 text-gray-500"
                  }`}
                  style={org ? { backgroundColor: org.color } : undefined}
                  title={org ? org.group : "분류 안 됨"}
                >
                  {p.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5">
                    <span className="truncate font-medium">{p.name}</span>
                    {Boolean(p.ai_suggestion) && (
                      <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-700">
                        AI 제안
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-gray-500">
                    {[p.company, p.title].filter(Boolean).join(" · ") || "소속 정보 없음"}
                  </p>
                </div>
                <ChevronRight size={18} className="text-gray-300" />
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="px-5 py-6">
        <a
          href={query ? `/api/vcard?q=${encodeURIComponent(query)}` : "/api/vcard"}
          download
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-700 active:bg-gray-50"
        >
          <Download size={16} />
          {query ? `검색 결과 ${people.length}명 vCard로 내보내기` : `전체 ${people.length}명 vCard로 내보내기`}
        </a>
        <p className="mt-2 text-center text-xs text-gray-400">
          연락처 파일(.vcf)로 받아요. 구글 주소록에서 가져오기 할 수 있어요. 메모·사진은 빠져요.
        </p>
      </div>
    </>
  );
}
