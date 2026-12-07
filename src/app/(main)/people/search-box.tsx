"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

const INPUT_CLASS =
  "h-11 w-full rounded-xl border border-transparent bg-white pl-10 pr-10 text-base shadow-card outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";

// 입력할 때마다 주소(?q=)를 바꿔서 목록을 다시 불러온다
export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function apply(next: string) {
    const params = new URLSearchParams(searchParams);
    if (next.trim()) params.set("q", next.trim());
    else params.delete("q");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(next), 250); // 타자 칠 때마다가 아니라 잠깐 멈추면 검색
  }

  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="이름·회사·전화번호"
        aria-label="사람 검색"
        enterKeyHint="search"
        className={INPUT_CLASS}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue("");
            apply("");
          }}
          aria-label="검색어 지우기"
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
        >
          <X size={18} />
        </button>
      )}
    </div>
  );
}

// 주소를 읽기 전 잠깐 보여 줄 모양
export function SearchBoxFallback() {
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
      <input disabled placeholder="이름·회사·전화번호" aria-label="사람 검색" className={INPUT_CLASS} />
    </div>
  );
}
