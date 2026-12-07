import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Network } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";
import { Notice, PageHeader } from "@/components/page-header";
import { NetworkMap } from "./network-map";
import type { MapLink, MapPerson } from "./types";

export const metadata = { title: "네트워크 지도 · 명함 네트워크" };

export default function NetworkPage() {
  return (
    <>
      <PageHeader title="네트워크 지도" />
      <Suspense fallback={<p className="px-5 py-8 text-gray-500">지도를 불러오는 중…</p>}>
        <MapData />
      </Suspense>
    </>
  );
}

type PersonRow = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  is_me: boolean;
  org_type_id: string | null;
  role_id: string | null;
};
type RelRow = {
  person_a_id: string;
  person_b_id: string;
  source: string;
  status: string;
  relationship_types: { name: string } | null;
};

async function MapData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: peopleData, error }, { data: relData }, { data: expData }, taxonomy] = await Promise.all([
    supabase.from("people").select("id, name, company, title, is_me, org_type_id, role_id").order("name"),
    supabase
      .from("relationships")
      .select("person_a_id, person_b_id, source, status, relationship_types(name)")
      .or("status.eq.confirmed,and(status.eq.suggested,source.eq.ai)"),
    supabase.from("person_expertise").select("person_id, expertise_id"),
    loadTaxonomy(supabase),
  ]);

  if (error) {
    return (
      <p className="m-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        지도를 불러오지 못했어요: {error.message}
      </p>
    );
  }

  const rows = (peopleData ?? []) as PersonRow[];
  const meId = rows.find((r) => r.is_me)?.id ?? null;
  const others = rows.filter((r) => !r.is_me);

  if (others.length === 0) {
    return (
      <Notice icon={<Network size={56} strokeWidth={1.5} />} title="아직 지도에 그릴 사람이 없어요">
        <p>명함을 추가하면 여기에 나타나요.</p>
        <Link
          href="/cards/new"
          className="mt-5 inline-flex h-12 items-center rounded-xl bg-blue-600 px-6 text-base font-semibold text-white active:bg-blue-700"
        >
          명함 추가하기
        </Link>
      </Notice>
    );
  }

  const expertiseName = new Map(taxonomy.expertise.map((e) => [e.id, e.name]));
  const roleName = new Map(taxonomy.roles.map((r) => [r.id, r.name]));
  const expertiseOf = new Map<string, string[]>();
  for (const e of (expData ?? []) as { person_id: string; expertise_id: string }[]) {
    const name = expertiseName.get(e.expertise_id);
    if (!name) continue;
    expertiseOf.set(e.person_id, [...(expertiseOf.get(e.person_id) ?? []), name]);
  }

  const people: MapPerson[] = others.map((p) => {
    const org = describeOrgType(taxonomy, p.org_type_id);
    return {
      id: p.id,
      name: p.name,
      company: p.company,
      title: p.title,
      color: org?.color ?? null,
      orgLabel: org ? (org.sub ? `${org.group} › ${org.sub}` : org.group) : null,
      role: p.role_id ? (roleName.get(p.role_id) ?? null) : null,
      expertise: expertiseOf.get(p.id) ?? [],
    };
  });

  // 같은 두 사람 사이 관계가 여러 개면 선 하나로 합치고 유형 이름을 모은다.
  // 확정된 관계가 하나라도 있으면 실선, AI 추천만 있으면 점선.
  const known = new Set(people.map((p) => p.id));
  const toNode = (id: string) => (id === meId ? "me" : id);
  const byPair = new Map<string, MapLink>();
  for (const r of (relData ?? []) as unknown as RelRow[]) {
    const a = toNode(r.person_a_id);
    const b = toNode(r.person_b_id);
    if ((a !== "me" && !known.has(a)) || (b !== "me" && !known.has(b))) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const link = byPair.get(key) ?? { source: a, target: b, kind: "ai" as MapLink["kind"], types: [] };
    if (r.status === "confirmed") link.kind = "relation";
    const typeName = r.relationship_types?.name;
    if (typeName && !link.types.includes(typeName)) link.types.push(typeName);
    byPair.set(key, link);
  }

  return <NetworkMap people={people} relations={[...byPair.values()]} />;
}
