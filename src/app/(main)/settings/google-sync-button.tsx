"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { syncAllGoogle } from "./google-actions";

export function GoogleSyncButton({ count }: { count: number }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  function run() {
    setMessage(null);
    startTransition(async () => {
      const r = await syncAllGoogle();
      if (r.error || !r.result) return setMessage({ text: r.error ?? "동기화하지 못했어요.", error: true });
      const { created, linked, updated, failed } = r.result;
      const parts = [
        created && `새로 추가 ${created}명`,
        linked && `기존 연락처와 연결 ${linked}명`,
        updated && `고침 ${updated}명`,
        failed && `실패 ${failed}명`,
      ].filter(Boolean);
      setMessage({ text: `동기화 완료: ${parts.join(" · ") || "바뀐 것 없음"}`, error: failed > 0 });
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
      >
        {pending ? <Loader2 size={17} className="animate-spin" /> : <RefreshCw size={17} />}
        {pending ? `${count}명 보내는 중…` : `지금 동기화 (${count}명)`}
      </button>
      {message && (
        <p className={`text-sm ${message.error ? "text-red-600" : "text-green-700"}`} role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}
