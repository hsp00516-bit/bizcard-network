"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2, Save, Trash2 } from "lucide-react";
import { FIELD_INPUT_CLASS } from "@/components/card-field-props";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteMeeting, saveMeeting, type MeetingState } from "./actions";

export type MeetingValues = {
  id: string;
  met_on: string;
  event_name: string;
  location: string;
  notes: string;
};

export type EventOption = { name: string; held_on: string | null; location: string | null };

function todayLocal() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function MeetingForm({
  personId,
  personName,
  meeting,
  events,
}: {
  personId: string;
  personName: string;
  meeting: MeetingValues | null; // null이면 새로 추가
  events: EventOption[];
}) {
  const [state, formAction, pending] = useActionState<MeetingState, FormData>(
    saveMeeting.bind(null, personId, meeting?.id ?? null),
    undefined,
  );
  const [metOn, setMetOn] = useState(meeting?.met_on ?? todayLocal);
  const [eventName, setEventName] = useState(meeting?.event_name ?? "");
  const [location, setLocation] = useState(meeting?.location ?? "");

  // 예전 행사 이름을 고르면 그 행사의 날짜·장소를 채워 준다 (비어 있을 때만)
  function chooseEvent(name: string) {
    setEventName(name);
    const ev = events.find((e) => e.name === name);
    if (!ev) return;
    if (ev.held_on) setMetOn(ev.held_on);
    if (ev.location && !location) setLocation(ev.location);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8 px-5 py-5">
      <form action={formAction} className="flex flex-col gap-3">
        <p className="text-sm text-gray-500">
          <b className="text-gray-800">{personName}</b>님을 만난 기록
        </p>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">
            날짜<span className="text-red-500"> *</span>
          </span>
          <input
            type="date"
            name="met_on"
            value={metOn}
            onChange={(e) => setMetOn(e.target.value)}
            required
            className={FIELD_INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">행사명</span>
          <input
            name="event_name"
            value={eventName}
            onChange={(e) => chooseEvent(e.target.value)}
            list="event-options"
            autoComplete="off"
            placeholder="예: 2026 약국경영 세미나 (없으면 비워 두세요)"
            className={FIELD_INPUT_CLASS}
          />
          <datalist id="event-options">
            {events.map((e) => (
              <option key={`${e.name}-${e.held_on}`} value={e.name}>
                {e.held_on ?? ""}
              </option>
            ))}
          </datalist>
          <span className="text-xs text-gray-400">
            같은 날 같은 행사명으로 적은 사람들은 나중에 &lsquo;함께 만남&rsquo;으로 묶어 드려요.
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">장소</span>
          <input
            name="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            autoComplete="off"
            placeholder="예: 코엑스, 회사 미팅룸"
            className={FIELD_INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">대화 메모</span>
          <textarea
            name="notes"
            defaultValue={meeting?.notes ?? ""}
            rows={5}
            placeholder="나눈 이야기, 관심사, 다음에 할 일 등"
            className="rounded-lg border border-gray-300 px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </label>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {state.error}
          </p>
        )}

        <div className="mt-2 flex gap-3">
          <Link
            href={`/people/${personId}?tab=meetings`}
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

      {meeting && (
        <section className="border-t border-gray-100 pt-6">
          <ConfirmButton
            title="이 만남 기록을 지울까요?"
            message="지운 기록은 되돌릴 수 없어요."
            action={() => deleteMeeting(personId, meeting.id)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 text-base font-medium text-red-600 active:bg-red-50"
          >
            <Trash2 size={18} /> 이 만남 기록 삭제
          </ConfirmButton>
        </section>
      )}
    </div>
  );
}
