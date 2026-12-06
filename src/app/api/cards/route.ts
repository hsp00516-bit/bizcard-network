import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cleanCardInfo, CARD_FIELDS } from "@/lib/card";

const BUCKET = "card-images";
const MAX_BYTES = 8 * 1024 * 1024;

// 확인 화면에서 고친 명함을 저장한다.
// 1) 사람 등록 → 2) 명함 기록 → 3) 사진 올리기 → 4) 명함에 사진 위치 기록
// 중간에 실패하면 앞에서 만든 것을 지워서 반쪽짜리 데이터가 남지 않게 한다.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  }

  const form = await request.formData();

  // 입력값 정리
  let info;
  try {
    info = cleanCardInfo(JSON.parse(String(form.get("info") ?? "{}")));
  } catch {
    return NextResponse.json({ error: "입력값을 읽을 수 없어요." }, { status: 400 });
  }
  if (!info.name) {
    return NextResponse.json({ error: "이름을 입력해 주세요." }, { status: 400 });
  }

  const memo = String(form.get("memo") ?? "").trim() || null;
  const receivedOnRaw = String(form.get("received_on") ?? "");
  const receivedOn = /^\d{4}-\d{2}-\d{2}$/.test(receivedOnRaw) ? receivedOnRaw : undefined;

  let ocrRaw: unknown = null;
  const ocrRawText = form.get("ocr_raw");
  if (typeof ocrRawText === "string" && ocrRawText) {
    try {
      ocrRaw = JSON.parse(ocrRawText);
    } catch {
      ocrRaw = null;
    }
  }

  const files: { side: "front" | "back"; file: File }[] = [];
  for (const side of ["front", "back"] as const) {
    const file = form.get(side);
    if (!(file instanceof File) || file.size === 0) continue;
    if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "사진 파일이 올바르지 않아요." }, { status: 400 });
    }
    files.push({ side, file });
  }

  // 빈 칸은 DB에 null로 저장
  const fields = Object.fromEntries(CARD_FIELDS.map((f) => [f.key, info[f.key] || null]));

  // 1) 사람 등록
  const { data: person, error: personError } = await supabase
    .from("people")
    .insert({ ...fields, memo })
    .select("id")
    .single();
  if (personError || !person) {
    console.error("[저장 실패: 사람]", personError);
    return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });
  }

  const uploaded: string[] = [];
  try {
    // 2) 명함 기록 (현재 명함)
    const { data: card, error: cardError } = await supabase
      .from("business_cards")
      .insert({
        person_id: person.id,
        ...fields,
        ocr_raw: ocrRaw,
        is_current: true,
        ...(receivedOn ? { received_on: receivedOn } : {}),
      })
      .select("id")
      .single();
    if (cardError || !card) throw cardError ?? new Error("명함 기록 실패");

    // 3) 사진 올리기: card-images/{내 ID}/{명함 ID}/front.jpg
    const paths: Record<string, string> = {};
    for (const { side, file } of files) {
      const path = `${user.id}/${card.id}/${side}.jpg`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      uploaded.push(path);
      paths[`${side}_image_path`] = path;
    }

    // 4) 명함에 사진 위치 기록
    if (uploaded.length > 0) {
      const { error } = await supabase.from("business_cards").update(paths).eq("id", card.id);
      if (error) throw error;
    }

    return NextResponse.json({ personId: person.id });
  } catch (e) {
    console.error("[저장 실패: 되돌리는 중]", e);
    if (uploaded.length > 0) await supabase.storage.from(BUCKET).remove(uploaded);
    // 사람을 지우면 그 사람의 명함 기록도 함께 지워진다 (on delete cascade)
    await supabase.from("people").delete().eq("id", person.id);
    return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });
  }
}
