"use client";

import { useState, type ReactNode } from "react";

export type TabKey = "info" | "meetings" | "relations";
type Tab = { key: TabKey; label: string; count?: number; content: ReactNode };

// 정보 / 만남 / 관계 탭. 고른 탭은 주소(?tab=)에도 남겨서 뒤로 오면 같은 탭이 보이게
export function DetailTabs({ tabs, initial }: { tabs: Tab[]; initial: TabKey }) {
  const [active, setActive] = useState<TabKey>(initial);

  function choose(key: TabKey) {
    setActive(key);
    const url = new URL(window.location.href);
    if (key === "info") url.searchParams.delete("tab");
    else url.searchParams.set("tab", key);
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <div
        role="tablist"
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 flex border-b border-gray-200 bg-canvas/95 px-2 backdrop-blur"
      >
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => choose(t.key)}
              className={`relative h-12 flex-1 text-[15px] ${on ? "font-bold text-gray-900" : "text-gray-500"}`}
            >
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span className={`ml-1 text-sm ${on ? "text-brand-600" : "text-gray-400"}`}>{t.count}</span>
              )}
              {on && <span className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-gray-900" />}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" hidden={t.key !== active} className="flex flex-col gap-6 px-4 py-5">
          {t.content}
        </div>
      ))}
    </>
  );
}
