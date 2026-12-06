"use client";

import { useState } from "react";
import { X } from "lucide-react";

type Photo = { label: string; url: string };

// 명함 사진 보기: 앞면/뒷면 전환 + 누르면 크게 보기
export function CardPhotos({
  photos,
  size = "large",
}: {
  photos: Photo[];
  size?: "large" | "thumb";
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<string | null>(null);

  if (photos.length === 0) {
    return size === "large" ? (
      <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-400">
        사진 없이 등록된 명함이에요
      </p>
    ) : null;
  }

  const shown = photos[Math.min(index, photos.length - 1)];

  return (
    <>
      {size === "large" ? (
        <div className="flex flex-col gap-2">
          {photos.length > 1 && (
            <div className="flex gap-2">
              {photos.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`h-9 flex-1 rounded-lg text-sm font-medium ${
                    i === index ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setZoom(shown.url)}
            aria-label={`${shown.label} 크게 보기`}
            className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 임시 주소 */}
            <img src={shown.url} alt={`명함 ${shown.label}`} className="max-h-72 w-full object-contain" />
          </button>
        </div>
      ) : (
        <div className="flex gap-1.5">
          {photos.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setZoom(p.url)}
              aria-label={`${p.label} 크게 보기`}
              className="h-12 w-[4.5rem] overflow-hidden rounded-md border border-gray-200 bg-gray-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 임시 주소 */}
              <img src={p.url} alt={`명함 ${p.label}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {zoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3"
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 임시 주소 */}
          <img src={zoom} alt="명함 크게 보기" className="max-h-full max-w-full object-contain" />
          <button
            type="button"
            aria-label="닫기"
            className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </>
  );
}
