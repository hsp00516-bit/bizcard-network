import { after, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { withThumbs } from "@/lib/thumb";
import { cleanCardInfo, CARD_FIELDS, type CardInfo } from "@/lib/card";
import { suggestClassification } from "@/lib/classify";
import { syncPersonLater } from "@/lib/google/contacts";
import { DATE_RE, findOrCreateEvent } from "@/lib/meetings";

const BUCKET = "card-images";
const MAX_BYTES = 8 * 1024 * 1024;

// 저장 방식
// ""        : 먼저 중복 확인 (있으면 409로 후보를 돌려줌)
// "new"     : 새 사람으로 저장
// "merge"   : 기존 사람에 명함 이력으로 합치기 (예전 명함은 이력으로 남김)
// "overwrite": 기존 사람의 현재 명함을 새 명함으로 바꾸기 (예전 명함·사진 삭제)
// "me"      : 내 명함으로 저장 (예전 내 명함은 이력으로 남김, 중복 확인·AI 분류·구글 동기화 안 함)
type Mode = "" | "new" | "merge" | "overwrite" | "me";

type Photo = { side: "front" | "back"; file: File };
type Input = {
  info: CardInfo;
  memo: string | null;
  receivedOn?: string;
  ocrRaw: unknown;
  photos: Photo[];
};

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("로그인이 필요해요.", 401);

  const form = await request.formData();
  const parsed = parseInput(form);
  if ("error" in parsed) return fail(parsed.error, 400);
  const input = parsed;

  const mode = String(form.get("mode") ?? "") as Mode;
  if (!["", "new", "merge", "overwrite", "me"].includes(mode)) return fail("저장 방식이 올바르지 않아요.", 400);

  // 내 명함: "나" 행에 명함 이력으로 쌓는다
  if (mode === "me") {
    const meId = await findOrCreateMe(supabase);
    if (!meId) return fail("내 정보를 찾지 못했어요.", 500);
    return saveToExistingPerson(supabase, user.id, meId, { ...input, memo: null }, "merge", true);
  }

  // 1) 중복 확인
  if (mode === "") {
    const duplicates = await findDuplicates(supabase, input.info);
    if (duplicates.length > 0) {
      return NextResponse.json({ duplicates }, { status: 409 });
    }
  }

  // 2) 새 사람으로 저장 / 3) 기존 사람에 합치기·덮어쓰기
  let res: NextResponse;
  if (mode === "" || mode === "new") {
    res = await saveAsNewPerson(supabase, user.id, input);
  } else {
    const targetId = String(form.get("target_person_id") ?? "");
    if (!targetId) return fail("합칠 사람을 골라 주세요.", 400);
    res = await saveToExistingPerson(supabase, user.id, targetId, input, mode);
  }

  // 4) 여러 장 올리기에서 행사명을 적었으면 만남 기록도 함께 남긴다 (실패해도 명함 저장은 유지)
  const event = parseEvent(form);
  if (res.ok && event) {
    const { personId } = (await res.clone().json()) as { personId?: string };
    if (personId) await addEventMeeting(supabase, personId, event);
  }
  return res;
}

type EventInput = { name: string; date: string; location: string | null };

function parseEvent(form: FormData): EventInput | null {
  const name = String(form.get("event_name") ?? "").trim().slice(0, 100);
  const date = String(form.get("event_date") ?? "");
  if (!name || !DATE_RE.test(date)) return null;
  const location = String(form.get("event_location") ?? "").trim().slice(0, 100) || null;
  return { name, date, location };
}

async function addEventMeeting(supabase: SupabaseClient, personId: string, event: EventInput) {
  try {
    const eventId = await findOrCreateEvent(supabase, event.name, event.date, event.location);
    // 같은 행사 만남이 이미 있으면 또 만들지 않는다 (덮어쓰기로 다시 저장한 경우 등)
    const { count } = await supabase
      .from("meetings")
      .select("id", { count: "exact", head: true })
      .eq("person_id", personId)
      .eq("event_id", eventId);
    if (count) return;
    const { error } = await supabase
      .from("meetings")
      .insert({ person_id: personId, event_id: eventId, met_on: event.date, location: event.location });
    if (error) throw error;
  } catch (e) {
    console.error("[행사 만남 기록 실패]", e);
  }
}

