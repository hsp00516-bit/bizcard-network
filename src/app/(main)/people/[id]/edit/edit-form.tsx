"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, Save, Trash2 } from "lucide-react";
import { CARD_FIELDS, type CardFieldKey } from "@/lib/card";
import { CARD_INPUT_PROPS, FIELD_INPUT_CLASS } from "@/components/card-field-props";
import { ConfirmButton } from "@/components/confirm-button";
import { deletePerson, updatePerson, type EditState } from "../actions";

export type EditablePerson = { id: string; memo: string | null } & Record<CardFieldKey, string | null>;

export function EditForm({ person, cardCount }: { person: EditablePerson; cardCount: number }) {
  const [state, formAction, pending] = useActionState<EditState, FormData>(
    updatePerson.bind(null, person.id),
    undefined,
  );

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8 px-5 py-5">
      <form action={formAction} className="flex flex-col gap-3">
        {CARD_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">
              {f.label}
              {f.key === "name" && <span className="text-red-500"> *</span>}
            </span>
            <input
              name={f.key}
              defaultValue={person[f.key] ?? ""}
              autoComplete="off"
              className={FIELD_INPUT_CLASS}
              {...CARD_INPUT_PROPS[f.key]}
            />
          </label>
        ))}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">메모</span>
          <textarea
            name="memo"
            defaultValue={person.memo ?? ""}
            rows={4}
            className="rounded-lg border border-gray-300 px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </label>

        <p className="text-xs text-gray-400">
          사람 정보만 고쳐져요. 명함 이력은 받은 그대로 남아요.
        </p>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {state.error}
          </p>
        )}

        <div className="mt-2 flex gap-3">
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

      <section className="border-t border-gray-100 pt-6">
        <ConfirmButton
          title={`${person.name}님을 삭제할까요?`}
          message={
            <>
              명함 {cardCount}장과 사진이 모두 지워지고 <b>되돌릴 수 없어요.</b>
            </>
          }
          action={() => deletePerson(person.id)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 text-base font-medium text-red-600 active:bg-red-50"
        >
          <Trash2 size={18} /> 이 사람 삭제
        </ConfirmButton>
      </section>
    </div>
  );
}
