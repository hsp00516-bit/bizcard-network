"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export const SORTS = [
  { key: "recent", label: "최근 등록순" },
  { key: "name", label: "이름순" },
  { key: "company", label: "회사순" },
] as const;
export type SortKey = (typeof SORTS)[number]["key"];

export function parseSort(v: unknown): SortKey {
  return SORTS.some((s) => s.key === v) ? (v as SortKey) : "recent";
}

// 정렬 고르기 (주소의 ?sort= 를 바꾼다, 검색어는 그대로)
export function SortTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = parseSort(searchParams.get("sort"));

  function choose(key: SortKey) {
    const params = new URLSearchParams(searchParams);
    if (key === "recent") params.delete("sort");
    else params.set("sort", key);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    window.scrollTo({ top: 0 });
  }

  return <SortChips current={current} onChoose={choose} />;
}

export function SortTabsFallback() {
  return <SortChips current={null} />;
}

function SortChips({ current, onChoose }: { current: SortKey | null; onChoose?: (k: SortKey) => void }) {
  return (
    <div className="flex gap-1.5" role="group" aria-label="정렬">
      {SORTS.map((s) => {
        const active = s.key === current;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onChoose?.(s.key)}
            aria-pressed={active}
            className={`h-8 rounded-full px-3 text-[13px] ${
              active ? "bg-gray-900 font-semibold text-white" : "bg-white text-gray-600 shadow-card active:bg-gray-50"
            }`}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
