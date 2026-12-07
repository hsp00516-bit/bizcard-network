import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJson, type GeminiUsage } from "@/lib/gemini";
import { buildNetworkDigest } from "@/lib/network-digest";

// ai_queries.answer 에 보관하는 모양 (kind = 'path')
export type PathAnswer = {
  summary: string;
  routes: {
    steps: { person_id: string; why: string; linked: boolean }[]; // linked: 앞 사람과 기록된 관계가 있음
    ask: string; // 마지막 사람에게 어떻게 부탁할지
  }[];
  model: string;
  usage: GeminiUsage;
  people_count: number;
};

const CONTEXT = `나는 한국에서 디지털헬스케어–약국 연계 사업을 하는 사람이다.
주로 대학, 공공기관, 정부부처, 연구기관, 의약품 유통업체, 동물약 도매·도도매업체, 동물영양제 제조사, 약국(약사), 약국 관련 기업(전문 언론 포함) 사람들을 만난다.`;

/**
 * 아직 모르는 사람·기관(target)에 닿기 위한 소개 경로를 찾는다.
 * 나 → A (→ B …) → 목표. A, B는 내 네트워크 사람. 결과는 ai_queries(kind=path)에 저장하고 id를 돌려준다.
 */
export async function findIntroPath(supabase: SupabaseClient, target: string): Promise<string> {
  const [digest, { data: rels }] = await Promise.all([
    buildNetworkDigest(supabase),
    supabase.from("relationships").select("person_a_id, person_b_id").eq("status", "confirmed"),
  ]);
  if (digest.codes.length === 0) throw new Error("아직 등록된 사람이 없어요. 명함을 먼저 추가해 주세요.");

  const prompt = `${CONTEXT}
아래는 내가 명함을 받은 사람들 목록이다(모두 내가 직접 만난 사람). 개인정보 보호를 위해 이름 대신 P번호로 적었다.
"관계"는 그 사람들끼리 서로 아는 사이라는 기록이다.

[내 네트워크]
${digest.text}

[닿고 싶은 목표 (아직 모르는 사람·기관)]
${target}

[할 일]
목표에 닿으려면 내 네트워크에서 누구를 거쳐 소개받는 게 좋은지 경로를 1~3개 찾아라.
- 경로 = 내가 먼저 연락할 사람부터 목표 바로 앞 사람까지 순서대로 1~3명 (steps). 짧을수록 좋다.
- 2명 이상 거칠 때는 앞 사람과 뒷사람이 "관계" 기록으로 이어져 있는 경우를 우선한다.
- 목표와 같은 조직·같은 분야·업무로 자주 만나는 조직(감독기관·협회·거래처 등)의 사람을 고른다.
- 위 목록 안의 사람만 쓴다. 지어내지 않는다. 근거가 약하면 경로 수를 줄이고, 없으면 빈 배열.
- why: 그 사람이 왜 이 경로에 맞는지 한국어 1문장.
- ask: 마지막 사람에게 무엇을 어떻게 부탁하면 좋을지 한국어 1~2문장.
- summary: 전체 조언 2~3문장 (가장 추천하는 경로, 네트워크에 부족한 연결이 있으면 그것도).
사람을 가리킬 때는 P번호를 쓴다.`;

  const schema = {
    type: "OBJECT",
    properties: {
      summary: { type: "STRING" },
      routes: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            steps: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: { code: { type: "STRING", enum: digest.codes }, why: { type: "STRING" } },
                required: ["code", "why"],
              },
            },
            ask: { type: "STRING" },
          },
          required: ["steps", "ask"],
        },
      },
    },
    required: ["summary", "routes"],
  };

  const { data, model, usage } = await generateJson([{ text: prompt }], schema, { timeoutMs: 30_000, thinking: "low" }); // 측정: 약 30원→8원, 13초→4초

  // 글 속 P번호 → 이름 (우리 DB에서만)
  const { data: names } = await supabase.from("people").select("id, name").eq("is_me", false);
  const nameOf = new Map((names ?? []).map((n) => [n.id as string, n.name as string]));
  const named = (s: unknown, max: number) =>
    String(s ?? "")
      .replace(/(?<![A-Za-z0-9])P\d+(?!\d)/g, (m) => nameOf.get(digest.codeToId.get(m) ?? "") ?? m)
      .slice(0, max);

  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const linkedPairs = new Set(
    ((rels ?? []) as { person_a_id: string; person_b_id: string }[]).map((r) => pairKey(r.person_a_id, r.person_b_id)),
  );

  const routes: PathAnswer["routes"] = [];
  for (const r of Array.isArray(data.routes) ? data.routes : []) {
    const o = (r ?? {}) as Record<string, unknown>;
    const steps: PathAnswer["routes"][number]["steps"] = [];
    for (const s of Array.isArray(o.steps) ? o.steps : []) {
      const so = (s ?? {}) as Record<string, unknown>;
      const id = digest.codeToId.get(String(so.code));
      if (!id || steps.some((x) => x.person_id === id)) continue;
      const prev = steps.at(-1);
      steps.push({
        person_id: id,
        why: named(so.why, 300),
        linked: prev ? linkedPairs.has(pairKey(prev.person_id, id)) : true, // 첫 사람은 내가 아는 사람
      });
    }
    if (steps.length) routes.push({ steps: steps.slice(0, 4), ask: named(o.ask, 400) });
  }

  const answer: PathAnswer = {
    summary: named(data.summary, 1000),
    routes: routes.slice(0, 3),
    model,
    usage,
    people_count: digest.codes.length,
  };

  const { data: row, error } = await supabase
    .from("ai_queries")
    .insert({ kind: "path", question: target, answer })
    .select("id")
    .single();
  if (error) throw error;
  return row.id as string;
}
