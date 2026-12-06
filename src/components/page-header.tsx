import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

// 각 화면 맨 위 제목줄 (스크롤해도 위에 붙어 있음)
export function PageHeader({
  title,
  action,
  back,
}: {
  title: string;
  action?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="sticky top-0 z-10 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-gray-100 bg-white/95 px-5 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="flex min-w-0 items-center gap-1">
        {back && (
          <Link
            href={back.href}
            aria-label={`${back.label}(으)로 돌아가기`}
            className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-600 active:bg-gray-100"
          >
            <ChevronLeft size={24} />
          </Link>
        )}
        <h1 className="truncate text-lg font-bold">{title}</h1>
      </div>
      {action}
    </header>
  );
}

// "준비 중" 같은 안내를 가운데에 보여 주는 상자
export function Notice({
  icon,
  title,
  children,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      {icon && <div className="text-gray-300">{icon}</div>}
      <p className="text-base font-semibold text-gray-800">{title}</p>
      {children && <div className="text-sm text-gray-500">{children}</div>}
    </div>
  );
}
