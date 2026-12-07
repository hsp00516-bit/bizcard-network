import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Contact, Download, SearchX } from "lucide-react";
import { buildSearchFilter } from "@/lib/people-search";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy, type Taxonomy } from "@/lib/taxonomy";
import { INDEX_ORDER, indexKeyOf } from "@/lib/hangul";
import { thumbPathOf } from "@/lib/thumb";
import { Notice, PageHeader } from "@/components/page-header";
import { SearchBox, SearchBoxFallback } from "./search-box";
import { BulkSuggest } from "./bulk-suggest";
import { SortTabs, SortTabsFallback } from "./sort-tabs";
import { parseSort, type SortKey } from "./sort";
import { IndexBar } from "./index-bar";
import { ThumbFixer } from "./thumb-fixer";
import { GroupChips } from "./group-chips";
import { DueList } from "./due-list";
import { todayKst } from "@/lib/follow-up";
import { loadGroups } from "@/lib/groups";
import { ListSkeleton } from "@/components/skeleton";

export const metadata = { title: "명함첩 · 명함 네트워크" };

const BUCKET = "card-images";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_URL_SECONDS = 60 * 60; // 비공개 사진 임시 주소 유효시간: 1시간

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <>
      <PageHeader title="명함첩" />
      {/* 검색창·정렬은 스크롤해도 제목 아래에 붙어 있음 */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 flex flex-col gap-2.5 bg-canvas/95 px-4 pb-2.5 pt-3 backdrop-blur">
        <Suspense fallback={<SearchBoxFallback />}>
          <SearchBox />
        </Suspense>
        <Suspense fallback={<SortTabsFallback />}>
          <SortTabs />
        </Suspense>
        <Suspense fallback={null}>
          <GroupFilter />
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
  created_at: string;
  is_favorite: boolean;
  follow_up_on: string | null;
  follow_up_note: string | null;
};

type Section = { key: string; anchor?: string; title: string; people: PersonRow[] };

const ko = (a: string, b: string) => a.localeCompare(b, "ko");

// 정렬 방식에 따라 사람들을 묶음(제목 + 사람들)으로 나눈다
function buildSections(people: PersonRow[], sort: SortKey): Section[] {
  const sections: Section[] = [];
  const push = (key: string, title: string, p: PersonRow, anchor?: string) => {
    const last = sections[sections.length - 1];
    if (last?.key === key) last.people.push(p);
    else sections.push({ key, title, anchor, people: [p] });
  };

  if (sort === "name") {
    const order = new Map(INDEX_ORDER.map((k, i) => [k, i]));
    const sorted = [...people].sort(
      (a, b) => order.get(indexKeyOf(a.name))! - order.get(indexKeyOf(b.name))! || ko(a.name, b.name),
    );
    for (const p of sorted) {
      const k = indexKeyOf(p.name);
      push(k, k, p, `idx-${k}`);
    }
  } else if (sort === "company") {
    const sorted = [...people].sort((a, b) => {
      const ca = a.company?.trim() ?? "";
      const cb = b.company?.trim() ?? "";
      if (!ca !== !cb) return ca ? -1 : 1; // 회사 없는 사람은 맨 뒤
      return ko(ca, cb) || ko(a.name, b.name);
    });
    for (const p of sorted) {
      const c = p.company?.trim() ?? "";
      push(c, c || "회사 정보 없음", p);
    }
  } else {
    const sorted = [...people].sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (const p of sorted) {
      const d = new Date(p.created_at);
      // 한국 시간 기준 등록 월
      const [y, m] = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric" })
        .formatToParts(d)
        .filter((x) => x.type === "year" || x.type === "month")
        .map((x) => x.value);
      push(`${y}-${m}`, `${y}년 ${m}월 등록`, p);
    }
  }
  return sections;
}

