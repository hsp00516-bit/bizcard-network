// 브라우저에서 서버(/api/ocr)로 명함 사진을 보내 글자를 읽어 온다
import type { CardCrop, CardInfo } from "@/lib/card";

export type OcrResult = {
  info: CardInfo;
  raw: unknown;
  crop: { front: CardCrop | null; back: CardCrop | null };
};

export async function requestOcr(front: Blob, back?: Blob | null): Promise<OcrResult> {
  const form = new FormData();
  form.append("front", front, "front.jpg");
  if (back) form.append("back", back, "back.jpg");

  const res = await fetch("/api/ocr", { method: "POST", body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.info) {
    throw new Error(data?.error ?? "글자를 읽지 못했어요.");
  }
  return {
    info: data.info as CardInfo,
    raw: data.raw ?? null,
    crop: { front: data.crop?.front ?? null, back: data.crop?.back ?? null },
  };
}
