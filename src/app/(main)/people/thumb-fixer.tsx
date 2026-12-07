"use client";

import { useEffect } from "react";

const MAX_SIDE = 360;

// 썸네일이 아직 없는 명함은 원본 사진을 받아 브라우저에서 작게 줄여 저장해 둔다.
// (화면에는 이미 원본이 보이고 있으니, 다음에 열 때부터 가벼운 썸네일을 쓴다)
export function ThumbFixer({ items }: { items: { cardId: string; url: string }[] }) {
  const key = items.map((i) => i.cardId).join(",");
  useEffect(() => {
    if (items.length === 0) return;
    let stopped = false;
    (async () => {
      for (const { cardId, url } of items) {
        if (stopped) return;
        try {
          const blob = await shrink(url);
          const form = new FormData();
          form.append("image", blob, "thumb.jpg");
          await fetch(`/api/cards/${cardId}/thumb`, { method: "POST", body: form });
        } catch (e) {
          console.warn("[썸네일 만들기 실패]", e);
        }
      }
    })();
    return () => {
      stopped = true;
    };
    // 같은 명함 목록이면 다시 하지 않음 (화면을 새로 그려도 한 번만)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

async function shrink(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`사진을 받지 못했어요 (${res.status})`);
  const bitmap = await createImageBitmap(await res.blob());
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("사진을 처리할 수 없어요.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("사진을 줄이지 못했어요."))), "image/jpeg", 0.8),
  );
}
