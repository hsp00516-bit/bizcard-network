"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Network, Plus, Settings, Sparkles, Users } from "lucide-react";

const TABS = [
  { href: "/people", label: "사람", icon: Users },
  { href: "/cards/new", label: "추가", icon: Plus },
  { href: "/network", label: "지도", icon: Network },
  { href: "/ai", label: "AI", icon: Sparkles },
  { href: "/settings", label: "설정", icon: Settings },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  return <NavBar activeHref={pathname} />;
}

// 현재 주소를 아직 모를 때(불러오는 중) 보여 줄 탭 (선택 표시 없음)
export function BottomNavFallback() {
  return <NavBar activeHref={null} />;
}

function NavBar({ activeHref }: { activeHref: string | null }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active =
            activeHref !== null &&
            (activeHref === href || activeHref.startsWith(`${href}/`));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs ${
                  active ? "font-semibold text-brand-600" : "text-gray-500"
                }`}
              >
                <Icon size={24} strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