async function PeopleList({ searchParams }: { searchParams: PageProps<"/people">["searchParams"] }) {
  const { q, sort: sortParam, group: groupParam } = await searchParams;
  const groupId = typeof groupParam === "string" && UUID.test(groupParam) ? groupParam : null;
  const query = typeof q === "string" ? q.trim() : "";
  const sort = parseSort(sortParam);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let request = supabase
    .from("people")
    .select("id, name, company, title, org_type_id, ai_suggestion, created_at, is_favorite, follow_up_on, follow_up_note")
    .eq("is_me", false);
  if (query) request = request.or(buildSearchFilter(query));
  // 그룹을 골랐으면 그 그룹 사람만
  let groupName: string | null = null;
  if (groupId) {
    const [{ data: links }, { data: g }] = await Promise.all([
      supabase.from("person_groups").select("person_id").eq("group_id", groupId),
      supabase.from("groups").select("name").eq("id", groupId).maybeSingle(),
    ]);
    groupName = (g?.name as string | undefined) ?? null;
    request = request.in("id", (links ?? []).map((l) => l.person_id as string));
  }

  const [{ data, error }, { data: cardData }, taxonomy] = await Promise.all([
    request,
    supabase.from("business_cards").select("id, person_id, front_image_path").eq("is_current", true),
    loadTaxonomy(supabase),
  ]);

  if (error) {
    return (
      <p className="m-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        목록을 불러오지 못했어요: {error.message}
      </p>
    );
  }

  const people = (data ?? []) as PersonRow[];

  if (people.length === 0 && groupId) {
    return (
      <Notice icon={<SearchX size={48} strokeWidth={1.5} />} title="이 그룹에 맞는 사람이 없어요">
        사람 상세의 &lsquo;그룹 넣기&rsquo;로 그룹에 넣을 수 있어요.
      </Notice>
    );
  }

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
        <p>아래 가운데 촬영 버튼으로 명함을 찍어 보세요.</p>
        <Link
          href="/cards/new"
          className="mt-5 inline-flex h-12 items-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white active:bg-brand-700"
        >
          명함 추가하기
        </Link>
      </Notice>
    );
  }

  // 명함 썸네일: 작은 사진이 있으면 그것을, 아직 없으면 원본을 보여 주고 브라우저가 썸네일을 만들어 둔다
  const shown = new Set(people.map((p) => p.id));
  const cards = ((cardData ?? []) as { id: string; person_id: string; front_image_path: string | null }[]).filter(
    (c) => c.front_image_path && shown.has(c.person_id),
  );
  const imageByPerson = new Map<string, string>();
  const missing: { cardId: string; url: string }[] = [];
  if (cards.length > 0) {
    const { data: thumbs } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(cards.map((c) => thumbPathOf(c.front_image_path!)), SIGNED_URL_SECONDS);
    const thumbUrl = new Map((thumbs ?? []).filter((t) => !t.error && t.signedUrl).map((t) => [t.path, t.signedUrl]));
    const needFull = cards.filter((c) => !thumbUrl.has(thumbPathOf(c.front_image_path!)));
    for (const c of cards) {
      const url = thumbUrl.get(thumbPathOf(c.front_image_path!));
      if (url) imageByPerson.set(c.person_id, url);
    }
    if (needFull.length > 0) {
      const { data: fulls } = await supabase.storage
        .from(BUCKET)
        .createSignedUrls(needFull.map((c) => c.front_image_path!), SIGNED_URL_SECONDS);
      const fullUrl = new Map((fulls ?? []).filter((f) => !f.error && f.signedUrl).map((f) => [f.path, f.signedUrl]));
      for (const c of needFull) {
        const url = fullUrl.get(c.front_image_path!);
        if (!url) continue;
        imageByPerson.set(c.person_id, url);
        missing.push({ cardId: c.id, url });
      }
    }
  }

  const today = todayKst();
  const sections = buildSections(people, sort);
  // 즐겨찾기는 맨 위에 한 번 더 모아서 보여 준다 (아래 원래 자리에도 그대로 있음)
  const favorites = groupId ? [] : people.filter((p) => p.is_favorite).sort((a, b) => ko(a.name, b.name));
  if (favorites.length > 0) sections.unshift({ key: "__favorites", title: "★ 즐겨찾기", people: favorites });
  const indexKeys = sort === "name" ? sections.filter((s) => s.anchor).map((s) => s.key) : [];

  return (
    <>
      <ThumbFixer items={missing} />
      {!query && !groupId && (
        <DueList
          today={today}
          items={people
            .filter((p) => p.follow_up_on && p.follow_up_on <= today)
            .sort((a, b) => a.follow_up_on!.localeCompare(b.follow_up_on!))
            .map((p) => ({ id: p.id, name: p.name, company: p.company, date: p.follow_up_on!, note: p.follow_up_note }))}
        />
      )}
      {!query && !groupId && (
        <BulkSuggest personIds={people.filter((p) => !p.org_type_id && !p.ai_suggestion).map((p) => p.id)} />
      )}
      <p className="px-5 pt-1 text-sm text-gray-500">
        {[groupName, query ? `검색 결과 ${people.length}명` : `${groupName ? "" : "총 "}${people.length}명`].filter(Boolean).join(" · ")}
      </p>

      <div className={indexKeys.length > 1 ? "pr-6" : undefined}>
        {sections.map((s) => (
          <section key={s.key} id={s.anchor} className="scroll-mt-[calc(11.5rem+env(safe-area-inset-top))]">
            <h2 className="flex items-baseline gap-1.5 px-5 pb-1.5 pt-4 text-[13px] font-semibold text-gray-600">
              <span className="truncate">{s.title}</span>
              <span className="shrink-0 font-normal text-gray-400">{s.people.length}</span>
            </h2>
            <ul className="card mx-4 divide-y divide-gray-100 overflow-hidden">
              {s.people.map((p) => (
                <PersonItem key={p.id} person={p} image={imageByPerson.get(p.id)} taxonomy={taxonomy} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <IndexBar keys={indexKeys} />

      <div className="px-5 py-6">
        <a
          href={query ? `/api/vcard?q=${encodeURIComponent(query)}` : "/api/vcard"}
          download
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50"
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

function PersonItem({ person: p, image, taxonomy }: { person: PersonRow; image?: string; taxonomy: Taxonomy }) {
  // 조직 유형 색깔 (네트워크 지도와 같은 색)
  const org = describeOrgType(taxonomy, p.org_type_id);
  return (
    <li>
      <Link href={`/people/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소 임시 주소라 그대로 씀
          <img
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-11 w-[4.4rem] shrink-0 rounded-md border border-gray-200 bg-gray-100 object-cover"
          />
        ) : (
          <div
            className={`flex h-11 w-[4.4rem] shrink-0 items-center justify-center rounded-md text-base font-semibold ${
              org ? "text-white" : "bg-gray-100 text-gray-500"
            }`}
            style={org ? { backgroundColor: org.color } : undefined}
          >
            {p.name.slice(0, 1)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5">
            {org && (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: org.color }}
                title={org.group}
                aria-label={org.group}
              />
            )}
            <span className="truncate font-semibold">{p.name}</span>
            {p.title && <span className="truncate text-sm text-gray-500">{p.title}</span>}
            {Boolean(p.ai_suggestion) && (
              <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-700">
                AI 제안
              </span>
            )}
          </p>
          <p className="truncate text-sm text-gray-500">{p.company || "소속 정보 없음"}</p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-gray-300" />
      </Link>
    </li>
  );
}

// 그룹이 있을 때만 그룹 고르기 줄을 보여 준다
async function GroupFilter() {
  const supabase = await createClient();
  const groups = await loadGroups(supabase);
  if (groups.length === 0) return null;
  return <GroupChips groups={groups} />;
}
