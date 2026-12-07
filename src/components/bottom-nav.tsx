"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookUser, Camera, IdCard, Network, Sparkles } from "lucide-react";

// 하단 메뉴: 가운데는 명함 촬영으로 바로 가는 큰 동그라미 버튼
const LEFT = [
  { href: "/people", label: "명함첩", icon: BookUser },
  { href: "/network", label: "지도", icon: Network },
] as const;
const RIGHT = [
  { href: "/ai", label: "AI", icon: Sparkles },
  { href: "/settings", label: "내 명함", icon: IdCard },
] as const;
const CAPTURE = "/cards/new";

export function BottomNav({ dueCount = 0 }: { dueCount?: number }) {
  const pathname = usePathname();
  return <NavBar activeHref={pathname} dueCount={dueCount} />;
}

// 현재 주소를 아직 모를 때(불러오는 중) 보여 줄 메뉴 (선택 표시 없음)
export function BottomNavFallback() {
  return <NavBar activeHref={null} />;
}

const isActive = (activeHref: string | null, href: string) =>
  activeHref !== null && (activeHref === href || activeHref.startsWith(`${href}/`));

function Tab({
  href,
  label,
  icon: Icon,
  active,
  badge = 0,
}: {
  href: string;
  label: string;
  icon: typeof Camera;
  active: boolean;
  badge?: number;
}) {
  return (
    <li className="flex-1">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${
          active ? "font-semibold text-brand-600" : "text-gray-500"
        }`}
      >
        <span className="relative">
          <Icon size={23} strokeWidth={active ? 2.3 : 1.8} />
          {badge > 0 && (
            <span
              className="absolute -right-2.5 -top-1.5 flex h-[1.1rem] min-w-[1.1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
              aria-label={`연락할 사람 ${badge}명`}
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </span>
        {label}
      </Link>
    </li>
  );
}

function NavBar({ activeHref, dueCount = 0 }: { activeHref: string | null; dueCount?: number }) {
  const captureActive = isActive(activeHref, CAPTURE);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200/80 bg-white/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md items-end pb-[env(safe-area-inset-bottom)]">
        {LEFT.map((t) => (
          <Tab key={t.href} {...t} active={isActive(activeHref, t.href)} badge={t.href === "/people" ? dueCount : 0} />
        ))}

        <li className="flex flex-1 justify-center">
          <Link
            href={CAPTURE}
            aria-label="명함 촬영"
            aria-current={captureActive ? "page" : undefined}
            className="-mt-6 mb-1.5 flex flex-col items-center gap-1 text-[11px] font-semibold text-brand-600"
          >
            <span
              className={`flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg shadow-brand-600/30 ring-4 ring-white active:scale-95 ${
                captureActive ? "bg-brand-700" : "bg-brand-600"
              }`}
            >
              <Camera size={26} strokeWidth={2} />
            </span>
            촬영
          </Link>
        </li>

        {RIGHT.map((t) => (
          <Tab key={t.href} {...t} active={isActive(activeHref, t.href)} />
        ))}
      </ul>
    </nav>
  );
}
