"use client";

import { useState, useTransition, type ReactNode } from "react";

// 누르면 "정말 할까요?" 확인 창을 띄우고, 확인하면 서버 작업을 실행하는 버튼
export function ConfirmButton({
  children,
  className,
  title,
  message,
  confirmLabel = "삭제",
  action,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  action: () => Promise<{ error?: string } | undefined | void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result && result.error) {
        setError(result.error);
      } else {
        setOpen(false);
      }
    });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={ariaLabel}>
        {children}
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="w-full max-w-md rounded-t-2xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 md:rounded-2xl"
          >
            <h2 id="confirm-title" className="mb-2 text-lg font-bold">
              {title}
            </h2>
            <div className="mb-5 text-sm text-gray-600">{message}</div>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={pending}
                className="h-12 flex-1 rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={run}
                disabled={pending}
                className="h-12 flex-1 rounded-xl bg-red-600 text-base font-semibold text-white active:bg-red-700 disabled:opacity-60"
              >
                {pending ? "처리 중…" : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
