import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type TaxItem = { id: string; name: string; is_active: boolean };
export type OrgGroup = TaxItem & { color: string | null; children: TaxItem[] };
export type Taxonomy = { orgGroups: OrgGroup[]; expertise: TaxItem[]; roles: TaxItem[] };

// 분류표 3개를 한꺼번에 읽는다 (숨긴 항목도 포함: 이미 고른 사람의 표시용)
export async function loadTaxonomy(supabase: Supabase): Promise<Taxonomy> {
  const [{ data: orgs }, { data: expertise }, { data: roles }] = await Promise.all([
    supabase.from("org_types").select("id, parent_id, name, color, is_active").order("sort_order").order("name"),
    supabase.from("expertise_fields").select("id, name, is_active").order("sort_order").order("name"),
    supabase.from("roles").select("id, name, is_active").order("sort_order").order("name"),
  ]);

  type OrgRow = TaxItem & { parent_id: string | null; color: string | null };
  const rows = (orgs ?? []) as OrgRow[];
  const orgGroups: OrgGroup[] = rows
    .filter((r) => !r.parent_id)
    .map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      is_active: g.is_active,
      children: rows
        .filter((r) => r.parent_id === g.id)
        .map(({ id, name, is_active }) => ({ id, name, is_active })),
    }));

  return {
    orgGroups,
    expertise: (expertise ?? []) as TaxItem[],
    roles: (roles ?? []) as TaxItem[],
  };
}

// 조직 유형 id → "대분류 › 세부" 이름과 대분류 색깔
export function describeOrgType(tax: Taxonomy, orgTypeId: string | null) {
  if (!orgTypeId) return null;
  for (const g of tax.orgGroups) {
    if (g.id === orgTypeId) return { group: g.name, sub: null as string | null, color: g.color ?? "#6B7280" };
    const sub = g.children.find((c) => c.id === orgTypeId);
    if (sub) return { group: g.name, sub: sub.name, color: g.color ?? "#6B7280" };
  }
  return null;
}
