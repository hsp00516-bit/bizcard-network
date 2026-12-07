"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Crop, Loader2, RotateCw, Undo2, X } from "lucide-react";
import { rotateClockwise, type Photo } from "@/lib/image";
import { requestOcr } from "@/lib/ocr-client";
import { cropCard } from "@/lib/perspective";

// 저장된 명함 사진 고치기: 돌리기, 명함만 자르기 → 저장하면 원래 사진을 바꾼다
export function CardPhotoEditor({
  cardId,
  side,
  label,
  url,
  onClose,
}: {
  cardId: string;
  side: "front" | "back";
  label: string;
  url: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [original, setOriginal] = useState<Photo | null>(null);
  const [work, setWork] = useState<Photo | null>(null);
  const [busy, setBusy] = useState<"load" | "turn" | "crop" | "save" | null>("load");
  const [error, setError] = useState<string | null>(null);

  // 화면을 닫을 때 미리보기 주소 정리
  const urls = useRef<string[]>([]);
  const makePhoto = (blob: Blob): Photo => {
    const u = URL.createObjectURL(blob);
    urls.current.push(u);
    return { blob, url: u };
  };
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // 저장소에서 사진 가져오기
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        const p = makePhoto(blob);
        setOriginal(p);
        setWork(p);
      } catch {
        if (!cancelled) setError("사진을 불러오지 못했어요. 화면을 새로고침한 뒤 다시 해 주세요.");
      } finally {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function turn() {
    if (!work) return;
    setBusy("turn");
    setError(null);
    try {
      setWork(makePhoto(await rotateClockwise(work.blob)));
    } catch {
      setError("사진을 돌리지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  async function crop() {
    if (!work) return;
    setBusy("crop");
    setError(null);
    try {
      const { crop } = await requestOcr(work.blob);
      const blob = crop.front ? await cropCard(work.blob, crop.front) : null;
      if (!blob) {
        setError("명함 테두리를 찾지 못했어요. 잠시 후 다시 해 보거나, 그대로 두셔도 돼요.");
        return;
      }
      setWork(makePhoto(blob));
    } catch (e) {
      setError(e instanceof Error ? e.message : "명함을 자르지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!work) return;
    setBusy("save");
    setError(null);
    try {
      const form = new FormData();
      form.append("side", side);
      form.append("image", work.blob, `${side}.jpg`);
      const res = await fetch(`/api/cards/${cardId}/photo`, { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "저장하지 못했어요.");
      router.refresh();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
      setBusy(null);
    }
  }

  const changed = Boolean(work && original && work !== original);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="font-semibold">{label} 사진 고치기</p>
        <button
          type="button"
          onClick={onClose}
          disabled={busy === "save"}
          aria-label="닫기"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
        >
          <X size={22} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-3">
        {work && (
          // eslint-disable-next-line @next/next/no-img-element -- 내 기기 안의 미리보기 사진
          <img src={work.url} alt={`${label} 미리보기`} className="max-h-full max-w-full object-contain" />
        )}
        {busy && busy !== "save" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 text-white">
            <Loader2 size={32} className="animate-spin" />
            {busy === "crop" && <p className="text-sm">명함 테두리 찾는 중… (몇 초 걸려요)</p>}
          </div>
        )}
      </div>

      {error && <p className="mx-4 mb-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-col gap-2 bg-white px-4 py-4">
        <div className="grid grid-cols-3 gap-2">
          <ToolButton onClick={turn} disabled={!work || Boolean(busy)} icon={<RotateCw size={18} />} label="돌리기" />
          <ToolButton onClick={crop} disabled={!work || Boolean(busy)} icon={<Crop size={18} />} label="명함만 자르기" />
          <ToolButton
            onClick={() => original && setWork(original)}
            disabled={!changed || Boolean(busy)}
            icon={<Undo2 size={18} />}
            label="처음대로"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!changed || Boolean(busy)}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:bg-gray-300"
        >
          {busy === "save" && <Loader2 size={18} className="animate-spin" />}
          {busy === "save" ? "저장 중…" : "이대로 저장"}
        </button>
      </div>
    </div>
  );
}

function ToolButton({
  onClick,
  disabled,
  icon,
  label,
}: {
  onClick: () => void;
  disabled: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-700 active:bg-gray-50 disabled:opacity-40"
    >
      {icon}
      {label}
    </button>
  );
}
