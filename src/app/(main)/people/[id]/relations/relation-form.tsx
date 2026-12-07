"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Save, Search, Trash2, X } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteRelation, saveRelation, type RelationState } from "./actions";

export type PersonOption = { id: string; name: string; company: string | null; title: string | null };
export type TypeOption = { id: string; name: string; is_directed: boolean; is_active: boolean };
export type RelationValues = {
  id: string;
  other: PersonOption;
  type_id: string | null;
  forward: boolean; // 방향 있는 관계에서 "이 사람 → 상대"인지
  notes: string;
};

const describe = (p: PersonOption) => [p.company, p.title].filter(Boolean).join(" · ");

export function RelationForm({
  person,
  people,
  types,
  relation,
}: {
  person: PersonOption;
  people: PersonOption[]; // 고를 수 있는 사람 (나와 이 사람 제외)
  types: TypeOption[];
  relation: RelationValues | null; // null이면 새로 추가
}) {
  const [state, formAction, pending] = useActionState<RelationState, FormData>(
    saveRelation.bind(null, person.id, relation?.id ?? null),
    undefined,
  );
  const [other, setOther] = useState<PersonOption | null>(relation?.other ?? null);
  const [query, setQuery] = useState("");
  const [typeId, setTypeId] = useState<string | null>(relation?.type_id ?? null);
  const [forward, setForward] = useState(relation?.forward ?? true);

  const type = types.find((t) => t.id === typeId) ?? null;
  const visibleTypes = types.filter((t) => t.is_active || t.id === typeId);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return people
      .filter((p) => p.name.toLowerCase().includes(q) || (p.company ?? "").toLowerCase().includes(q))
      .slice(0, 20);
  }, [people, query]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8 px-5 py-5">
      <form action={formAction} className="flex flex-col gap-6">
        <input type="hidden" name="other_id" value={other?.id ?? ""} />
        <input type="hidden" name="type_id" value={typeId ?? ""} />
        <input type="hidden" name="direction" value={forward ? "forward" : "backward"} />

        {/* ① 누구와 */}
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">
            <b>{person.name}</b>님과 연결할 사람
          </h2>
          {other ? (
            <div className="flex items-center gap-3 rounded-xl border border-brand-500 bg-brand-50 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{other.name}</p>
                <p className="truncate text-sm text-gray-500">{describe(other) || "소속 정보 없음"}</p>
              </div>
              {!relation && (
                <button
                  type="button"
                  onClick={() => setOther(null)}
                  aria-label="다른 사람 고르기"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 active:bg-white"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="이름이나 회사로 찾기"
                  autoComplete="off"
                  className="h-11 w-full rounded-lg border border-gray-300 pl-10 pr-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                />
              </div>
              {query.trim() && (
                <ul className="divide-y divide-gray-100 rounded-xl bg-white shadow-card">
                  {results.length === 0 ? (
                    <li className="px-4 py-3 text-sm text-gray-400">맞는 사람이 없어요</li>
                  ) : (
                    results.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setOther(p);
                            setQuery("");
                          }}
                          className="flex w-full flex-col items-start px-4 py-2.5 text-left active:bg-gray-50"
                        >
                          <span className="font-medium">{p.name}</span>
                          <span className="text-sm text-gray-500">{describe(p) || "소속 정보 없음"}</span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </>
          )}
        </section>

        {/* ② 어떤 관계 */}
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">관계 유형</h2>
          <div className="flex flex-wrap gap-2">
            {visibleTypes.map((t) => {
              const on = t.id === typeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeId(t.id)}
                  aria-pressed={on}
                  className={`h-9 rounded-full border px-3 text-sm ${
                    on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 text-gray-700 active:bg-gray-50"
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* ③ 방향 (소개해 준 사람 같은 관계만) */}
        {type?.is_directed && other && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">방향</h2>
            <p className="text-xs text-gray-500">화살표 앞쪽이 &lsquo;{type.name}&rsquo;이에요.</p>
            {[true, false].map((f) => {
              const [from, to] = f ? [person, other] : [other, person];
              const on = forward === f;
              return (
                <button
                  key={String(f)}
                  type="button"
                  onClick={() => setForward(f)}
                  aria-pressed={on}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-left ${
                    on ? "border-brand-500 bg-brand-50" : "border-gray-200"
                  }`}
                >
                  <b>{from.name}</b> <ArrowRight size={16} className="text-gray-400" /> <b>{to.name}</b>
                </button>
              );
            })}
          </section>
        )}

        {/* ④ 메모 */}
        <label className="flex flex-col gap-1">
          <span className="font-semibold">메모</span>
          <textarea
            name="notes"
            defaultValue={relation?.notes ?? ""}
            rows={3}
            maxLength={500}
            placeholder="예: 2025년부터 동물약 공급 거래 중"
            className="rounded-lg border border-gray-300 px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </label>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {state.error}
          </p>
        )}

        <div className="flex gap-3">
          <Link
            href={`/people/${person.id}?tab=relations`}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
          >
            취소
          </Link>
          <button
            type="submit"
            disabled={pending || !other || !typeId}
            className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:opacity-50"
          >
            {pending ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      </form>

      {relation && (
        <section className="border-t border-gray-100 pt-6">
          <ConfirmButton
            title="이 관계를 지울까요?"
            message={`${person.name}님과 ${relation.other.name}님의 연결이 양쪽에서 모두 지워져요.`}
            action={() => deleteRelation(person.id, relation.id)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 text-base font-medium text-red-600 active:bg-red-50"
          >
            <Trash2 size={18} /> 이 관계 삭제
          </ConfirmButton>
        </section>
      )}
    </div>
  );
}
