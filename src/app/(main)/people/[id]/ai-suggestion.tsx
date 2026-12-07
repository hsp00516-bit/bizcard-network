"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { applySuggestion, dismissSuggestion, requestSuggestion } from "./classify/actions";

type OrgLabel = { group: string; sub: string | null; color: string } | null;

// AI가 제안한 분류: 적용하면 확정, 무시하면 제안만 지움
export function SuggestionPanel({
  personId,
  org,
  expertise,
  role,
  reason,
}: {
  personId: string;
  org: OrgLabel;
  expertise: string[];
  role: string | null;
  reason: string;
}) {
  const [pending, startTransition] = useTransition();
  const [which, setWhich] = useState<"apply" | "dismiss" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(kind: "apply" | "dismiss") {
    setWhich(kind);
    setError(null);
    startTransition(async () => {
      const r = kind === "apply" ? await applySuggestion(personId) : await dismissSuggestion(personId);
      if (r.error) setError(r.error);
    });
  }

  return (
    <div className="rounded-2xl border border-violet-200 bg-violet-50/60 px-4 py-3">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-violet-800">
        <Sparkles size={16} /> AI 분류 제안
      </p>
      <dl className="flex flex-col gap-1.5 text-sm">
        {org && (
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-gray-500">조직 유형</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: org.color }} />
              {org.group}
              {org.sub && <span className="text-gray-500">› {org.sub}</span>}
            </dd>
          </div>
        )}
        {expertise.length > 0 && (
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-gray-500">전문 분야</dt>
            <dd>{expertise.join(", ")}</dd>
          </div>
        )}
        {role && (
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-gray-500">역할</dt>
            <dd>{role}</dd>
          </div>
        )}
      </dl>
      {reason && <p className="mt-2 text-xs text-gray-500">근거: {reason}</p>}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => run("dismiss")}
          disabled={pending}
          className="flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 disabled:opacity-60"
        >
          {pending && which === "dismiss" ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />} 무시
        </button>
        <button
          type="button"
          onClick={() => run("apply")}
          disabled={pending}
          className="flex h-10 flex-[2] items-center justify-center gap-1 rounded-lg bg-violet-600 text-sm font-semibold text-white active:bg-violet-700 disabled:opacity-60"
        >
          {pending && which === "apply" ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} 적용
        </button>
      </div>
    </div>
  );
}

// 제안이 없을 때: 지금 AI에게 제안받기
export function RequestSuggestionButton({ personId }: { personId: string }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => {
          setNote(null);
          startTransition(async () => {
            const r = await requestSuggestion(personId);
            setNote(r.error ?? r.message ?? null);
          });
        }}
        disabled={pending}
        className="flex h-9 items-center gap-1 rounded-lg bg-violet-50 px-3 text-sm font-medium text-violet-700 active:bg-violet-100 disabled:opacity-60"
      >
        {pending ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
        {pending ? "AI가 보는 중…" : "AI 제안받기"}
      </button>
      {note && <p className="text-xs text-gray-500">{note}</p>}
    </div>
  );
}
