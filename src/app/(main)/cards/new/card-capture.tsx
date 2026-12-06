"use client";

import { useRef, useState } from "react";
import { Camera, ImageIcon, Loader2, ScanText, X } from "lucide-react";
import { CARD_FIELDS, type CardInfo } from "@/lib/card";
import { resizeImage } from "@/lib/image";

type Side = "front" | "back";
type Picked = { blob: Blob; url: string };

export function CardCapture() {
  const [images, setImages] = useState<Record<Side, Picked | null>>({
    front: null,
    back: null,
  });
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CardInfo | null>(null);

  async function pick(side: Side, file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await resizeImage(file);
      setImages((prev) => {
        if (prev[side]) URL.revokeObjectURL(prev[side].url);
        return { ...prev, [side]: { blob, url: URL.createObjectURL(blob) } };
      });
      setResult(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 열 수 없어요.");
    }
  }

  function remove(side: Side) {
    setImages((prev) => {
      if (prev[side]) URL.revokeObjectURL(prev[side].url);
      return { ...prev, [side]: null };
    });
    setResult(null);
  }

  async function read() {
    if (!images.front) return;
    setReading(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("front", images.front.blob, "front.jpg");
      if (images.back) form.append("back", images.back.blob, "back.jpg");

      const res = await fetch("/api/ocr", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.info) {
        throw new Error(data?.error ?? "글자를 읽지 못했어요.");
      }
      setResult(data.info as CardInfo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "글자를 읽지 못했어요.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 px-5 py-5">
      <div className="grid grid-cols-2 gap-3">
        <PhotoSlot
          label="앞면"
          hint="필수"
          picked={images.front}
          onPick={(f) => pick("front", f)}
          onRemove={() => remove("front")}
        />
        <PhotoSlot
          label="뒷면"
          hint="선택"
          picked={images.back}
          onPick={(f) => pick("back", f)}
          onRemove={() => remove("back")}
        />
      </div>

      <button
        type="button"
        onClick={read}
        disabled={!images.front || reading}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 text-base font-semibold text-white active:bg-blue-700 disabled:bg-gray-300"
      >
        {reading ? (
          <>
            <Loader2 size={20} className="animate-spin" /> 읽는 중… (몇 초 걸려요)
          </>
        ) : (
          <>
            <ScanText size={20} /> 글자 읽기
          </>
        )}
      </button>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-500">읽은 결과 (아직 저장 안 됨)</h2>
          <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {CARD_FIELDS.map((f) => (
              <div key={f.key} className="flex gap-3 px-4 py-2.5">
                <dt className="w-20 shrink-0 text-sm text-gray-500">{f.label}</dt>
                <dd className={`min-w-0 break-all ${result[f.key] ? "" : "text-gray-300"}`}>
                  {result[f.key] || "(빈칸)"}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

function PhotoSlot({
  label,
  hint,
  picked,
  onPick,
  onRemove,
}: {
  label: string;
  hint: string;
  picked: Picked | null;
  onPick: (file: File | undefined) => void;
  onRemove: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onPick(e.target.files?.[0]);
    e.target.value = ""; // 같은 사진을 다시 골라도 동작하도록
  };

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-medium text-gray-700">
        {label} <span className="text-gray-400">({hint})</span>
      </p>

      {picked ? (
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
          {/* eslint-disable-next-line @next/next/no-img-element -- 내 기기 안의 미리보기 사진 */}
          <img src={picked.url} alt={`${label} 미리보기`} className="h-full w-full object-contain" />
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${label} 사진 지우기`}
            className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X size={18} />
          </button>
        </div>
      ) : (
        <div className="flex aspect-[3/2] flex-col overflow-hidden rounded-xl border-2 border-dashed border-gray-300">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 text-sm text-gray-600 active:bg-gray-50"
          >
            <Camera size={18} /> 촬영
          </button>
          <div className="border-t border-dashed border-gray-300" />
          <button
            type="button"
            onClick={() => albumRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 text-sm text-gray-600 active:bg-gray-50"
          >
            <ImageIcon size={18} /> 앨범
          </button>
        </div>
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={handleChange}
      />
      <input ref={albumRef} type="file" accept="image/*" hidden onChange={handleChange} />
    </div>
  );
}