// ── 입력값 정리 ─────────────────────────────────────────────
function parseInput(form: FormData): Input | { error: string } {
  let info: CardInfo;
  try {
    info = cleanCardInfo(JSON.parse(String(form.get("info") ?? "{}")));
  } catch {
    return { error: "입력값을 읽을 수 없어요." };
  }
  if (!info.name) return { error: "이름을 입력해 주세요." };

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

  const photos: Photo[] = [];
  for (const side of ["front", "back"] as const) {
    const file = form.get(side);
    if (!(file instanceof File) || file.size === 0) continue;
    if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
      return { error: "사진 파일이 올바르지 않아요." };
    }
    photos.push({ side, file });
  }

  return { info, memo, receivedOn, ocrRaw, photos };
}

// 빈 칸은 DB에 null로 저장
function toDbFields(info: CardInfo) {
  return Object.fromEntries(CARD_FIELDS.map((f) => [f.key, info[f.key] || null])) as Record<
    keyof CardInfo,
    string | null
  >;
}

// ── 중복 찾기: 같은 휴대폰번호 또는 같은 이메일 ───────────────
async function findDuplicates(supabase: SupabaseClient, info: CardInfo) {
  const conditions: string[] = [];
  // 값에 . @ - 같은 글자가 있어서 큰따옴표로 감싼다
  if (info.mobile) conditions.push(`mobile.eq."${info.mobile.replace(/"/g, "")}"`);
  if (info.email) conditions.push(`email.eq."${info.email.replace(/"/g, "")}"`);
  if (conditions.length === 0) return [];

  const { data, error } = await supabase
    .from("people")
    .select("id, name, company, title, mobile, email")
    .eq("is_me", false)
    .or(conditions.join(","))
    .order("updated_at", { ascending: false })
    .limit(5);
  if (error) {
    console.error("[중복 확인 실패]", error);
    return [];
  }

  return (data ?? []).map((p) => ({
    ...p,
    matched: [
      ...(info.mobile && p.mobile === info.mobile ? ["mobile"] : []),
      ...(info.email && p.email?.toLowerCase() === info.email ? ["email"] : []),
    ],
  }));
}

// ── 사진 올리기 / 지우기 ──────────────────────────────────
async function uploadPhotos(
  supabase: SupabaseClient,
  userId: string,
  cardId: string,
  photos: Photo[],
  uploaded: string[],
) {
  const paths: Record<string, string> = {};
  for (const { side, file } of photos) {
    // 덮어쓰기 때 같은 경로와 겹치지 않도록 명함 ID 폴더를 쓴다
    const path = `${userId}/${cardId}/${side}.jpg`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    uploaded.push(path);
    paths[`${side}_image_path`] = path;
  }
  if (Object.keys(paths).length > 0) {
    const { error } = await supabase.from("business_cards").update(paths).eq("id", cardId);
    if (error) throw error;
  }
}

