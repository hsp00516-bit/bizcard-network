// 설정에서 고칠 수 있는 분류표 4가지
export const TAXONOMY_KINDS = {
  org: { table: "org_types", title: "조직 유형", hint: "사람당 1개. 대분류 색깔이 네트워크 지도 색깔이 돼요." },
  expertise: { table: "expertise_fields", title: "전문 분야", hint: "사람당 여러 개 고를 수 있어요." },
  roles: { table: "roles", title: "역할", hint: "사람당 1개." },
  relationships: { table: "relationship_types", title: "관계 유형", hint: "3단계에서 사람과 사람을 이을 때 써요." },
} as const;

export type TaxonomyKind = keyof typeof TAXONOMY_KINDS;

export const isTaxonomyKind = (v: string): v is TaxonomyKind => v in TAXONOMY_KINDS;

// 대분류 색깔 고르기 목록
export const ORG_COLORS = [
  "#2563EB", "#7C3AED", "#16A34A", "#EA580C", "#DC2626", "#0891B2", "#CA8A04",
  "#DB2777", "#92400E", "#6B7280", "#0D9488", "#4F46E5", "#65A30D", "#9333EA",
];
