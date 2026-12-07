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

// ── 이 사람이 속한 그룹 정하기 (고른 그룹으로 통째로 바꿈) ─────────
export async function setPersonGroups(personId: string, groupIds: string[]): Promise<EditState> {
  if (!UUID.test(personId) || !groupIds.every((g) => UUID.test(g))) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  const { data: current, error: readError } = await supabase
    .from("person_groups")
    .select("group_id")
    .eq("person_id", personId);
  if (readError) {
    console.error("[그룹 읽기 실패]", readError);
    return { error: "저장하지 못했어요." };
  }
  const now = new Set((current ?? []).map((r) => r.group_id as string));
  const want = new Set(groupIds);
  const toAdd = [...want].filter((g) => !now.has(g));
  const toRemove = [...now].filter((g) => !want.has(g));

  if (toAdd.length) {
    const { error } = await supabase
      .from("person_groups")
      .insert(toAdd.map((group_id) => ({ person_id: personId, group_id })));
    if (error) {
      console.error("[그룹 넣기 실패]", error);
      return { error: "저장하지 못했어요." };
    }
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("person_groups")
      .delete()
      .eq("person_id", personId)
      .in("group_id", toRemove);
    if (error) {
      console.error("[그룹 빼기 실패]", error);
      return { error: "저장하지 못했어요." };
    }
  }
  revalidatePath("/people", "layout");
  return undefined;
}

// ── 다음 연락 날짜 정하기 / 지우기(완료) ──────────────────────
export async function setFollowUp(personId: string, date: string | null, note?: string | null): Promise<EditState> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "날짜가 올바르지 않아요." };
  const supabase = await requireUser();
  const update: Record<string, string | null> = { follow_up_on: date };
  if (date === null) update.follow_up_note = null;
  else if (note !== undefined) update.follow_up_note = note?.trim().slice(0, 200) || null;
  const { error } = await supabase.from("people").update(update).eq("id", personId).eq("is_me", false);
  if (error) {
    console.error("[다음 연락 저장 실패]", error);
    return { error: "저장하지 못했어요." };
  }
  revalidatePath("/", "layout"); // 하단 메뉴 숫자 배지까지 새로
  return undefined;
}
