"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { setFavorite } from "./actions";

// 사람 상세의 ☆ 버튼: 누르면 바로 바뀌고, 저장은 뒤에서
export function FavoriteButton({ personId, initial }: { personId: string; initial: boolean }) {
  const [, startTransition] = useTransition();
  const [on, setOn] = useOptimistic(initial);

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "즐겨찾기 빼기" : "즐겨찾기에 넣기"}
      onClick={() =>
        startTransition(async () => {
          setOn(!on);
          await setFavorite(personId, !on);
        })
      }
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-gray-100"
    >
      <Star size={22} className={on ? "fill-amber-400 text-amber-400" : "text-gray-300"} />
    </button>
  );
}
