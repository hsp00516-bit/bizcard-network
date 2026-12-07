"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Camera, Crop, ImageIcon, Loader2, RotateCcw, RotateCw, Save, X } from "lucide-react";
import { rotateClockwise, type Photo } from "@/lib/image";
import { CARD_FIELDS, type CardInfo } from "@/lib/card";
import { CARD_INPUT_PROPS as INPUT_PROPS } from "@/components/card-field-props";
import type { Images, Side } from "./card-capture";

type SaveMode = "" | "new" | "merge" | "overwrite" | "me";

export type EventTag = { name: string; date: string; location: string };

type Duplicate = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  mobile: string | null;
  email: string | null;
  matched: ("mobile" | "email")[];
};

// 이미 등록된 사람이 있을 때 고르는 창
function DuplicateDialog({
  duplicates,
  saving,
  onChoose,
  onCancel,
}: {
  duplicates: Duplicate[];
  saving: boolean;
  onChoose: (mode: SaveMode, targetPersonId?: string) => void;
  onCancel: () => void;
}) {
  const [targetId, setTargetId] = useState(duplicates[0].id);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dup-title"
        className="w-full max-w-md rounded-t-2xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 md:rounded-2xl"
      >
        <h2 id="dup-title" className="mb-1 text-lg font-bold">
          이미 등록된 사람이 있어요
        </h2>
        <p className="mb-4 text-sm text-gray-500">
          {duplicates.length > 1 ? "합칠 사람을 고른 뒤 " : ""}어떻게 저장할지 골라 주세요.
        </p>

        <ul className="mb-5 flex flex-col gap-2">
          {duplicates.map((d) => (
            <li key={d.id}>
              <label
                className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3 ${
                  targetId === d.id ? "border-brand-500 bg-brand-50" : "border-gray-200"
                }`}
              >
                {duplicates.length > 1 && (
                  <input
                    type="radio"
                    name="dup-target"
                    checked={targetId === d.id}
                    onChange={() => setTargetId(d.id)}
                    className="mt-1"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-semibold">
                    {d.name}
                    <span className="font-normal text-gray-500">
                      {[d.company, d.title].filter(Boolean).map((s) => ` · ${s}`)}
                    </span>
                  </p>
                  <p className="text-sm text-brand-700">
                    {d.matched.includes("mobile") && `같은 휴대폰 ${d.mobile}`}
                    {d.matched.length === 2 && " · "}
                    {d.matched.includes("email") && `같은 이메일 ${d.email}`}
                  </p>
                </div>
              </label>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-2">
          <ChoiceButton
            primary
            disabled={saving}
            onClick={() => onChoose("merge", targetId)}
            title="명함 이력으로 합치기"
            desc="이직·승진 등 새 명함. 예전 명함은 이력으로 남아요."
          />
          <ChoiceButton
            disabled={saving}
            onClick={() => onChoose("overwrite", targetId)}
            title="덮어쓰기"
            desc="같은 명함을 다시 찍었을 때. 예전 명함과 사진은 지워져요."
          />
          <ChoiceButton
            disabled={saving}
            onClick={() => onChoose("new")}
            title="다른 사람으로 새로 저장"
            desc="공용 이메일, 동명이인 등 다른 사람일 때"
          />
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="mt-1 h-11 text-base text-gray-500"
          >
            {saving ? "저장 중…" : "취소"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChoiceButton({
  title,
  desc,
  primary,
  disabled,
  onClick,
}: {
  title: string;
  desc: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-4 py-3 text-left disabled:opacity-60 ${
        primary ? "bg-brand-600 text-white active:bg-brand-700" : "border border-gray-300 active:bg-gray-50"
      }`}
    >
      <p className="font-semibold">{title}</p>
      <p className={`text-xs ${primary ? "text-brand-100" : "text-gray-500"}`}>{desc}</p>
    </button>
  );
}

function todayLocal() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function ReviewForm({
  images,
  initialInfo,
  ocrRaw,
  onRetake,
  onSaved,
  progress,
  notice,
  retakeLabel = "다시 찍기",
  saveLabel = "저장",
  event,
  forMe = false,
  onRetakePhoto,
}: {
  images: Images;
  initialInfo: CardInfo;
  ocrRaw: unknown;
  onRetake: () => void;
  onSaved: () => void;
  progress?: string; // 여러 장 모드: "2 / 7"
  notice?: string | null; // 예: 글자 읽기 실패 안내
  retakeLabel?: string;
  saveLabel?: string;
  event?: EventTag | null; // 여러 장 모드: 함께 남길 행사 만남 기록
  forMe?: boolean; // 내 명함 등록: 받은 날짜·메모 없이 "나"에 저장
  onRetakePhoto?: (side: Side, file: File) => void; // 한 장 등록: 사진 다시 찍기 (찍으면 다시 읽음)
}) {
  const retakeRef = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<CardInfo>(initialInfo);
  const [memo, setMemo] = useState("");
  // 처음 화면에 들어올 때 한 번만 오늘 날짜로
  const [receivedOn, setReceivedOn] = useState(() => event?.date ?? todayLocal());
  const [side, setSide] = useState<Side>(images.front ? "front" : "back");
  const [zoom, setZoom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 중복 후보 (있으면 선택 창을 띄움)
  const [duplicates, setDuplicates] = useState<Duplicate[] | null>(null);

  // 명함만 잘라낸 사진이 있으면 그걸 기본으로, 원하면 원래 사진으로 바꿔 저장
  const [useOriginal, setUseOriginal] = useState(false);
  const wasCropped = Boolean(images.front?.original || images.back?.original);
  // 돌리기 버튼으로 돌린 사진 (앞/뒷면 × 잘라낸/원래 사진마다 따로)
  const [turned, setTurned] = useState<Record<string, Photo>>({});
  const [turning, setTurning] = useState(false);
  const turnedRef = useRef(turned);
  useEffect(() => {
    turnedRef.current = turned;
  }, [turned]);
  useEffect(() => () => Object.values(turnedRef.current).forEach((p) => URL.revokeObjectURL(p.url)), []);

  const photoKey = (s: Side) => `${s}-${useOriginal ? "original" : "cropped"}`;
  const pick = (s: Side): Photo | null => {
    const p = images[s];
    if (!p) return null;
    return turned[photoKey(s)] ?? (useOriginal && p.original ? p.original : p);
  };

  async function turn() {
    const current = pick(side);
    if (!current || turning) return;
    setTurning(true);
    try {
      const blob = await rotateClockwise(current.blob);
      const key = photoKey(side);
      setTurned((prev) => {
        if (prev[key]) URL.revokeObjectURL(prev[key].url);
        return { ...prev, [key]: { blob, url: URL.createObjectURL(blob) } };
      });
    } catch {
      setError("사진을 돌리지 못했어요.");
    } finally {
      setTurning(false);
    }
  }

  const hasPhotos = Boolean(images.front || images.back);
  const shown = pick(side);

  async function submit(mode: SaveMode, targetPersonId?: string) {
    if (!info.name.trim()) {
      setError("이름을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("info", JSON.stringify(info));
      form.append("memo", memo);
      form.append("received_on", receivedOn);
      if (event) {
        form.append("event_name", event.name);
        form.append("event_date", event.date);
        if (event.location) form.append("event_location", event.location);
      }
      form.append("mode", mode);
      if (targetPersonId) form.append("target_person_id", targetPersonId);
      if (ocrRaw) form.append("ocr_raw", JSON.stringify(ocrRaw));
      const front = pick("front");
      const back = pick("back");
      if (front) form.append("front", front.blob, "front.jpg");
      if (back) form.append("back", back.blob, "back.jpg");

      const res = await fetch("/api/cards", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (res.status === 409 && data?.duplicates) {
        setDuplicates(data.duplicates as Duplicate[]);
        setSaving(false);
        return;
      }
      if (!res.ok) throw new Error(data?.error ?? "저장하지 못했어요.");
      setDuplicates(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
      setDuplicates(null);
      setSaving(false);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    submit(forMe ? "me" : "");
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 py-5 md:grid md:grid-cols-2 md:items-start md:gap-8">
      {(progress || notice || event) && (
        <div className="flex flex-col gap-2 md:col-span-2">
          {progress && (
            <p className="text-sm font-semibold text-brand-700">
              명함 확인 {progress}
            </p>
          )}
          {event && (
            <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
              <CalendarDays size={16} className="shrink-0" />
              <span>
                저장하면 만남 기록도 함께 남아요: <b>{event.name}</b> ({event.date})
              </span>
            </p>
          )}
          {notice && (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</p>
          )}
        </div>
      )}

      {/* 사진: 휴대폰은 위, 넓은 화면은 왼쪽(스크롤해도 고정) */}
      {hasPhotos && (
        <section className="flex flex-col gap-2 md:sticky md:top-20">
          {images.front && images.back && (
            <div className="flex gap-2">
              {(["front", "back"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSide(s)}
                  className={`h-9 flex-1 rounded-lg text-sm font-medium ${
                    side === s ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {s === "front" ? "앞면" : "뒷면"}
                </button>
              ))}
            </div>
          )}
          {shown && (
            <button
              type="button"
              onClick={() => setZoom(true)}
              className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50"
              aria-label="사진 크게 보기"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 내 기기 안의 미리보기 사진 */}
              <img src={shown.url} alt="명함 사진" className="max-h-72 w-full object-contain md:max-h-[28rem]" />
            </button>
          )}
          <p className="text-center text-xs text-gray-400">사진을 누르면 크게 볼 수 있어요</p>
          <div className="flex flex-wrap justify-center gap-2">
            {onRetakePhoto && (
              <>
                <button
                  type="button"
                  onClick={() => retakeRef.current?.click()}
                  disabled={saving}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 active:bg-gray-50 disabled:opacity-60"
                >
                  <Camera size={16} /> {images.front && images.back ? (side === "front" ? "앞면 다시 찍기" : "뒷면 다시 찍기") : "다시 찍기"}
                </button>
                <input
                  ref={retakeRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) onRetakePhoto(images.front ? side : "back", file);
                  }}
                />
              </>
            )}
            {shown && (
              <button
                type="button"
                onClick={turn}
                disabled={turning}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 active:bg-gray-50 disabled:opacity-60"
              >
                {turning ? <Loader2 size={16} className="animate-spin" /> : <RotateCw size={16} />} 돌리기
              </button>
            )}
            {wasCropped && (
              <button
                type="button"
                onClick={() => setUseOriginal((v) => !v)}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-brand-700 active:bg-brand-50"
              >
                {useOriginal ? <Crop size={16} /> : <ImageIcon size={16} />}
                {useOriginal ? "명함만 잘라낸 사진으로" : "잘못 잘렸나요? 원래 사진으로"}
              </button>
            )}
          </div>
        </section>
      )}

      {/* 입력폼: 휴대폰은 아래, 넓은 화면은 오른쪽 */}
      <section className={`flex flex-col gap-3 ${hasPhotos ? "" : "md:col-span-2 md:mx-auto md:w-full md:max-w-md"}`}>
        {CARD_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">
              {f.label}
              {f.key === "name" && <span className="text-red-500"> *</span>}
            </span>
            <input
              name={f.key}
              value={info[f.key]}
              onChange={(e) => setInfo((prev) => ({ ...prev, [f.key]: e.target.value }))}
              autoComplete="off"
              className="h-11 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              {...INPUT_PROPS[f.key]}
            />
          </label>
        ))}

        {!forMe && (
        <>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">받은 날짜</span>
          <input
            type="date"
            value={receivedOn}
            onChange={(e) => setReceivedOn(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">메모</span>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            rows={3}
            placeholder="어디서 만났는지, 기억할 점 등"
            className="rounded-lg border border-gray-300 px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </label>
        </>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-2 flex gap-3">
          <button
            type="button"
            onClick={onRetake}
            disabled={saving}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-base font-medium text-gray-700 active:bg-gray-50"
          >
            <RotateCcw size={18} /> {retakeLabel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:opacity-60"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saving ? "저장 중…" : saveLabel}
          </button>
        </div>
      </section>

      {duplicates && (
        <DuplicateDialog
          duplicates={duplicates}
          saving={saving}
          onChoose={(mode, id) => submit(mode, id)}
          onCancel={() => setDuplicates(null)}
        />
      )}

      {/* 사진 크게 보기 */}
      {zoom && shown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3"
          onClick={() => setZoom(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- 내 기기 안의 미리보기 사진 */}
          <img src={shown.url} alt="명함 사진 크게 보기" className="max-h-full max-w-full object-contain" />
          <button
            type="button"
            aria-label="닫기"
            className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </form>
  );
}
