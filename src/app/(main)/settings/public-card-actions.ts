"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isShareKey, pickShareFields, SHARE_OPTIONS, type ShareChoice } from "@/lib/share-fields";
import type { VcardPerson } from "@/lib/vcard";

const PRIVATE_BUCKET = "card-images";
const PUBLIC_BUCKET = "public-cards";

export type PublicCardResult = { error?: string; ok?: boolean };

// 남이 짐작할 수 없는 긴 무작위 문자열 (링크 주소·사진 이름용)
const token = () => randomBytes(18).toString("base64url");

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, userId: user.id };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function removePublicImages(supabase: Supabase, paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length === 0) return;
  const { error } = await supabase.storage.from(PUBLIC_BUCKET).remove(list);
  if (error) console.error("[공개 사진 삭제 실패]", error);
}

// 공개 링크 켜기 / 내용 새로 고치기 / 링크 바꾸기
// 내 명함(원본)에서 고른 항목과 현재 명함 사진을 "복사"해서 공개용 칸에 넣는다.
export async function publishPublicCard(fieldKeys: string[], newLink = false): Promise<PublicCardResult> {
  const { supabase, userId } = await requireUser();

  const { data: me } = await supabase
    .from("people")
    .select("id, name, company, department, title, mobile, phone, fax, email, address, website")
    .eq("is_me", true)
    .maybeSingle<VcardPerson & { id: string }>();
  if (!me || me.name === "나") return { error: "먼저 내 명함을 등록해 주세요." };

  const [{ data: card }, { data: existing }] = await Promise.all([
    supabase
      .from("business_cards")
      .select("front_image_path, back_image_path")
      .eq("person_id", me.id)
      .eq("is_current", true)
      .maybeSingle<{ front_image_path: string | null; back_image_path: string | null }>(),
    supabase
      .from("public_cards")
      .select("slug, front_image, back_image")
      .maybeSingle<{ slug: string; front_image: string | null; back_image: string | null }>(),
  ]);

  const choice = Object.fromEntries(
    SHARE_OPTIONS.map((o) => [o.key, fieldKeys.filter(isShareKey).includes(o.key)]),
  ) as ShareChoice;
  const data = pickShareFields(me, choice);

  // 사진 복사 (새 무작위 이름으로)
  const uploaded: string[] = [];
  const copy = async (from: string | null | undefined, side: string) => {
    if (!from) return null;
    const { data: blob, error } = await supabase.storage.from(PRIVATE_BUCKET).download(from);
    if (error || !blob) throw error ?? new Error("사진 읽기 실패");
    const path = `${userId}/${token()}-${side}.jpg`;
    const { error: upError } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (upError) throw upError;
    uploaded.push(path);
    return path;
  };

  try {
    const [front, back] = await Promise.all([copy(card?.front_image_path, "front"), copy(card?.back_image_path, "back")]);
    const { error } = await supabase.from("public_cards").upsert({
      user_id: userId,
      slug: existing && !newLink ? existing.slug : token(),
      enabled: true,
      data,
      front_image: front,
      back_image: back,
    });
    if (error) throw error;
  } catch (e) {
    console.error("[공개 명함 저장 실패]", e);
    await removePublicImages(supabase, uploaded);
    return { error: "공개 명함을 만들지 못했어요. (DB 추가 SQL을 실행했는지 확인해 주세요)" };
  }

  // 예전 공개 사진은 지운다
  await removePublicImages(supabase, [existing?.front_image, existing?.back_image]);
  revalidatePath("/settings");
  return { ok: true };
}

// 공개 링크 끄기: 링크가 열리지 않고, 공개 사진도 지운다
export async function disablePublicCard(): Promise<PublicCardResult> {
  const { supabase, userId } = await requireUser();
  const { data: existing } = await supabase
    .from("public_cards")
    .select("front_image, back_image")
    .maybeSingle<{ front_image: string | null; back_image: string | null }>();
  if (!existing) return { ok: true };

  const { error } = await supabase
    .from("public_cards")
    .update({ enabled: false, front_image: null, back_image: null })
    .eq("user_id", userId);
  if (error) {
    console.error("[공개 명함 끄기 실패]", error);
    return { error: "끄지 못했어요. 다시 시도해 주세요." };
  }
  await removePublicImages(supabase, [existing.front_image, existing.back_image]);
  revalidatePath("/settings");
  return { ok: true };
}
