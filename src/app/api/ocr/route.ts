import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractCardInfo, type ImageInput } from "@/lib/gemini";

const MAX_BYTES = 8 * 1024 * 1024; // 사진 한 장 최대 8MB

// 명함 사진(앞면 필수, 뒷면 선택)을 받아 Gemini로 글자를 읽어 돌려준다.
// 아직 저장하지 않는다.
export async function POST(request: Request) {
  // 로그인한 나만 쓸 수 있다
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  }

  const form = await request.formData();
  const images: ImageInput[] = [];

  for (const [field, side] of [
    ["front", "앞면"],
    ["back", "뒷면"],
  ] as const) {
    const file = form.get(field);
    if (!(file instanceof File) || file.size === 0) continue;
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: `${side}이 사진 파일이 아니에요.` }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: `${side} 사진이 너무 커요.` }, { status: 400 });
    }
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    images.push({ mimeType: file.type, base64, side });
  }

  if (!images.some((i) => i.side === "앞면")) {
    return NextResponse.json({ error: "앞면 사진을 골라 주세요." }, { status: 400 });
  }

  try {
    const result = await extractCardInfo(images);
    return NextResponse.json(result);
  } catch (e) {
    console.error("[OCR 실패]", e);
    return NextResponse.json(
      { error: "글자를 읽지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 502 },
    );
  }
}
