"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronRight, ImageIcon, ScanQrCode, Images as ImagesIcon, Loader2, PencilLine, ScanText, X } from "lucide-react";
import { emptyCardInfo, type CardInfo } from "@/lib/card";
import { resizeImage, revokePicked, type Picked } from "@/lib/image";
import { requestOcr } from "@/lib/ocr-client";
import { withCrop } from "@/lib/perspective";
import { ReviewForm } from "./review-form";
import { BatchCapture } from "./batch-capture";
import { QrScanner } from "./qr-scanner";

export type Side = "front" | "back";
export type { Picked };
export type Images = Record<Side, Picked | null>;

// forMe: 내 명함 등록 (여러 장 모드 없음, 저장하면 내 명함 화면으로)
export function CardCapture({ forMe = false }: { forMe?: boolean }) {
  const router = useRouter();
  const [images, setImages] = useState<Images>({ front: null, back: null });
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 확인 화면 상태 (null이면 사진 고르기 화면)
  // images: 명함만 잘라낸 사진 (원래 사진은 각 사진의 original에 보관)
  const [review, setReview] = useState<{ info: CardInfo; raw: unknown; images: Images } | null>(null);
  // 여러 장 한꺼번에 모드
  const [batch, setBatch] = useState(false);
  // 상대방 연락처 QR 찍기
  const [scanning, setScanning] = useState(false);

  async function pick(side: Side, file: File | undefined, autoRead = side === "front") {
    if (!file) return;
    setError(null);
    let picked: Picked;
    try {
      const blob = await resizeImage(file);
      picked = { blob, url: URL.createObjectURL(blob) };
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 열 수 없어요.");
      return;
    }
    if (images[side]) URL.revokeObjectURL(images[side].url);
    const next = { ...images, [side]: picked };
    setImages(next);
    // 앞면을 찍으면 '글자 읽기'를 누르지 않아도 바로 읽기 시작 (뒷면을 먼저 찍었으면 같이 읽음)
    if (autoRead) void read(next);
  }

  function remove(side: Side) {
    setImages((prev) => {
      if (prev[side]) URL.revokeObjectURL(prev[side].url);
      return { ...prev, [side]: null };
    });
  }

  async function read(current: Images = images) {
    if (!current.front || reading) return;
    setReading(true);
    setError(null);
    try {
      const { info, raw, crop } = await requestOcr(current.front.blob, current.back?.blob);
      const [front, back] = await Promise.all([
        withCrop(current.front, crop.front),
        current.back ? withCrop(current.back, crop.back) : null,
      ]);
      setReview({ info, raw, images: { front, back } });
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "글자를 읽지 못했어요."} 아래 '직접 입력'으로 등록할 수도 있어요.`,
      );
    } finally {
      setReading(false);
    }
  }

  // 확인 화면에서 사진 다시 찍기: 그 면만 바꾸고 다시 읽는다 (다른 면은 그대로)
  function retakePhoto(side: Side, file: File) {
    setReview(null);
    void pick(side, file, true);
  }

  function resetAll() {
    revokePicked(images.front);
    revokePicked(images.back);
    revokePicked(review?.images.front);
    revokePicked(review?.images.back);
    setImages({ front: null, back: null });
    setReview(null);
    setError(null);
  }

  if (scanning) {
    return (
      <QrScanner
        onClose={() => setScanning(false)}
        onResult={(info, text) => {
          setScanning(false);
          setReview({ info, raw: { source: "qr", text }, images: { front: null, back: null } });
        }}
      />
    );
  }

  if (batch) {
    return <BatchCapture onExit={() => setBatch(false)} />;
  }

  if (review) {
    return (
      <ReviewForm
        images={review.images}
        initialInfo={review.info}
        ocrRaw={review.raw}
        onRetake={resetAll}
        onRetakePhoto={review.raw ? retakePhoto : undefined}
        onSaved={() => {
          resetAll();
          router.push(forMe ? "/settings" : "/people");
          router.refresh();
        }}
        forMe={forMe}
        saveLabel={forMe ? "내 명함으로 저장" : undefined}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-4">
      <section className="card flex flex-col gap-4 p-4">
      <div>
        <h2 className="font-bold">{forMe ? "내 명함 등록" : "명함 한 장 등록"}</h2>
        <p className="mt-0.5 text-sm text-gray-500">앞면을 찍으면 바로 글자를 읽어요. 뒷면도 있으면 뒷면을 먼저 찍어 주세요.</p>
      </div>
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
        onClick={() => read()}
        disabled={!images.front || reading}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:bg-gray-300"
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

      <button
        type="button"
        onClick={() => setReview({ info: emptyCardInfo(), raw: null, images })}
        disabled={reading}
        className="flex items-center justify-center gap-1.5 py-2 text-sm text-gray-500 underline-offset-4 active:underline"
      >
        <PencilLine size={16} /> 글자 읽기 없이 직접 입력
      </button>
      </section>

      {!forMe && (
      <section className="card p-4">
        <button
          type="button"
          onClick={() => setScanning(true)}
          disabled={reading}
          className="flex w-full items-center gap-3 text-left active:opacity-70"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <ScanQrCode size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">QR 스캔으로 추가</span>
            <span className="block text-sm text-gray-500">상대방 휴대폰의 연락처 QR을 찍어 바로 등록해요</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-gray-300" />
        </button>
      </section>
      )}

      {!forMe && (
      <section className="card p-4">
        <button
          type="button"
          onClick={() => {
            resetAll();
            setBatch(true);
          }}
          disabled={reading}
          className="flex w-full items-center gap-3 text-left active:opacity-70"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <ImagesIcon size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">여러 장 한꺼번에</span>
            <span className="block text-sm text-gray-500">행사에서 받은 명함을 앨범에서 골라 한 번에 처리해요</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-gray-300" />
        </button>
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
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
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
        <div className="flex aspect-[3/2] flex-col overflow-hidden rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/40">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 text-sm font-medium text-brand-700 active:bg-brand-50"
          >
            <Camera size={18} /> 촬영
          </button>
          <div className="border-t border-dashed border-brand-200" />
          <button
            type="button"
            onClick={() => albumRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 text-sm font-medium text-brand-700 active:bg-brand-50"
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
