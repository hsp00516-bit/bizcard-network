import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";

/**
 * AI에게 보여 줄 "내 네트워크 요약".
 * 개인정보 보호: 이름·전화·이메일은 보내지 않고, 사람마다 P1, P2… 번호를 붙인다.
 * AI가 번호로 답하면 codeToId 로 다시 사람을 찾는다.
 */
export type NetworkDigest = {
  text: string; // 사람마다 한 줄
  codes: string[];
  codeToId: Map<string, string>;
  idToCode: Map<string, string>;
};

const cut = (s: string | null | undefined, n: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

export async function buildNetworkDigest(supabase: SupabaseClient): Promise<NetworkDigest> {
  const [{ data: people }, { data: exp }, { data: meetings }, { data: rels }, tax] = await Promise.all([
    supabase
      .from("people")
      .select("id, company, department, title, memo, org_type_id, role_id")
      .eq("is_me", false)
      .order("created_at"),
    supabase.from("person_expertise").select("person_id, expertise_id"),
    supabase
      .from("meetings")
      .select("person_id, met_on, notes, events(name)")
      .order("met_on", { ascending: false }),
    supabase
      .from("relationships")
      .select("person_a_id, person_b_id, relationship_types(name, is_directed)")
      .eq("status", "confirmed"),
    loadTaxonomy(supabase),
  ]);

  type P = {
    id: string;
    company: string | null;
    department: string | null;
    title: string | null;
    memo: string | null;
    org_type_id: string | null;
    role_id: string | null;
  };
  const list = (people ?? []) as P[];

  const codeToId = new Map<string, string>();
  const idToCode = new Map<string, string>();
  list.forEach((p, i) => {
    codeToId.set(`P${i + 1}`, p.id);
    idToCode.set(p.id, `P${i + 1}`);
  });

  const expName = new Map(tax.expertise.map((e) => [e.id, e.name]));
  const roleName = new Map(tax.roles.map((r) => [r.id, r.name]));
  const expOf = new Map<string, string[]>();
  for (const e of (exp ?? []) as { person_id: string; expertise_id: string }[]) {
    const n = expName.get(e.expertise_id);
    if (n) expOf.set(e.person_id, [...(expOf.get(e.person_id) ?? []), n]);
  }

  const meetOf = new Map<string, string[]>();
  for (const m of (meetings ?? []) as unknown as {
    person_id: string;
    met_on: string;
    notes: string | null;
    events: { name: string } | null;
  }[]) {
    const arr = meetOf.get(m.person_id) ?? [];
    if (arr.length >= 3) continue; // 최근 3번만
    const bits = [m.events?.name, cut(m.notes, 80)].filter(Boolean).join(": ");
    arr.push(`${m.met_on}${bits ? ` ${bits}` : ""}`);
    meetOf.set(m.person_id, arr);
  }

  const relOf = new Map<string, string[]>();
  for (const r of (rels ?? []) as unknown as {
    person_a_id: string;
    person_b_id: string;
    relationship_types: { name: string; is_directed: boolean } | null;
  }[]) {
    const a = idToCode.get(r.person_a_id);
    const b = idToCode.get(r.person_b_id);
    if (!a || !b) continue;
    const t = r.relationship_types?.name ?? "관계";
    // 방향 있는 관계(소개해 준 사람 등)는 a가 화살표 앞
    const directed = r.relationship_types?.is_directed;
    relOf.set(r.person_a_id, [...(relOf.get(r.person_a_id) ?? []), `${b}(${directed ? `이 사람이 '${t}'` : t})`]);
    relOf.set(r.person_b_id, [...(relOf.get(r.person_b_id) ?? []), `${a}(${directed ? `${a}가 '${t}'` : t})`]);
  }

  const lines = list.map((p) => {
    const org = describeOrgType(tax, p.org_type_id);
    const fields = [
      ["소속", [p.company, p.department].filter(Boolean).join(" ")],
      ["직함", p.title],
      ["조직유형", org ? (org.sub ? `${org.group}>${org.sub}` : org.group) : ""],
      ["역할", p.role_id ? roleName.get(p.role_id) : ""],
      ["전문", (expOf.get(p.id) ?? []).join(",")],
      ["메모", cut(p.memo, 150)],
      ["만남", (meetOf.get(p.id) ?? []).join(" / ")],
      ["관계", (relOf.get(p.id) ?? []).join(", ")],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`);
    return `${idToCode.get(p.id)} | ${fields.join(" | ") || "정보 없음"}`;
  });

  return { text: lines.join("\n"), codes: [...codeToId.keys()], codeToId, idToCode };
}