async function removePhotos(supabase: SupabaseClient, paths: (string | null)[]) {
  const list = withThumbs(paths);
  if (list.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(list);
  if (error) console.error("[사진 삭제 실패]", error);
}

// ── 새 사람으로 저장 ──────────────────────────────────────
async function saveAsNewPerson(supabase: SupabaseClient, userId: string, input: Input) {
  const fields = toDbFields(input.info);

  const { data: person, error: personError } = await supabase
    .from("people")
    .insert({ ...fields, memo: input.memo })
    .select("id")
    .single();
  if (personError || !person) {
    console.error("[저장 실패: 사람]", personError);
    return fail("저장하지 못했어요. 다시 시도해 주세요.", 500);
  }

  const uploaded: string[] = [];
  try {
    const { data: card, error: cardError } = await supabase
      .from("business_cards")
      .insert({
        person_id: person.id,
        ...fields,
        ocr_raw: input.ocrRaw,
        is_current: true,
        ...(input.receivedOn ? { received_on: input.receivedOn } : {}),
      })
      .select("id")
      .single();
    if (cardError || !card) throw cardError ?? new Error("명함 기록 실패");

    await uploadPhotos(supabase, userId, card.id, input.photos, uploaded);
    suggestLater(supabase, person.id);
    syncPersonLater(supabase, person.id);
    return NextResponse.json({ personId: person.id });
  } catch (e) {
    console.error("[저장 실패: 되돌리는 중]", e);
    await removePhotos(supabase, uploaded);
    // 사람을 지우면 그 사람의 명함 기록도 함께 지워진다 (on delete cascade)
    await supabase.from("people").delete().eq("id", person.id);
    return fail("저장하지 못했어요. 다시 시도해 주세요.", 500);
  }
}

// ── 기존 사람에 합치기 / 덮어쓰기 ──────────────────────────
async function saveToExistingPerson(
  supabase: SupabaseClient,
  userId: string,
  personId: string,
  input: Input,
  mode: "merge" | "overwrite",
  isMe = false,
) {
  const { data: person } = await supabase
    .from("people")
    .select("id, mobile, memo")
    .eq("id", personId)
    .eq("is_me", isMe)
    .maybeSingle();
  if (!person) return fail("합칠 사람을 찾을 수 없어요.", 404);

  const { data: oldCard } = await supabase
    .from("business_cards")
    .select("id, front_image_path, back_image_path")
    .eq("person_id", personId)
    .eq("is_current", true)
    .maybeSingle();

  const fields = toDbFields(input.info);
  const uploaded: string[] = [];
  let newCardId: string | null = null;

  try {
    // 1) 예전 현재 명함 → 이력으로 (현재 명함은 한 사람당 1장만 가능)
    if (oldCard) {
      const { error } = await supabase
        .from("business_cards")
        .update({ is_current: false })
        .eq("id", oldCard.id);
      if (error) throw error;
    }

    // 2) 새 명함 = 현재 명함
    const { data: card, error: cardError } = await supabase
      .from("business_cards")
      .insert({
        person_id: personId,
        ...fields,
        ocr_raw: input.ocrRaw,
        is_current: true,
        ...(input.receivedOn ? { received_on: input.receivedOn } : {}),
      })
      .select("id")
      .single();
    if (cardError || !card) throw cardError ?? new Error("명함 기록 실패");
    newCardId = card.id;

    // 3) 사진
    await uploadPhotos(supabase, userId, card.id, input.photos, uploaded);

    // 4) 사람 정보를 새 명함 기준으로 (휴대폰이 비었으면 기존 번호 유지, 메모는 이어 붙이기)
    const memo = [person.memo, input.memo].filter(Boolean).join("\n\n") || null;
    const { error: personError } = await supabase
      .from("people")
      .update({ ...fields, mobile: fields.mobile ?? person.mobile, memo })
      .eq("id", personId);
    if (personError) throw personError;
  } catch (e) {
    console.error("[저장 실패: 되돌리는 중]", e);
    await removePhotos(supabase, uploaded);
    if (newCardId) await supabase.from("business_cards").delete().eq("id", newCardId);
    if (oldCard) {
      await supabase.from("business_cards").update({ is_current: true }).eq("id", oldCard.id);
    }
    return fail("저장하지 못했어요. 다시 시도해 주세요.", 500);
  }

  // 5) 덮어쓰기: 예전 명함과 사진 삭제 (새 명함 저장이 모두 끝난 뒤에)
  if (mode === "overwrite" && oldCard) {
    const { error } = await supabase.from("business_cards").delete().eq("id", oldCard.id);
    if (error) console.error("[예전 명함 삭제 실패]", error);
    else await removePhotos(supabase, [oldCard.front_image_path, oldCard.back_image_path]);
  }

  if (!isMe) {
    suggestLater(supabase, personId);
    syncPersonLater(supabase, personId);
  }
  return NextResponse.json({ personId });
}

// "나" 행 찾기 (처음 DB를 만들 때 넣어 두었지만, 없으면 새로 만든다)
async function findOrCreateMe(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase.from("people").select("id").eq("is_me", true).maybeSingle();
  if (data) return data.id as string;
  const { data: created, error } = await supabase
    .from("people")
    .insert({ is_me: true, name: "나" })
    .select("id")
    .single();
  if (error) console.error("[나 만들기 실패]", error);
  return (created?.id as string | undefined) ?? null;
}

// 저장 응답을 먼저 보내고, 그 뒤에 AI 분류 제안을 만들어 둔다 (실패해도 저장에는 영향 없음)
function suggestLater(supabase: SupabaseClient, personId: string) {
  after(async () => {
    try {
      await suggestClassification(supabase, personId);
    } catch (e) {
      console.error("[AI 분류 제안 실패]", e);
    }
  });
}
