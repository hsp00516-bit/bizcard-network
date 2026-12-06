"use client";

import { useState } from "react";
import { Loader2, RotateCcw, Save, X } from "lucide-react";
import { CARD_FIELDS, type CardFieldKey, type CardInfo } from "@/lib/card";
import type { Images, Side } from "./card-capture";

// 항목별 휴대폰 키보드·입력 형식
const INPUT_PROPS: Partial<Record<CardFieldKey, React.InputHTMLAttributes<HTMLInputElement>>> = {
  mobile: { type: "tel", inputMode: "tel", placeholder: "010-1234-5678" },
  phone: { type: "tel", inputMode: "tel" },
  fax: { type: "tel", inputMode: "tel" },
  email: { type: "email", inputMode: "email", autoCapitalize: "off" },
  website: { type: "text", inputMode: "url", autoCapitalize: "off" },
};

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
}: {
  images: Images;
  initialInfo: CardInfo;
  ocrRaw: unknown;
  onRetake: () => void;
  onSaved: () => void;
}) {
  const [info, setInfo] = useState<CardInfo>(initialInfo);
  const [memo, setMemo] = useState("");
  // 처음 화면에 들어올 때 한 번만 오늘 날짜로
  const [receivedOn, setReceivedOn] = useState(todayLocal);
  const [side, setSide] = useState<Side>(images.front ? "front" : "back");
  const [zoom, setZoom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPhotos = Boolean(images.front || images.back);
  const shown = images[side];

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
      if (ocrRaw) form.append("ocr_raw", JSON.stringify(ocrRaw));
      if (images.front) form.append("front", images.front.blob, "front.jpg");
      if (images.back) form.append("back", images.back.blob, "back.jpg");

      const res = await fetch("/api/cards", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "저장하지 못했어요.");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 py-5 md:grid md:grid-cols-2 md:items-start md:gap-8">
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
              className="h-11 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              {...INPUT_PROPS[f.key]}
            />
          </label>
        ))}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">받은 날짜</span>
          <input
            type="date"
            value={receivedOn}
            onChange={(e) => setReceivedOn(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-gray-700">메모</span>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            rows={3}
            placeholder="어디서 만났는지, 기억할 점 등"
            className="rounded-lg border border-gray-300 px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
        </label>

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
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
          >
            <RotateCcw size={18} /> 다시 찍기
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-base font-semibold text-white active:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </section>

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
