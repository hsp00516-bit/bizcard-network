"use client";

import { useTransition } from "react";
import Link from "next/link";
import { BellRing, Check, Clock } from "lucide-react";
import { addDays, dueLabel } from "@/lib/follow-up";
import { setFollowUp } from "./[id]/actions";

export type DueItem = { id: string; name: string; company: string | null; date: string; note: string | null };

// 명함첩 맨 위 "연락할 사람": 정한 날이 오늘이거나 지난 사람
export function DueList({ items, today }: { items: DueItem[]; today: string }) {
  const [pending, startTransition] = useTransition();
  if (items.length === 0) return null;

  return (
    <section className="mx-4 mt-1">
      <h2 className="flex items-center gap-1.5 px-1 pb-1.5 text-[13px] font-semibold text-amber-700">
        <BellRing size={14} /> 연락할 사람 {items.length}
      </h2>
      <ul className="card divide-y divide-gray-100 ring-1 ring-amber-200">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
            <Link href={`/people/${p.id}`} className="min-w-0 flex-1 active:opacity-70">
              <p className="truncate">
                <span className="font-semibold">{p.name}</span>
                {p.company && <span className="text-sm text-gray-500"> · {p.company}</span>}
              </p>
              <p className="truncate text-xs text-amber-700">
                {dueLabel(p.date, today)}
                {p.note && <span className="text-gray-500"> · {p.note}</span>}
              </p>
            </Link>
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(async () => void (await setFollowUp(p.id, addDays(today, 7))))}
              aria-label={`${p.name} 1주 미루기`}
              className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-gray-500 active:bg-gray-100 disabled:opacity-50"
            >
              <Clock size={14} /> 1주 미루기
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(async () => void (await setFollowUp(p.id, null)))}
              aria-label={`${p.name} 연락 완료`}
              className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-50 px-2.5 text-xs font-semibold text-brand-700 active:bg-brand-100 disabled:opacity-50"
            >
              <Check size={14} /> 완료
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
