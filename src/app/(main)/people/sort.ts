// 명함첩 정렬 종류 (서버 화면과 정렬 버튼이 함께 쓴다 — "use client" 파일에 두면 서버에서 못 씀)
export const SORTS = [
  { key: "recent", label: "최근 등록순" },
  { key: "name", label: "이름순" },
  { key: "company", label: "회사순" },
] as const;
export type SortKey = (typeof SORTS)[number]["key"];

export function parseSort(v: unknown): SortKey {
  return SORTS.some((s) => s.key === v) ? (v as SortKey) : "recent";
}
