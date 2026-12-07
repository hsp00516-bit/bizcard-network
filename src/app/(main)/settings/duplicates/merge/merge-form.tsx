"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, ChevronRight, Loader2, Merge, Search } from "lucide-react";
import { CARD_FIELDS, type CardFieldKey } from "@/lib/card";
import { mergeAction, type MergeState } from "../actions";

export type MergeSide = Record<CardFieldKey, string | null> & {
  id: string;
  memo: string | null;
  created_at: string;
  cards: number;
  meetings: number;
  relations: number;
};

// 두 사람 비교: 다른 항목만 어느 쪽 값을 남길지 고른다
export function MergeForm({ keep, drop }: { keep: MergeSide; drop: MergeSide }) {
  const [state, formAction, pending] = useActionState<MergeState, FormData>(
    mergeAction.bind(null, keep.id, drop.id),
    undefined,
  );
  const differing = CARD_FIELDS.filter((f) => (keep[f.key] ?? "") !== (drop[f.key] ?? "") && keep[f.key] && drop[f.key]);
  const fillOnly = CARD_FIELDS.filter((f) => !keep[f.key] && drop[f.key]);
  const [confirm, setConfirm] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-4 px-4 py-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        <SideCard title="남길 사람" person={keep} tone="brand" />
        <Link
          href={`/settings/duplicates/merge?keep=${drop.id}&drop=${keep.id}`}
          aria-label="남길 사람 바꾸기"
          className="flex w-9 items-center justify-center self-center rounded-full bg-white py-2 text-gray-500 shadow-card active:bg-gray-50"
        >
          <ArrowLeftRight size={16} />
        </Link>
        <SideCard title="합쳐서 지울 사람" person={drop} tone="gray" />
      </div>

      {differing.length > 0 && (
        <section className="card flex flex-col gap-3 p-4">
          <h2 className="font-semibold">서로 다른 항목: 남길 값을 고르세요</h2>
          {differing.map((f) => (
            <fieldset key={f.key} className="flex flex-col gap-1.5">
              <legend className="text-sm font-medium text-gray-500">{f.label}</legend>
              {(["keep", "drop"] as const).map((s) => (
                <label key={s} className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 has-[:checked]:bg-brand-50 has-[:checked]:ring-1 has-[:checked]:ring-brand-300">
                  <input type="radio" name={f.key} value={s} defaultChecked={s === "keep"} className="accent-brand-600" />
                  <span className="min-w-0 break-all text-sm">{(s === "keep" ? keep : drop)[f.key]}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      )}

      {fillOnly.length > 0 && (
        <p className="px-1 text-sm text-gray-500">
          남길 사람에게 비어 있는 {fillOnly.map((f) => f.label).join("·")}은(는) 지울 사람 값으로 채워요.
        </p>
      )}

      {keep.memo && drop.memo && (
        <section className="card flex flex-col gap-1.5 p-4">
          <h2 className="font-semibold">메모</h2>
          {(
            [
              ["both", "두 메모 모두 이어 붙이기"],
              ["keep", "남길 사람 메모만"],
              ["drop", "지울 사람 메모만"],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className="flex items-center gap-2 text-sm">
              <input type="radio" name="memo" value={v} defaultChecked={v === "both"} className="accent-brand-600" />
              {label}
            </label>
          ))}
        </section>
      )}

      <section className="rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
        명함 {drop.cards}장(예전 명함 이력으로), 만남 {drop.meetings}번, 관계 {drop.relations}개, 분류·그룹·즐겨찾기가
        모두 남길 사람에게 옮겨지고, 지울 사람은 삭제돼요. <b>되돌릴 수 없어요.</b>
      </section>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      {confirm ? (
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-base font-semibold text-white active:bg-red-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={18} className="animate-spin" /> : <Merge size={18} />}
          {pending ? "합치는 중…" : "정말 합치기"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700"
        >
          <Merge size={18} /> 합치기
        </button>
      )}
    </form>
  );
}

function SideCard({ title, person, tone }: { title: string; person: MergeSide; tone: "brand" | "gray" }) {
  return (
    <div className={`card min-w-0 p-3 ${tone === "brand" ? "ring-2 ring-brand-300" : "opacity-80"}`}>
      <p className={`text-xs font-semibold ${tone === "brand" ? "text-brand-600" : "text-gray-400"}`}>{title}</p>
      <p className="mt-1 truncate font-bold">{person.name}</p>
      <p className="truncate text-xs text-gray-500">{person.company || "회사 없음"}</p>
      <p className="truncate text-xs text-gray-500">{person.mobile || person.email || "-"}</p>
      <p className="mt-1.5 text-[11px] text-gray-400">
        명함 {person.cards} · 만남 {person.meetings} · 관계 {person.relations}
      </p>
      <p className="text-[11px] text-gray-400">
        등록 {new Date(person.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}
      </p>
    </div>
  );
}

// 사람 상세 "다른 사람과 합치기": 합칠 상대 고르기
export function PersonPicker({
  keep,
  others,
}: {
  keep: { id: string; name: string; company: string | null };
  others: { id: string; name: string; company: string | null; mobile: string | null }[];
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return others.slice(0, 50);
    const digits = t.replace(/\D/g, "");
    return others
      .filter(
        (p) =>
          p.name.toLowerCase().includes(t) ||
          (p.company ?? "").toLowerCase().includes(t) ||
          (digits.length >= 3 && (p.mobile ?? "").replace(/\D/g, "").includes(digits)),
      )
      .slice(0, 50);
  }, [q, others]);

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <p className="px-1 text-sm text-gray-500">
        <b className="text-gray-800">{keep.name}</b>
        {keep.company && ` (${keep.company})`}님과 합칠 사람을 고르세요.
      </p>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이름·회사·전화번호"
          className="h-11 w-full rounded-xl bg-white pl-10 pr-3 text-base shadow-card outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>
      <ul className="card divide-y divide-gray-100">
        {list.map((p) => (
          <li key={p.id}>
            <Link
              href={`/settings/duplicates/merge?keep=${keep.id}&drop=${p.id}`}
              className="flex items-center gap-3 px-4 py-3 active:bg-gray-50"
            >
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{p.name}</span>
                {p.company && <span className="text-sm text-gray-500"> · {p.company}</span>}
              </span>
              <ChevronRight size={18} className="shrink-0 text-gray-300" />
            </Link>
          </li>
        ))}
        {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-400">맞는 사람이 없어요</li>}
      </ul>
    </div>
  );
}
