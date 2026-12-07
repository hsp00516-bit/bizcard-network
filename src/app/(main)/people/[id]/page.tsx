import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CalendarDays, ContactRound, Link2, Mail, MapPin, MessageSquare, Pencil, Phone, Plus, Tags, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";
import type { AiSuggestion } from "@/lib/classify";
import { RequestSuggestionButton, SuggestionPanel } from "./ai-suggestion";
import { SameEventSuggestions, type SameEventGroup } from "./same-event-suggestions";
import { PageHeader } from "@/components/page-header";
import { CardPhotos } from "@/components/card-photos";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteOldCard } from "./actions";

export const metadata = { title: "사람 상세 · 명함 네트워크" };

const BUCKET = "card-images";
const SIGNED_URL_SECONDS = 60 * 60; // 비공개 사진 임시 주소 유효시간: 1시간

export default function PersonPage({ params }: PageProps<"/people/[id]">) {
  return (
    <>
      <PageHeader title="사람" back={{ href: "/people", label: "사람 목록" }} />
      <Suspense fallback={<p className="px-5 py-8 text-gray-500">불러오는 중…</p>}>
        <PersonDetail params={params} />
      </Suspense>
    </>
  );
}

type Person = {
  id: string;
  name: string;
  company: string | null;
  department: string | null;
  title: string | null;
  mobile: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  memo: string | null;
  org_type_id: string | null;
  role_id: string | null;
  ai_suggestion: AiSuggestion | null;
  created_at: string;
};

type RelPerson = { id: string; name: string; company: string | null };
type Relation = {
  id: string;
  person_a_id: string;
  person_b_id: string;
  notes: string | null;
  relationship_types: { name: string; is_directed: boolean } | null;
  a: RelPerson;
  b: RelPerson;
};

type Meeting = {
  id: string;
  met_on: string;
  location: string | null;
  notes: string | null;
  event_id: string | null;
  events: { name: string; held_on: string | null } | null;
};

