"use client";

import { useRef } from "react";

// 오른쪽 ㄱㄴㄷ 색인: 누르거나 손가락으로 훑으면 그 글자 묶음으로 이동
export function IndexBar({ keys }: { keys: string[] }) {
  const last = useRef<string | null>(null);

  function go(key: string | null | undefined) {
    if (!key || key === last.current) return;
    last.current = key;
    document.getElementById(`idx-${key}`)?.scrollIntoView({ block: "start" });
  }

  function fromPoint(x: number, y: number) {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    go(el?.dataset.key);
  }

  if (keys.length < 2) return null;
  return (
    <nav
      aria-label="이름 색인"
      className="fixed right-[max(0.125rem,calc((100vw-28rem)/2))] top-1/2 z-10 flex -translate-y-1/2 touch-none select-none flex-col items-center rounded-full bg-white/80 px-0.5 py-1.5 shadow-card backdrop-blur md:right-[max(0.125rem,calc((100vw-48rem)/2))]"
      onTouchStart={(e) => fromPoint(e.touches[0].clientX, e.touches[0].clientY)}
      onTouchMove={(e) => fromPoint(e.touches[0].clientX, e.touches[0].clientY)}
      onTouchEnd={() => (last.current = null)}
    >
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          data-key={k}
          onClick={() => {
            last.current = null;
            go(k);
          }}
          className="flex h-[1.15rem] w-5 items-center justify-center text-[11px] font-semibold text-brand-600"
        >
          {k}
        </button>
      ))}
    </nav>
  );
}
