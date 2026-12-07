import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJson } from "@/lib/gemini";
import { loadTaxonomy } from "@/lib/taxonomy";

type Supabase = SupabaseClient;

// people.ai_suggestion 에 보관하는 모양
export type AiSuggestion = {
  org_type_id: string | null;
  expertise_ids: string[];
  role_id: string | null;
  reason: string;
  model: string;
  created_at: string;
};

const UNKNOWN = "모름"; // 자신 없을 때 고르는 값
const SEP = " > ";

/**
 * Gemini가 회사·직함·메모·만남 기록을 보고 분류 목록 "안에서만" 골라 제안한다.
 * 제안은 people.ai_suggestion 에 저장만 하고, 확정은 내가 화면에서 한다.
 * 제안할 게 없거나 지금 분류와 똑같으면 저장하지 않는다.
 */
export async function suggestClassification(supabase: Supabase, personId: string): Promise<AiSuggestion | null> {
  const [{ data: person }, { data: meetings }, { data: chosen }, tax] = await Promise.all([
    supabase
      .from("people")
      .select("company, department, title, email, website, memo, org_type_id, role_id")
      .eq("id", personId)
      .eq("is_me", false)
      .maybeSingle<Record<string, string | null>>(),
    supabase
      .from("meetings")
      .select("met_on, location, notes, events(name)")
      .eq("person_id", personId)
      .order("met_on", { ascending: false })
      .limit(10),
    supabase.from("person_expertise").select("expertise_id").eq("person_id", personId),
    loadTaxonomy(supabase),
  ]);
  if (!person) return null;

  // 고를 수 있는 목록 (숨긴 항목 제외). 이름 → id
  const orgByLabel = new Map<string, string>();
  for (const g of tax.orgGroups.filter((g) => g.is_active)) {
    orgByLabel.set(g.name, g.id);
    for (const c of g.children.filter((c) => c.is_active)) orgByLabel.set(`${g.name}${SEP}${c.name}`, c.id);
  }
  const expertiseByName = new Map(tax.expertise.filter((e) => e.is_active).map((e) => [e.name, e.id]));
  const roleByName = new Map(tax.roles.filter((r) => r.is_active).map((r) => [r.name, r.id]));

  // 판단 재료 (이름·전화번호는 보내지 않는다. 이메일은 도메인만)
  const emailDomain = person.email?.split("@")[1] ?? "";
  const facts = [
    ["회사/기관", person.company],
    ["부서", person.department],
    ["직함", person.title],
    ["이메일 도메인", emailDomain],
    ["웹사이트", person.website],
    ["메모", person.memo],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${v}`);
  for (const m of (meetings ?? []) as unknown as {
    met_on: string;
    location: string | null;
    notes: string | null;
    events: { name: string } | null;
  }[]) {
    const bits = [m.events?.name, m.location, m.notes].filter(Boolean).join(" / ");
    if (bits) facts.push(`- 만남(${m.met_on}): ${bits}`);
  }
  if (facts.length === 0) return null;

  const prompt = `너는 한국 디지털헬스케어·약국·동물약 업계 사람들의 명함을 분류하는 도우미다.
아래 정보만 보고, 주어진 목록 안에서만 골라라. 목록에 없는 값은 절대 만들지 않는다.
확실하지 않으면 조직 유형·역할은 "${UNKNOWN}", 전문 분야는 빈 배열로 둔다. 추측으로 채우지 않는다.

[사람 정보]
${facts.join("\n")}

[고르는 법]
- org_type: 이 사람이 속한 조직의 유형 1개. 세부 분류까지 확실하면 "대분류${SEP}세부", 대분류만 확실하면 대분류만.
- expertise: 이 사람의 전문 분야 (0~3개, 근거가 있는 것만)
- role: 이 사람의 역할 1개 (대표·이사·원장 등은 의사결정자, 팀장·과장 등은 실무 책임자, 교수·연구원은 연구자·교수 등)
- reason: 왜 그렇게 골랐는지 한국어 한 문장 (40자 이내)`;

  const schema = {
    type: "OBJECT",
    properties: {
      org_type: { type: "STRING", enum: [...orgByLabel.keys(), UNKNOWN] },
      expertise: { type: "ARRAY", items: { type: "STRING", enum: [...expertiseByName.keys()] } },
      role: { type: "STRING", enum: [...roleByName.keys(), UNKNOWN] },
      reason: { type: "STRING" },
    },
    required: ["org_type", "expertise", "role", "reason"],
  };

  const { data, model } = await generateJson([{ text: prompt }], schema, { thinking: "low" }); // 측정: 7원→1.5원

  const suggestion: AiSuggestion = {
    org_type_id: orgByLabel.get(String(data.org_type)) ?? null,
    expertise_ids: [
      ...new Set(
        (Array.isArray(data.expertise) ? data.expertise : [])
          .map((n) => expertiseByName.get(String(n)))
          .filter((id): id is string => Boolean(id)),
      ),
    ],
    role_id: roleByName.get(String(data.role)) ?? null,
    reason: String(data.reason ?? "").slice(0, 200),
    model,
    created_at: new Date().toISOString(),
  };

  // 지금 분류에 새로 더할 게 없으면 저장하지 않는다
  const had = new Set((chosen ?? []).map((r) => r.expertise_id as string));
  const adds =
    (suggestion.org_type_id && suggestion.org_type_id !== person.org_type_id) ||
    (suggestion.role_id && suggestion.role_id !== person.role_id) ||
    suggestion.expertise_ids.some((id) => !had.has(id));
  if (!adds) return null;

  const { error } = await supabase.from("people").update({ ai_suggestion: suggestion }).eq("id", personId);
  if (error) throw error;
  return suggestion;
}
