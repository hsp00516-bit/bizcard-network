"use client";

import { useState, useTransition } from "react";
import { BellRing, CalendarPlus, Check, Loader2, Pencil, X } from "lucide-react";
import { addDays, addMonths, dueLabel, googleCalendarUrl, todayKst } from "@/lib/follow-up";
import { setFollowUp } from "./actions";

type Props = {
  personId: string;
  personName: string;
  company: string | null;
  phone: string | null;
  date: string | null;
  note: string | null;
};

// 사람 상세 "다음 연락": 1주·1달·3달 뒤 또는 날짜 선택, 완료, 구글 캘린더에 추가
export function FollowUp({ personId, personName, company, phone, date, note }: Props) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const today = todayKst();
  const [pick, setPick] = useState(date ?? addDays(today, 7));
  const [memo, setMemo] = useState(note ?? "");

  function save(d: string | null, n?: string) {
    setError(null);
    startTransition(async () => {
      const r = await setFollowUp(personId, d, n);
      if (r?.error) setError(r.error);
      else setEditing(false);
    });
  }

  const calendar = date
    ? googleCalendarUrl({
        date,
        title: `${personName}님 연락${company ? ` (${company})` : ""}`,
        details: [note, phone && `전화 ${phone}`, "명함 네트워크에서 추가"].filter(Boolean).join("\n"),
      })
    : null;

  if (editing || !date) {
    if (!editing) {
      return (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="card flex items-center gap-3 px-4 py-3 text-left active:bg-gray-50"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <BellRing size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">다음 연락 정하기</span>
            <span className="block text-xs text-gray-500">정한 날이 되면 명함첩 맨 위에 알려 드려요</span>
          </span>
        </button>
      );
    }
    const quick = [
      { label: "1주 뒤", d: addDays(today, 7) },
      { label: "2주 뒤", d: addDays(today, 14) },
      { label: "1달 뒤", d: addMonths(today, 1) },
      { label: "3달 뒤", d: addMonths(today, 3) },
    ];
    return (
      <section className="card flex flex-col gap-3 p-4">
        <p className="flex items-center gap-2 font-semibold">
          <BellRing size={17} className="text-amber-600" /> 다음 연락
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setPick(q.d)}
              aria-pressed={pick === q.d}
              className={`h-9 rounded-lg text-sm ${pick === q.d ? "bg-gray-900 font-semibold text-white" : "bg-gray-100 text-gray-700"}`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          날짜
          <input
            type="date"
            value={pick}
            min={today}
            onChange={(e) => setPick(e.target.value)}
            className="h-10 flex-1 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600"
          />
        </label>
        <input
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          maxLength={200}
          placeholder="무슨 일로? (예: 샘플 결과 공유)"
          className="h-10 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="flex h-9 items-center gap-1 rounded-lg px-3 text-sm text-gray-600 active:bg-gray-100"
          >
            <X size={15} /> 취소
          </button>
          <button
            type="button"
            disabled={pending || !pick}
            onClick={() => save(pick, memo)}
            className="flex h-9 items-center gap-1 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
          >
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} 저장
          </button>
        </div>
      </section>
    );
  }

  const label = dueLabel(date, today);
  const overdue = date <= today;
  return (
    <section className={`card flex flex-col gap-3 p-4 ${overdue ? "ring-2 ring-amber-300" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <BellRing size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            다음 연락 {date}{" "}
            <span className={`text-sm font-medium ${overdue ? "text-amber-600" : "text-gray-500"}`}>({label})</span>
          </p>
          {note && <p className="mt-0.5 text-sm text-gray-600">{note}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            setPick(date);
            setMemo(note ?? "");
            setEditing(true);
          }}
          aria-label="다음 연락 바꾸기"
          className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
        >
          <Pencil size={16} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => save(null)}
          className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} 연락 완료
        </button>
        {calendar && (
          <a
            href={calendar}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50"
          >
            <CalendarPlus size={16} /> 구글 캘린더에 추가
          </a>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
