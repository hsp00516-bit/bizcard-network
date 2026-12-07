import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "card-images";

// 사진 ZIP용: 모든 명함 사진의 파일 이름 + 1시간짜리 임시 주소 목록 (로그인한 본인만)
// 사진을 묶는 일은 브라우저가 한다 (서버 응답 크기 제한을 피하려고)
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const { data, error } = await supabase
    .from("business_cards")
    .select("front_image_path, back_image_path, received_on, company, people(name, is_me)");
  if (error) {
    console.error("[사진 목록 실패]", error);
    return NextResponse.json({ error: "사진 목록을 만들지 못했어요." }, { status: 500 });
  }

  type Row = {
    front_image_path: string | null;
    back_image_path: string | null;
    received_on: string;
    company: string | null;
    people: { name: string; is_me: boolean } | null;
  };
  const safe = (v: string) => v.replace(/[\/:*?"<>|\s]+/g, "_").slice(0, 40);
  const used = new Set<string>();
  const items: { path: string; file: string }[] = [];
  for (const r of (data ?? []) as unknown as Row[]) {
    const who = r.people?.is_me ? "내명함" : safe(r.people?.name ?? "이름없음");
    for (const [path, side] of [
      [r.front_image_path, "앞면"],
      [r.back_image_path, "뒷면"],
    ] as const) {
      if (!path) continue;
      const base = [who, r.company && safe(r.company), r.received_on, side].filter(Boolean).join("_");
      let file = `${base}.jpg`;
      for (let i = 2; used.has(file); i++) file = `${base}_${i}.jpg`;
      used.add(file);
      items.push({ path, file });
    }
  }
  if (items.length === 0) return NextResponse.json({ photos: [] });

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(items.map((i) => i.path), 60 * 60);
  if (signError) {
    console.error("[사진 주소 실패]", signError);
    return NextResponse.json({ error: "사진 주소를 만들지 못했어요." }, { status: 500 });
  }
  const urlOf = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  return NextResponse.json({
    photos: items.filter((i) => urlOf.has(i.path)).map((i) => ({ file: i.file, url: urlOf.get(i.path)! })),
  });
}
