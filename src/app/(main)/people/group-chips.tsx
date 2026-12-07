"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Group } from "@/lib/groups";

// 명함첩 위 그룹 고르기: 전체 / 그룹1 / 그룹2 … (주소의 ?group= 을 바꾼다)
export function GroupChips({ groups }: { groups: Group[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("group");

  function choose(id: string | null) {
    const params = new URLSearchParams(searchParams);
    if (id) params.set("group", id);
    else params.delete("group");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="그룹">
      <Chip on={!current} onClick={() => choose(null)} label="전체 그룹" />
      {groups.map((g) => (
        <Chip key={g.id} on={current === g.id} onClick={() => choose(g.id)} label={g.name} color={g.color} />
      ))}
    </div>
  );
}

function Chip({ on, onClick, label, color }: { on: boolean; onClick: () => void; label: string; color?: string | null }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs ${
        on ? "font-semibold text-white" : "bg-white text-gray-600 shadow-card"
      }`}
      style={on ? { backgroundColor: color ?? "#111827" } : undefined}
    >
      {!on && color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      {label}
    </button>
  );
}
