"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Users } from "lucide-react";
import { connectTogether, dismissTogether } from "./relations/actions";

export type SameEventGroup = {
  eventId: string;
  label: string; // "행사명 (날짜)"
  people: { id: string; name: string; company: string | null }[];
};

// 같은 행사에서 만난 사람들을 "함께 만남"으로 이을지 제안
export function SameEventSuggestions({ personId, groups }: { personId: string; groups: SameEventGroup[] }) {
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(key: string, fn: () => Promise<{ error?: string }>) {
    setBusy(key);
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
    });
  }

  return (
    <div className="mb-3 flex flex-col gap-3">
      {groups.map((g) => (
        <div key={g.eventId} className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-gray-600">
              <Users size={15} className="shrink-0" />
              <span className="truncate">
                <b className="text-gray-800">{g.label}</b>에서 함께 만난 사람
              </span>
            </p>
            {g.people.length > 1 && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(`all-${g.eventId}`, () => connectTogether(personId, g.people.map((p) => p.id), g.label))
                }
                className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-2.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {pending && busy === `all-${g.eventId}` && <Loader2 size={13} className="animate-spin" />}
                모두 연결 ({g.people.length})
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-1.5">
            {g.people.map((p) => {
              const key = `${g.eventId}-${p.id}`;
              return (
                <li key={p.id} className="flex items-center gap-2">
                  <Link href={`/people/${p.id}`} className="min-w-0 flex-1 truncate text-sm text-gray-500">
                    <span className="font-medium text-gray-700">{p.name}</span>
                    {p.company && ` · ${p.company}`}
                  </Link>
                  {pending && busy?.endsWith(key) && <Loader2 size={14} className="animate-spin text-gray-400" />}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(`no-${key}`, () => dismissTogether(personId, p.id, g.label))}
                    className="h-8 shrink-0 rounded-lg px-2 text-xs text-gray-500 active:bg-gray-200 disabled:opacity-60"
                  >
                    무시
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(`ok-${key}`, () => connectTogether(personId, [p.id], g.label))}
                    className="h-8 shrink-0 rounded-lg border border-brand-300 bg-white px-2.5 text-xs font-medium text-brand-700 active:bg-brand-50 disabled:opacity-60"
                  >
                    연결
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
