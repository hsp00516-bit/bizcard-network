import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJson, type GeminiUsage } from "@/lib/gemini";
import { buildNetworkDigest } from "@/lib/network-digest";

// ai_queries.answer 에 보관하는 모양 (kind = 'question')
export type QuestionAnswer = {
  summary: string;
  picks: { person_id: string; reason: string }[];
  model: string;
  usage: GeminiUsage;
  people_count: number;
};

const CONTEXT = `나는 한국에서 디지털헬스케어–약국 연계 사업을 하는 사람이다.
주로 대학, 공공기관, 정부부처, 연구기관, 의약품 유통업체, 동물약 도매·도도매업체, 동물영양제 제조사, 약국(약사), 약국 관련 기업(전문 언론 포함) 사람들을 만난다.`;

/**
 * "누구부터 만나야 해?" 같은 질문에 내 네트워크 안에서 사람을 골라 순서대로 추천한다.
 * 결과는 ai_queries 에 저장하고 그 id를 돌려준다.
 */
export async function askWhoToMeet(supabase: SupabaseClient, question: string): Promise<string> {
  const digest = await buildNetworkDigest(supabase);
  if (digest.codes.length === 0) throw new Error("아직 등록된 사람이 없어요. 명함을 먼저 추가해 주세요.");

  const prompt = `${CONTEXT}
아래는 내가 명함을 받은 사람들 목록이다. 개인정보 보호를 위해 이름 대신 P번호로 적었다.

[내 네트워크]
${digest.text}

[내 질문]
${question}

[답하는 법]
- 위 목록 안의 사람만 고른다. 목록에 없는 사람을 지어내지 않는다.
- 질문에 실제로 도움이 될 사람을 만나야 할 순서대로 3~7명 고른다. 맞는 사람이 적으면 적게, 없으면 빈 배열.
- 근거가 약하면(정보가 거의 없는 사람) 고르지 않는다.
- reason: 왜 이 사람인지, 무엇을 물어보거나 부탁하면 좋을지 한국어 1~2문장. 사람을 가리킬 때는 P번호를 쓴다.
- summary: 전체 조언 2~3문장 (어떤 순서로 접근하면 좋을지, 내 네트워크에서 부족한 분야가 있으면 그것도). P번호를 써도 된다.`;

  const schema = {
    type: "OBJECT",
    properties: {
      summary: { type: "STRING" },
      picks: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            code: { type: "STRING", enum: digest.codes },
            reason: { type: "STRING" },
          },
          required: ["code", "reason"],
        },
      },
    },
    required: ["summary", "picks"],
  };

  const { data, model, usage } = await generateJson([{ text: prompt }], schema, { timeoutMs: 30_000, thinking: "low" }); // 측정: 약 30원→8원, 13초→4초

  // 글 속 P번호는 저장할 때 이름으로 바꾼다 (번호는 사람이 늘면 바뀌므로). 이름은 우리 DB에서만 쓴다.
  const { data: names } = await supabase.from("people").select("id, name").eq("is_me", false);
  const nameOf = new Map((names ?? []).map((n) => [n.id as string, n.name as string]));
  const codeToName = new Map([...digest.codeToId].map(([code, id]) => [code, nameOf.get(id) ?? code]));
  const named = (s: unknown, max: number) =>
    String(s ?? "")
      .replace(/(?<![A-Za-z0-9])P\d+(?!\d)/g, (m) => codeToName.get(m) ?? m)
      .slice(0, max);

  const seen = new Set<string>();
  const picks: QuestionAnswer["picks"] = [];
  for (const p of Array.isArray(data.picks) ? data.picks : []) {
    const o = (p ?? {}) as Record<string, unknown>;
    const id = digest.codeToId.get(String(o.code));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    picks.push({ person_id: id, reason: named(o.reason, 500) });
  }

  const answer: QuestionAnswer = {
    summary: named(data.summary, 1000),
    picks: picks.slice(0, 10),
    model,
    usage,
    people_count: digest.codes.length,
  };

  const { data: row, error } = await supabase
    .from("ai_queries")
    .insert({ kind: "question", question, answer })
    .select("id")
    .single();
  if (error) throw error;
  return row.id as string;
}
