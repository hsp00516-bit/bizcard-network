"use client";

import { useRef, useState } from "react";
import { ImagePlay, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import { CardPhotoEditor } from "@/components/card-photo-editor";

type Photo = { label: string; url: string; side: "front" | "back" };

// 사람 상세 맨 위 큰 명함: 옆으로 밀어 앞면/뒷면, 누르면 전체 화면으로 크게 보기
export function CardHero({ photos, cardId }: { photos: Photo[]; cardId?: string }) {
  const [index, setIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  if (photos.length === 0) {
    return (
      <div className="flex aspect-[1.75] w-full items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white text-sm text-gray-400">
        사진 없이 등록된 명함이에요
      </div>
    );
  }

  const shown = photos[Math.min(index, photos.length - 1)];

  function onScroll() {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(i);
  }

  function goTo(i: number) {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  return (
    <>
      <div className="relative">
        <div
          ref={track}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl bg-white shadow-card [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((p) => (
            <button
              key={p.side}
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={`명함 ${p.label} 크게 보기`}
              className="flex aspect-[1.75] w-full shrink-0 snap-center items-center justify-center bg-gray-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 임시 주소 */}
              <img src={p.url} alt={`명함 ${p.label}`} className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white">
          <Maximize2 size={14} />
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 px-1">
        {photos.length > 1 ? (
          <div className="flex gap-1" role="tablist" aria-label="명함 면">
            {photos.map((p, i) => (
              <button
                key={p.side}
                type="button"
                role="tab"
                aria-selected={i === index}
                onClick={() => goTo(i)}
                className={`h-7 rounded-full px-3 text-xs font-medium ${
                  i === index ? "bg-gray-900 text-white" : "bg-white text-gray-500 shadow-card"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs text-gray-400">{shown.label}</span>
        )}
        {cardId && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex h-7 items-center gap-1 rounded-full px-2 text-xs text-gray-500 active:bg-gray-200"
          >
            <ImagePlay size={14} /> {shown.label} 사진 고치기
          </button>
        )}
      </div>

      {editing && cardId && (
        <CardPhotoEditor
          key={shown.url}
          cardId={cardId}
          side={shown.side}
          label={shown.label}
          url={shown.url}
          onClose={() => setEditing(false)}
        />
      )}

      {zoomOpen && (
        <ZoomView photos={photos} start={index} onClose={() => setZoomOpen(false)} />
      )}
    </>
  );
}

// 전체 화면 크게 보기: 확대 버튼(또는 두 손가락)으로 키우고, 앞·뒷면 전환
function ZoomView({ photos, start, onClose }: { photos: Photo[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [big, setBig] = useState(false);
  const p = photos[i];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-label="명함 크게 보기">
      <div className="flex items-center justify-between px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white">
        <div className="flex gap-1">
          {photos.length > 1 &&
            photos.map((x, k) => (
              <button
                key={x.side}
                type="button"
                onClick={() => setI(k)}
                className={`h-8 rounded-full px-3 text-sm ${k === i ? "bg-white text-gray-900" : "bg-white/15"}`}
              >
                {x.label}
              </button>
            ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setBig((b) => !b)}
            aria-label={big ? "원래 크기로" : "확대"}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
          >
            {big ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
          >
            <X size={22} />
          </button>
        </div>
      </div>
      <div
        className={`flex-1 overflow-auto ${big ? "" : "flex items-center justify-center p-3"}`}
        onClick={() => setBig((b) => !b)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 임시 주소 */}
        <img
          src={p.url}
          alt={`명함 ${p.label}`}
          className={big ? "max-w-none w-[250%]" : "max-h-full max-w-full object-contain"}
        />
      </div>
      <p className="pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-center text-xs text-white/50">
        사진을 누르면 확대·축소돼요
      </p>
    </div>
  );
}
