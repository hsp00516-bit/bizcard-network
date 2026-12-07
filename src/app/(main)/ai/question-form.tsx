"use client";

import { useActionState, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { askQuestion, type AskState } from "./actions";

const EXAMPLES = [
  "동물병원 대상 사업을 하려면 누구부터 만나야 해?",
  "약국에 디지털헬스케어 서비스를 알리려면 누구에게 도움을 받아야 해?",
  "정부 과제(R&D)에 함께 지원할 만한 사람은?",
  "동물영양제 신제품 유통 경로를 뚫으려면?",
];

export function QuestionForm() {
  const [state, formAction, pending] = useActionState<AskState, FormData>(askQuestion, undefined);
  const [text, setText] = useState(state?.question ?? "");

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <textarea
        name="question"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="예: 동물병원 대상 사업을 하려면 누구부터 만나야 해?"
        className="rounded-xl border border-gray-300 px-3 py-2.5 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
      />

      {!text.trim() && (
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setText(ex)}
              className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-left text-xs text-gray-600 active:bg-gray-100"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || text.trim().length < 4}
        className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-base font-semibold text-white active:bg-blue-700 disabled:opacity-50"
      >
        {pending ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
        {pending ? "AI가 내 네트워크를 살펴보는 중… (10~30초)" : "추천받기"}
      </button>
      <p className="text-xs text-gray-400">
        AI에는 이름·전화번호·이메일 대신 번호만 보내요. 회사·직함·분류·메모·만남 기록은 함께 보내요.
      </p>
    </form>
  );
}
