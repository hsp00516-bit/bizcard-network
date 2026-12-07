import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJson } from "@/lib/gemini";
import { buildNetworkDigest } from "@/lib/network-digest";

const CONTEXT = `나는 한국에서 디지털헬스케어–약국 연계 사업을 하는 사람이다.
주로 대학, 공공기관, 정부부처, 연구기관, 의약품 유통업체, 동물약 도매·도도매업체, 동물영양제 제조사, 약국(약사), 약국 관련 기업(전문 언론 포함) 사람들을 만난다.`;

// AI가 제안하지 않는 관계 유형 (행사 기록이나 과거 사실이라 AI가 정할 일이 아님)
const SKIP_TYPES = new Set(["함께 만남", "같은 조직 출신", "소개해 준 사람"]);

/**
 * 서로 연결하면 도움이 될 두 사람을 AI가 찾아 relationships 에 "AI 추천(suggested)"으로 넣는다.
 * 이미 어떤 관계든(확정·추천·무시) 있는 두 사람은 다시 제안하지 않는다.
 * 새로 넣은 제안 개수를 돌려준다.
 */
export async function suggestConnections(supabase: SupabaseClient): Promise<number> {
  const [digest, { data: rels }, { data: types }] = await Promise.all([
    buildNetworkDigest(supabase),
    supabase.from("relationships").select("person_a_id, person_b_id"),
    supabase.from("relationship_types").select("id, name, is_directed, is_active"),
  ]);
  if (digest.codes.length < 2) throw new Error("아직 사람이 2명보다 적어요.");

  const typeByName = new Map(
    ((types ?? []) as { id: string; name: string; is_directed: boolean; is_active: boolean }[])
      .filter((t) => t.is_active && !t.is_directed && !SKIP_TYPES.has(t.name))
      .map((t) => [t.name, t.id]),
  );
  if (typeByName.size === 0) throw new Error("AI가 고를 수 있는 관계 유형이 없어요.");

  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const taken = new Set<string>();
  const takenCodes: string[] = [];
  for (const r of (rels ?? []) as { person_a_id: string; person_b_id: string }[]) {
    taken.add(pairKey(r.person_a_id, r.person_b_id));
    const a = digest.idToCode.get(r.person_a_id);
    const b = digest.idToCode.get(r.person_b_id);
    if (a && b) takenCodes.push(`${a}-${b}`);
  }

  const prompt = `${CONTEXT}
아래는 내가 명함을 받은 사람들 목록이다. 개인정보 보호를 위해 이름 대신 P번호로 적었다.

[내 네트워크]
${digest.text}

[이미 연결됐거나 제외할 짝]
${takenCodes.length ? [...new Set(takenCodes)].join(", ") : "없음"}

[할 일]
내가 두 사람을 서로 소개해 주면 양쪽 모두에게 실제로 사업상 도움이 될 짝을 찾아라.
- 위 목록 안의 사람만, 서로 다른 두 사람으로. 제외할 짝은 고르지 않는다.
- 근거가 분명한 짝만 최대 5개. 정보가 거의 없는 사람은 고르지 않는다. 마땅한 짝이 없으면 빈 배열.
- 같은 회사 사람끼리는 이미 아는 사이일 가능성이 높으니 고르지 않는다.
- type: 두 사람이 맺으면 좋을 관계 1개
- reason: 왜 둘을 이어 주면 좋은지, 서로 무엇을 주고받을 수 있는지 한국어 1~2문장. 사람을 가리킬 때는 P번호를 쓴다.`;

  const schema = {
    type: "OBJECT",
    properties: {
      pairs: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            a: { type: "STRING", enum: digest.codes },
            b: { type: "STRING", enum: digest.codes },
            type: { type: "STRING", enum: [...typeByName.keys()] },
            reason: { type: "STRING" },
          },
          required: ["a", "b", "type", "reason"],
        },
      },
    },
    required: ["pairs"],
  };

  const { data, model, usage } = await generateJson([{ text: prompt }], schema, { timeoutMs: 30_000, thinking: "low" }); // 측정: 약 30원→8원, 13초→4초
  console.info("[연결 추천]", model, usage);

  // 글 속 P번호 → 이름 (우리 DB에서만)
  const { data: names } = await supabase.from("people").select("id, name").eq("is_me", false);
  const nameOf = new Map((names ?? []).map((n) => [n.id as string, n.name as string]));
  const named = (s: unknown) =>
    String(s ?? "")
      .replace(/(?<![A-Za-z0-9])P\d+(?!\d)/g, (m) => nameOf.get(digest.codeToId.get(m) ?? "") ?? m)
      .slice(0, 500);

  const rows: Record<string, unknown>[] = [];
  for (const p of Array.isArray(data.pairs) ? data.pairs : []) {
    const o = (p ?? {}) as Record<string, unknown>;
    const a = digest.codeToId.get(String(o.a));
    const b = digest.codeToId.get(String(o.b));
    const typeId = typeByName.get(String(o.type));
    if (!a || !b || a === b || !typeId) continue;
    const key = pairKey(a, b);
    if (taken.has(key)) continue;
    taken.add(key);
    const [first, second] = a < b ? [a, b] : [b, a];
    rows.push({
      person_a_id: first,
      person_b_id: second,
      relationship_type_id: typeId,
      source: "ai",
      status: "suggested",
      ai_reason: named(o.reason),
    });
  }
  if (rows.length === 0) return 0;

  const { error } = await supabase.from("relationships").insert(rows.slice(0, 5));
  if (error) throw error;
  return Math.min(rows.length, 5);
}
