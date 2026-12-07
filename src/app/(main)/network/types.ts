// 서버(page.tsx)와 브라우저(지도)가 함께 쓰는 자료 모양

export type MapPerson = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  color: string | null; // 조직 유형 대분류 색깔 (없으면 회색)
  orgLabel: string | null; // "대분류 › 세부"
  role: string | null;
  expertise: string[];
  orgGroupId: string | null; // 필터용
  roleId: string | null;
  expertiseIds: string[];
};

export type FilterOption = { id: string; name: string; color?: string };
export type MapFilters = { orgGroups: FilterOption[]; expertise: FilterOption[]; roles: FilterOption[] };

export type MapLink = {
  source: string; // 사람 id, 또는 "me"
  target: string;
  kind: "me" | "relation" | "ai"; // me=나와 만난 사람(옅은 선), relation=확정 관계(실선), ai=AI 추천(점선)
  types: string[]; // 관계 유형 이름들
};
