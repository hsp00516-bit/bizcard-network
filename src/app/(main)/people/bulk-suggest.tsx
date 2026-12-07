"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { requestSuggestion } from "./[id]/classify/actions";

// 분류 안 된 사람들을 한 명씩 차례로 AI에게 제안받기
export function BulkSuggest({ personIds }: { personIds: string[] }) {
  const router = useRouter();
  const [progress, setProgress] = useState<{ done: number; made: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);

  if (personIds.length === 0 && !result) return null;

  async function run() {
    setResult(null);
    let made = 0;
    let failed = 0;
    for (const [i, id] of personIds.entries()) {
      setProgress({ done: i, made });
      const r = await requestSuggestion(id);
      if (r.error) failed += 1;
      else if (!r.message) made += 1;
    }
    setProgress(null);
    setResult(
      `${made}명에게 분류를 제안했어요.${failed ? ` ${failed}명은 AI가 바빠서 못 했어요.` : ""} 보라색 'AI 제안' 표시가 있는 사람을 눌러 적용해 주세요.`,
    );
    router.refresh();
  }

  return (
    <div className="mx-5 mt-3 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-3 text-sm">
      {result ? (
        <p className="text-violet-900">{result}</p>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-violet-900">
            {progress
              ? `AI가 보는 중… ${progress.done} / ${personIds.length}`
              : `분류 안 된 사람 ${personIds.length}명`}
          </p>
          <button
            type="button"
            onClick={run}
            disabled={Boolean(progress)}
            className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-3 font-medium text-white active:bg-violet-700 disabled:opacity-60"
          >
            {progress ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {progress ? "제안받는 중" : "한꺼번에 AI 제안받기"}
          </button>
        </div>
      )}
    </div>
  );
}
