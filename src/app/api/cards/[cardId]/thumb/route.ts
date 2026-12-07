import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { thumbPathOf } from "@/lib/thumb";

const BUCKET = "card-images";
const MAX_BYTES = 300 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 명함첩 목록에서 썸네일이 없는 명함을 발견하면, 브라우저가 줄인 사진을 여기로 보낸다
export async function POST(request: Request, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;
  if (!UUID.test(cardId)) return NextResponse.json({ error: "잘못된 명함이에요." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("image");
  if (!(file instanceof File) || file.type !== "image/jpeg" || file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "사진 파일이 올바르지 않아요." }, { status: 400 });
  }

  // 내 명함인지 확인 (RLS로 남의 것은 안 보임)
  const { data: card } = await supabase
    .from("business_cards")
    .select("front_image_path")
    .eq("id", cardId)
    .maybeSingle<{ front_image_path: string | null }>();
  if (!card?.front_image_path) return NextResponse.json({ error: "명함을 찾을 수 없어요." }, { status: 404 });

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(thumbPathOf(card.front_image_path), file, { contentType: "image/jpeg", upsert: true });
  if (error) {
    console.error("[썸네일 올리기 실패]", error);
    return NextResponse.json({ error: "썸네일을 올리지 못했어요." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
