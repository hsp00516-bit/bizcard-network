"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { withThumbs } from "@/lib/thumb";
import { CARD_FIELDS, cleanCardInfo } from "@/lib/card";
import { syncPersonLater, unlabelLater } from "@/lib/google/contacts";

const BUCKET = "card-images";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EditState = { error?: string } | undefined;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}

async function removePhotos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  paths: (string | null)[],
) {
  const list = withThumbs(paths);
  if (list.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(list);
  if (error) console.error("[사진 삭제 실패]", error);
}

// ── 사람 정보 수정 (명함 기록은 받은 그대로 둔다) ──────────────
export async function updatePerson(
  personId: string,
  _prev: EditState,
  formData: FormData,
): Promise<EditState> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  const info = cleanCardInfo(
    Object.fromEntries(CARD_FIELDS.map((f) => [f.key, String(formData.get(f.key) ?? "")])),
  );
  if (!info.name) return { error: "이름을 입력해 주세요." };
  const memo = String(formData.get("memo") ?? "").trim() || null;

  const fields = Object.fromEntries(CARD_FIELDS.map((f) => [f.key, info[f.key] || null]));
  const { data, error } = await supabase
    .from("people")
    .update({ ...fields, memo })
    .eq("id", personId)
    .eq("is_me", false)
    .select("id");
  if (error || !data?.length) {
    console.error("[수정 실패]", error);
    return { error: "저장하지 못했어요. 다시 시도해 주세요." };
  }

  syncPersonLater(supabase, personId);
  revalidatePath("/people", "layout");
  redirect(`/people/${personId}`);
}

// ── 사람 삭제 (명함 기록·사진까지) ───────────────────────────
export async function deletePerson(personId: string): Promise<EditState> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  // 지울 사진 목록과 구글 연락처 짝을 먼저 챙겨 둔다
  const [{ data: cards }, { data: before }] = await Promise.all([
    supabase.from("business_cards").select("front_image_path, back_image_path").eq("person_id", personId),
    supabase.from("people").select("google_resource_name").eq("id", personId).maybeSingle(),
  ]);

  // 사람을 지우면 명함 기록·만남·관계도 DB가 함께 지운다 (on delete cascade)
  const { data, error } = await supabase
    .from("people")
    .delete()
    .eq("id", personId)
    .eq("is_me", false)
    .select("id");
  if (error || !data?.length) {
    console.error("[삭제 실패]", error);
    return { error: "삭제하지 못했어요. 다시 시도해 주세요." };
  }

  await removePhotos(
    supabase,
    (cards ?? []).flatMap((c) => [c.front_image_path, c.back_image_path]),
  );

  unlabelLater(supabase, (before?.google_resource_name as string | null) ?? null);
  revalidatePath("/people", "layout");
  redirect("/people");
}

// ── 예전 명함 1장 지우기 (현재 명함은 못 지움) ──────────────────
export async function deleteOldCard(personId: string, cardId: string): Promise<EditState> {
  if (!UUID.test(personId) || !UUID.test(cardId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  const { data, error } = await supabase
    .from("business_cards")
    .delete()
    .eq("id", cardId)
    .eq("person_id", personId)
    .eq("is_current", false)
    .select("front_image_path, back_image_path");
  if (error || !data?.length) {
    console.error("[명함 삭제 실패]", error);
    return { error: "삭제하지 못했어요. 다시 시도해 주세요." };
  }

  await removePhotos(supabase, [data[0].front_image_path, data[0].back_image_path]);
  revalidatePath("/people", "layout");
  return undefined;
}

// ── 즐겨찾기 켜기/끄기 ──────────────────────────────────────
export async function setFavorite(personId: string, favorite: boolean): Promise<EditState> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();
  const { error } = await supabase
    .from("people")
    .update({ is_favorite: favorite })
    .eq("id", personId)
    .eq("is_me", false);
  if (error) {
    console.error("[즐겨찾기 실패]", error);
    return { error: "저장하지 못했어요." };
  }
  revalidatePath("/people", "layout");
  return undefined;
}
