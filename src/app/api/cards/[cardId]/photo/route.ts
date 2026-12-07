import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { withThumbs } from "@/lib/thumb";

const BUCKET = "card-images";
const MAX_BYTES = 8 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 이미 저장된 명함의 사진(앞면 또는 뒷면)을 고친 사진으로 바꾼다 (돌리기·자르기 후)
export async function POST(request: Request, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;
  if (!UUID.test(cardId)) return NextResponse.json({ error: "잘못된 명함이에요." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const form = await request.formData();
  const side = form.get("side");
  const file = form.get("image");
  if (side !== "front" && side !== "back") {
    return NextResponse.json({ error: "앞면·뒷면 정보가 없어요." }, { status: 400 });
  }
  if (!(file instanceof File) || !file.type.startsWith("image/") || file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "사진 파일이 올바르지 않아요." }, { status: 400 });
  }

  // 내 명함인지 확인 (RLS로 남의 것은 안 보임)
  const { data: card } = await supabase
    .from("business_cards")
    .select("id, person_id, front_image_path, back_image_path")
    .eq("id", cardId)
    .maybeSingle<{ id: string; person_id: string; front_image_path: string | null; back_image_path: string | null }>();
  if (!card) return NextResponse.json({ error: "명함을 찾을 수 없어요." }, { status: 404 });

  const column = side === "front" ? "front_image_path" : "back_image_path";
  const oldPath = card[column];
  if (!oldPath) return NextResponse.json({ error: "바꿀 사진이 없어요." }, { status: 400 });

  // 새 이름으로 올리고 → 명함 정보를 새 사진으로 바꾸고 → 예전 사진 삭제 (중간에 실패해도 사진이 사라지지 않게)
  const newPath = `${user.id}/${card.id}/${side}-${Date.now()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(newPath, file, { contentType: file.type, upsert: false });
  if (uploadError) {
    console.error("[사진 올리기 실패]", uploadError);
    return NextResponse.json({ error: "사진을 올리지 못했어요." }, { status: 500 });
  }

  const { error: updateError } = await supabase
    .from("business_cards")
    .update({ [column]: newPath })
    .eq("id", card.id);
  if (updateError) {
    await supabase.storage.from(BUCKET).remove([newPath]);
    console.error("[명함 사진 경로 저장 실패]", updateError);
    return NextResponse.json({ error: "사진을 저장하지 못했어요." }, { status: 500 });
  }

  const { error: removeError } = await supabase.storage.from(BUCKET).remove(withThumbs([oldPath]));
  if (removeError) console.error("[예전 사진 삭제 실패]", removeError);

  revalidatePath("/people", "layout");
  revalidatePath("/settings");
  return NextResponse.json({ ok: true });
}