type Card = {
  id: string;
  company: string | null;
  department: string | null;
  title: string | null;
  received_on: string;
  is_current: boolean;
  front_image_path: string | null;
  back_image_path: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PersonDetail({ params }: { params: PageProps<"/people/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: person }, { data: cardsData }, { data: meetingsData }, { data: expertiseData }, taxonomy, { data: relData, error: relError }] =
    await Promise.all([
    supabase
      .from("people")
      .select("id, name, company, department, title, mobile, phone, fax, email, address, website, memo, org_type_id, role_id, ai_suggestion, created_at")
      .eq("id", id)
      .eq("is_me", false)
      .maybeSingle<Person>(),
    supabase
      .from("business_cards")
      .select("id, company, department, title, received_on, is_current, front_image_path, back_image_path")
      .eq("person_id", id)
      .order("is_current", { ascending: false })
      .order("received_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("meetings")
      .select("id, met_on, location, notes, event_id, events(name, held_on)")
      .eq("person_id", id)
      .order("met_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("person_expertise").select("expertise_id").eq("person_id", id),
    loadTaxonomy(supabase),
    supabase
      .from("relationships")
      .select(
        "id, person_a_id, person_b_id, notes, relationship_types(name, is_directed), a:people!person_a_id(id, name, company), b:people!person_b_id(id, name, company)",
      )
      .eq("status", "confirmed")
      .or(`person_a_id.eq.${id},person_b_id.eq.${id}`)
      .order("created_at", { ascending: false }),
  ]);
  if (!person) notFound();

  const cards = (cardsData ?? []) as Card[];
  const meetings = (meetingsData ?? []) as unknown as Meeting[];

  // 분류 표시용 이름
  const orgType = describeOrgType(taxonomy, person.org_type_id);
  const chosenExpertise = new Set((expertiseData ?? []).map((r) => r.expertise_id as string));
  const expertiseNames = taxonomy.expertise.filter((e) => chosenExpertise.has(e.id)).map((e) => e.name);
  const roleName = taxonomy.roles.find((r) => r.id === person.role_id)?.name ?? null;
  const classified = Boolean(orgType || expertiseNames.length || roleName);
  const suggestion = person.ai_suggestion;
  if (relError) console.error("[관계 불러오기 실패]", relError);
  const sameEventGroups = await findSameEventGroups(supabase, person.id, meetings);
  const relations = ((relData ?? []) as unknown as Relation[]).map((r) => {
    const isA = r.person_a_id === person.id;
    return { ...r, isA, other: isA ? r.b : r.a };
  });

  // 비공개 사진 → 1시간짜리 임시 주소
  const paths = cards.flatMap((c) => [c.front_image_path, c.back_image_path]).filter((p): p is string => Boolean(p));
  const urlByPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  }
  const photosOf = (c: Card) =>
    [
      { label: "앞면", side: "front" as const, path: c.front_image_path },
      { label: "뒷면", side: "back" as const, path: c.back_image_path },
    ]
      .filter((p) => p.path && urlByPath.has(p.path))
      .map((p) => ({ label: p.label, side: p.side, url: urlByPath.get(p.path!)! }));

  const currentCard = cards.find((c) => c.is_current) ?? null;
  const history = cards.filter((c) => c !== currentCard);

  const affiliation = [person.company, person.department, person.title].filter(Boolean).join(" · ");
  const website = person.website
    ? /^https?:\/\//i.test(person.website)
      ? person.website
      : `https://${person.website}`
    : null;

  const infoRows: { label: string; value: string | null; href?: string }[] = [
    { label: "휴대폰", value: person.mobile, href: person.mobile ? `tel:${person.mobile}` : undefined },
    { label: "전화", value: person.phone, href: person.phone ? `tel:${person.phone}` : undefined },
    { label: "팩스", value: person.fax },
    { label: "이메일", value: person.email, href: person.email ? `mailto:${person.email}` : undefined },
    { label: "주소", value: person.address },
    { label: "웹사이트", value: person.website, href: website ?? undefined },
  ];

  const callNumber = person.mobile ?? person.phone;

  return (
    <div className="flex flex-col gap-6 px-5 py-5">
      {/* 이름·소속·바로 연락 */}
      <section>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">{person.name}</h2>
            <p className="mt-1 text-gray-600">{affiliation || "소속 정보 없음"}</p>
          </div>
          <Link
            href={`/people/${person.id}/edit`}
            className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 active:bg-gray-50"
          >
            <Pencil size={15} /> 수정
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          <ContactButton href={callNumber ? `tel:${callNumber}` : null} icon={<Phone size={20} />} label="전화" />
          <ContactButton
            href={person.mobile ? `sms:${person.mobile}` : null}
            icon={<MessageSquare size={20} />}
            label="문자"
          />
          <ContactButton href={person.email ? `mailto:${person.email}` : null} icon={<Mail size={20} />} label="메일" />
          <ContactButton href={`/api/vcard?id=${person.id}`} icon={<ContactRound size={20} />} label="연락처" download />
        </div>
      </section>

      {/* 분류 */}
      <section>
        <div className="mb-2 flex items-start justify-between gap-2">
          <h3 className="pt-2 text-sm font-semibold text-gray-500">분류</h3>
          <div className="flex items-start gap-2">
            {!suggestion && <RequestSuggestionButton personId={person.id} />}
            <Link
              href={`/people/${person.id}/classify`}
              className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 active:bg-gray-50"
            >
              <Tags size={15} /> {classified ? "분류 수정" : "분류하기"}
            </Link>
          </div>
        </div>
        {suggestion && (
          <div className="mb-3">
            <SuggestionPanel
              personId={person.id}
              org={describeOrgType(taxonomy, suggestion.org_type_id)}
              expertise={taxonomy.expertise
                .filter((e) => suggestion.expertise_ids?.includes(e.id))
                .map((e) => e.name)}
              role={taxonomy.roles.find((r) => r.id === suggestion.role_id)?.name ?? null}
              reason={suggestion.reason}
            />
          </div>
        )}
        {classified ? (
          <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            <div className="flex gap-3 px-4 py-2.5">
              <dt className="w-16 shrink-0 text-sm text-gray-500">조직 유형</dt>
              <dd className="min-w-0">
                {orgType ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: orgType.color }} />
                    <span className="font-medium">{orgType.group}</span>
                    {orgType.sub && <span className="text-gray-500">› {orgType.sub}</span>}
                  </span>
                ) : (
                  <span className="text-gray-300">-</span>
                )}
              </dd>
            </div>
            <div className="flex gap-3 px-4 py-2.5">
              <dt className="w-16 shrink-0 text-sm text-gray-500">전문 분야</dt>
              <dd className="flex min-w-0 flex-wrap gap-1.5">
                {expertiseNames.length ? (
                  expertiseNames.map((n) => (
                    <span key={n} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-sm text-blue-700">
                      {n}
                    </span>
                  ))
                ) : (
                  <span className="text-gray-300">-</span>
                )}
              </dd>
            </div>
            <div className="flex gap-3 px-4 py-2.5">
              <dt className="w-16 shrink-0 text-sm text-gray-500">역할</dt>
              <dd>{roleName ?? <span className="text-gray-300">-</span>}</dd>
            </div>
          </dl>
        ) : (
          <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-400">
            아직 분류하지 않았어요. 조직 유형·전문 분야·역할을 정해 두면 네트워크 지도와 추천에 쓰여요.
          </p>
        )}
      </section>

      {/* 현재 명함 사진 */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-500">현재 명함</h3>
        {currentCard ? (
          <CardPhotos photos={photosOf(currentCard)} cardId={currentCard.id} />
        ) : (
          <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-400">등록된 명함이 없어요</p>
        )}
      </section>

      {/* 연락처 정보 */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-500">정보</h3>
        <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
          {infoRows.map((row) => (
            <div key={row.label} className="flex gap-3 px-4 py-2.5">
              <dt className="w-16 shrink-0 text-sm text-gray-500">{row.label}</dt>
              <dd className="min-w-0 break-all">
                {row.value ? (
                  row.href ? (
                    <a
                      href={row.href}
                      className="text-blue-700 underline-offset-2 active:underline"
                      {...(row.label === "웹사이트" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    >
                      {row.value}
                    </a>
                  ) : (
                    row.value
                  )
                ) : (
                  <span className="text-gray-300">-</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 메모 */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-500">메모</h3>
        <p className="whitespace-pre-wrap rounded-2xl border border-gray-200 px-4 py-3">
          {person.memo || <span className="text-gray-300">메모가 없어요</span>}
        </p>
      </section>

      {/* 만남 기록 */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-500">만남 기록 ({meetings.length})</h3>
          <Link
            href={`/people/${person.id}/meetings/new`}
            className="flex h-9 items-center gap-1 rounded-lg bg-blue-50 px-3 text-sm font-medium text-blue-700 active:bg-blue-100"
          >
            <Plus size={16} /> 만남 추가
          </Link>
        </div>
        {meetings.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-400">
            언제, 어디서 만났고 무슨 이야기를 했는지 남겨 두세요
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {meetings.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/people/${person.id}/meetings/${m.id}/edit`}
                  className="flex flex-col gap-1 px-4 py-3 active:bg-gray-50"
                >
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-semibold text-gray-800">{m.met_on}</span>
                    {m.events?.name && (
                      <span className="flex items-center gap-1 text-blue-700">
                        <CalendarDays size={14} /> {m.events.name}
                      </span>
                    )}
                    {m.location && (
                      <span className="flex items-center gap-1 text-gray-500">
                        <MapPin size={14} /> {m.location}
                      </span>
                    )}
                  </p>
                  {m.notes && <p className="whitespace-pre-wrap text-gray-700">{m.notes}</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 관계 */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-500">관계 ({relations.length})</h3>
          <Link
            href={`/people/${person.id}/relations/new`}
            className="flex h-9 items-center gap-1 rounded-lg bg-blue-50 px-3 text-sm font-medium text-blue-700 active:bg-blue-100"
          >
            <Plus size={16} /> 관계 추가
          </Link>
        </div>
        {sameEventGroups.length > 0 && <SameEventSuggestions personId={person.id} groups={sameEventGroups} />}
        {relations.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-400">
            거래처, 협력 파트너, 소개해 준 사람 등 다른 사람과의 관계를 이어 두세요
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {relations.map((r) => (
              <li key={r.id} className="flex items-center gap-2 px-4 py-3">
                <Link href={`/people/${r.other.id}`} className="min-w-0 flex-1 active:opacity-70">
                  <p className="truncate">
                    <span className="font-medium">{r.other.name}</span>
                    {r.other.company && <span className="text-sm text-gray-500"> · {r.other.company}</span>}
                  </p>
                  <p className="flex flex-wrap items-center gap-1 text-sm text-blue-700">
                    <Link2 size={14} />
                    {r.relationship_types?.name ?? "관계"}
                    {r.relationship_types?.is_directed && (
                      <span className="flex items-center gap-1 text-gray-500">
                        ({r.a.name} <ArrowRight size={12} /> {r.b.name})
                      </span>
                    )}
                  </p>
                  {r.notes && <p className="mt-0.5 text-sm text-gray-600">{r.notes}</p>}
                </Link>
                <Link
                  href={`/people/${person.id}/relations/${r.id}/edit`}
                  aria-label={`${r.other.name}님과의 관계 수정`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
                >
                  <Pencil size={16} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 명함 이력 */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-500">명함 이력 ({cards.length}장)</h3>
        {history.length === 0 ? (
          <p className="text-sm text-gray-400">예전 명함은 없어요. 이직·승진으로 새 명함을 받으면 여기에 쌓여요.</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {cards.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-500">
                    {c.received_on}
                    {c.is_current && (
                      <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700">
                        현재
                      </span>
                    )}
                  </p>
                  <p className="truncate">
                    {[c.company, c.department, c.title].filter(Boolean).join(" · ") || "소속 정보 없음"}
                  </p>
                </div>
                <CardPhotos photos={photosOf(c)} size="thumb" />
                {!c.is_current && (
                  <ConfirmButton
                    title="예전 명함을 지울까요?"
                    message={`${c.received_on}에 받은 명함과 사진이 지워지고 되돌릴 수 없어요.`}
                    action={deleteOldCard.bind(null, person.id, c.id)}
                    ariaLabel="예전 명함 삭제"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600"
                  >
                    <Trash2 size={18} />
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-center text-xs text-gray-400">
        등록일 {new Date(person.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}
      </p>
    </div>
  );
}

function ContactButton({
  href,
  icon,
  label,
  download,
}: {
  href: string | null;
  icon: React.ReactNode;
  label: string;
  download?: boolean;
}) {
  const base = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-medium";
  if (!href) {
    return (
      <span className={`${base} bg-gray-50 text-gray-300`} aria-disabled="true">
        {icon}
        {label}
      </span>
    );
  }
  return (
    <a href={href} download={download || undefined} className={`${base} bg-blue-50 text-blue-700 active:bg-blue-100`}>
      {icon}
      {label}
    </a>
  );
}

// 같은 행사에서 만난 사람 중 아직 아무 관계도(무시 포함) 없는 사람들 → "함께 만남" 제안
async function findSameEventGroups(
  supabase: Awaited<ReturnType<typeof createClient>>,
  personId: string,
  meetings: Meeting[],
): Promise<SameEventGroup[]> {
  const eventIds = [...new Set(meetings.map((m) => m.event_id).filter((e): e is string => Boolean(e)))];
  if (eventIds.length === 0) return [];

  const [{ data: co }, { data: rels }] = await Promise.all([
    supabase
      .from("meetings")
      .select("event_id, people(id, name, company, is_me)")
      .in("event_id", eventIds)
      .neq("person_id", personId),
    supabase
      .from("relationships")
      .select("person_a_id, person_b_id")
      .or(`person_a_id.eq.${personId},person_b_id.eq.${personId}`),
  ]);
  const linked = new Set((rels ?? []).map((r) => (r.person_a_id === personId ? r.person_b_id : r.person_a_id)));

  type Co = { event_id: string; people: { id: string; name: string; company: string | null; is_me: boolean } | null };
  const shown = new Set<string>();
  const groups: SameEventGroup[] = [];
  for (const eventId of eventIds) {
    const m = meetings.find((x) => x.event_id === eventId)!;
    const people: SameEventGroup["people"] = [];
    for (const c of (co ?? []) as unknown as Co[]) {
      const p = c.people;
      if (c.event_id !== eventId || !p || p.is_me || linked.has(p.id) || shown.has(p.id)) continue;
      shown.add(p.id); // 여러 행사에서 만난 사람은 한 번만 제안
      people.push({ id: p.id, name: p.name, company: p.company });
    }
    if (people.length) {
      groups.push({ eventId, label: `${m.events?.name ?? "행사"} (${m.events?.held_on ?? m.met_on})`, people });
    }
  }
  return groups;
}
