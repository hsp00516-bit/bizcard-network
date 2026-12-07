"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, Save } from "lucide-react";
import { CARD_FIELDS, type CardFieldKey } from "@/lib/card";
import { CARD_INPUT_PROPS, FIELD_INPUT_CLASS } from "@/components/card-field-props";
import { updateMyCard, type MyCardState } from "../actions";

export function MyCardForm({ me }: { me: Record<CardFieldKey, string | null> }) {
  const [state, formAction, pending] = useActionState<MyCardState, FormData>(updateMyCard, undefined);

  return (
    <form action={formAction} className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-4">
      <div className="card flex flex-col gap-3 p-4">
        {CARD_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">
              {f.label}
              {f.key === "name" && <span className="text-red-500"> *</span>}
            </span>
            <input
              name={f.key}
              defaultValue={me[f.key] ?? ""}
              autoComplete="off"
              className={FIELD_INPUT_CLASS}
              {...CARD_INPUT_PROPS[f.key]}
            />
          </label>
        ))}
      </div>
      <p className="px-1 text-xs text-gray-400">QR로 전달할 내 정보가 바뀌어요. 명함 사진은 그대로예요.</p>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="mt-1 flex gap-3">
        <Link
          href="/settings"
          className="flex h-12 flex-1 items-center justify-center rounded-xl border border-gray-300 bg-white text-base font-medium text-gray-700 active:bg-gray-50"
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
