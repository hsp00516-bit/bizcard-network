"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Save } from "lucide-react";
import type { Taxonomy } from "@/lib/taxonomy";
import { saveClassification, type ClassifyState } from "./actions";

type Person = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  org_type_id: string | null;
  role_id: string | null;
};

export function ClassifyForm({
  person,
  expertiseIds,
  taxonomy,
}: {
  person: Person;
  expertiseIds: string[];
  taxonomy: Taxonomy;
}) {
  const [state, formAction, pending] = useActionState<ClassifyState, FormData>(
    saveClassification.bind(null, person.id),
    undefined,
  );

  // 처음 값: 저장된 조직 유형이 세부 분류면 그 대분류를 펼친다
  const initialGroup =
    taxonomy.orgGroups.find(
      (g) => g.id === person.org_type_id || g.children.some((c) => c.id === person.org_type_id),
    ) ?? null;
  const [groupId, setGroupId] = useState<string | null>(initialGroup?.id ?? null);
  const [subId, setSubId] = useState<string | null>(
    initialGroup && initialGroup.id !== person.org_type_id ? person.org_type_id : null,
  );
  const [expertise, setExpertise] = useState<string[]>(expertiseIds);
  const [roleId, setRoleId] = useState<string | null>(person.role_id);

  const group = taxonomy.orgGroups.find((g) => g.id === groupId) ?? null;
  const orgTypeId = subId ?? groupId ?? "";
  // 숨긴 항목은 안 보여 주되, 이미 골라 둔 것은 보여 준다
  const visible = <T extends { id: string; is_active: boolean }>(items: T[], selected: (id: string) => boolean) =>
    items.filter((i) => i.is_active || selected(i.id));

  return (
    <form action={formAction} className="mx-auto flex w-full max-w-md flex-col gap-7 px-5 py-5">
      <p className="text-sm text-gray-500">
        <b className="text-gray-800">{person.name}</b>
        {[person.company, person.title].filter(Boolean).map((s) => ` · ${s}`)}
      </p>

      {/* 조직 유형 */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          조직 유형 <span className="text-sm font-normal text-gray-400">(1개)</span>
        </legend>
        <input type="hidden" name="org_type_id" value={orgTypeId} />
        <div className="flex flex-wrap gap-2">
          {visible(taxonomy.orgGroups, (id) => id === groupId).map((g) => {
            const on = g.id === groupId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setGroupId(on ? null : g.id);
                  setSubId(null);
                }}
                aria-pressed={on}
                className={`flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
                  on ? "border-transparent text-white" : "border-gray-300 text-gray-700 active:bg-gray-50"
                }`}
                style={on ? { backgroundColor: g.color ?? "#6B7280" } : undefined}
              >
                {!on && (
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.color ?? "#6B7280" }} />
                )}
                {g.name}
              </button>
            );
          })}
        </div>

        {group && group.children.length > 0 && (
          <div className="mt-1 rounded-xl bg-gray-50 p-3">
            <p className="mb-2 text-xs text-gray-500">세부 분류 (몰라도 괜찮아요)</p>
            <div className="flex flex-wrap gap-2">
              {visible(group.children, (id) => id === subId).map((c) => {
                const on = c.id === subId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSubId(on ? null : c.id)}
                    aria-pressed={on}
                    className={`h-9 rounded-full border px-3 text-sm ${
                      on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </fieldset>

      {/* 전문 분야 */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          전문 분야 <span className="text-sm font-normal text-gray-400">(여러 개)</span>
        </legend>
        {expertise.map((id) => (
          <input key={id} type="hidden" name="expertise_id" value={id} />
        ))}
        <div className="flex flex-wrap gap-2">
          {visible(taxonomy.expertise, (id) => expertise.includes(id)).map((f) => {
            const on = expertise.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setExpertise((prev) => (on ? prev.filter((x) => x !== f.id) : [...prev, f.id]))}
                aria-pressed={on}
                className={`flex h-9 items-center gap-1 rounded-full border px-3 text-sm ${
                  on ? "border-brand-600 bg-brand-600 text-white" : "border-gray-300 text-gray-700 active:bg-gray-50"
                }`}
              >
                {on && <Check size={14} />}
                {f.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* 역할 */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          역할 <span className="text-sm font-normal text-gray-400">(1개)</span>
        </legend>
        <input type="hidden" name="role_id" value={roleId ?? ""} />
        <div className="flex flex-wrap gap-2">
          {visible(taxonomy.roles, (id) => id === roleId).map((r) => {
            const on = r.id === roleId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoleId(on ? null : r.id)}
                aria-pressed={on}
                className={`h-9 rounded-full border px-3 text-sm ${
                  on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 text-gray-700 active:bg-gray-50"
                }`}
              >
                {r.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <p className="text-xs text-gray-400">한 번 더 누르면 선택이 풀려요.</p>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <Link
          href={`/people/${person.id}`}
          className="flex h-12 flex-1 items-center justify-center rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
        >
          취소
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          {pending ? "저장 중…" : "저장"}
        </button>
      </div>
    </form>
  );
}
