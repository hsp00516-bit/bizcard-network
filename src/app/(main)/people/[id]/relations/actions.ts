"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RelationState = { error?: string } | undefined;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}

/**
 * 관계를 저장할 때 두 사람 순서 정하기
 * - 방향 있는 관계(소개해 준 사람): a = 화살표 앞(소개한 사람), b = 뒤
 * - 방향 없는 관계: 같은 쌍이 두 번 저장되지 않게 id 작은 쪽을 a로
 */
function orderPair(thisId: string, otherId: string, directed: boolean, forward: boolean) {
  if (directed) return forward ? [thisId, otherId] : [otherId, thisId];
  return thisId < otherId ? [thisId, otherId] : [otherId, thisId];
}

// ── 관계 추가·수정 (relId가 없으면 추가) ──────────────────────
export async function saveRelation(
  personId: string,
  relId: string | null,
  _prev: RelationState,
  formData: FormData,
): Promise<RelationState> {
  const otherId = String(formData.get("other_id") ?? "");
  const typeId = String(formData.get("type_id") ?? "");
  const forward = formData.get("direction") !== "backward";
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500) || null;
  if (!UUID.test(personId) || (relId && !UUID.test(relId))) return { error: "잘못된 요청이에요." };
  if (!UUID.test(otherId)) return { error: "연결할 사람을 골라 주세요." };
  if (otherId === personId) return { error: "같은 사람끼리는 연결할 수 없어요." };
  if (!UUID.test(typeId)) return { error: "관계 유형을 골라 주세요." };

  const supabase = await requireUser();

  const [{ data: type }, { data: people }] = await Promise.all([
    supabase.from("relationship_types").select("is_directed").eq("id", typeId).maybeSingle<{ is_directed: boolean }>(),
    supabase.from("people").select("id").in("id", [personId, otherId]).eq("is_me", false),
  ]);
  if (!type) return { error: "관계 유형을 찾을 수 없어요." };
  if ((people ?? []).length !== 2) return { error: "사람을 찾을 수 없어요." };

  const [a, b] = orderPair(personId, otherId, type.is_directed, forward);
  const row = {
    person_a_id: a,
    person_b_id: b,
    relationship_type_id: typeId,
    notes,
    status: "confirmed",
  };

  if (relId) {
    const { error } = await supabase.from("relationships").update(row).eq("id", relId);
    if (error) return { error: error.code === "23505" ? "이미 같은 관계가 있어요." : "저장하지 못했어요." };
  } else {
    // 같은 관계가 제안·무시 상태로 이미 있으면 그걸 확정으로 바꾼다
    const { data: existing } = await supabase
      .from("relationships")
      .select("id, status")
      .eq("person_a_id", a)
      .eq("person_b_id", b)
      .eq("relationship_type_id", typeId)
      .maybeSingle<{ id: string; status: string }>();
    if (existing?.status === "confirmed") return { error: "이미 같은 관계가 있어요." };
    const { error } = existing
      ? await supabase.from("relationships").update(row).eq("id", existing.id)
      : await supabase.from("relationships").insert({ ...row, source: "manual" });
    if (error) {
      console.error("[관계 저장 실패]", error);
      return { error: error.code === "23505" ? "이미 같은 관계가 있어요." : "저장하지 못했어요." };
    }
  }

  revalidatePath("/people", "layout");
  redirect(`/people/${personId}?tab=relations`);
}

// ── 관계 삭제 ──────────────────────────────────────────
export async function deleteRelation(personId: string, relId: string): Promise<RelationState> {
  if (!UUID.test(personId) || !UUID.test(relId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("relationships")
    .delete()
    .eq("id", relId)
    .or(`person_a_id.eq.${personId},person_b_id.eq.${personId}`)
    .select("id");
  if (error || !data?.length) {
    console.error("[관계 삭제 실패]", error);
    return { error: "삭제하지 못했어요." };
  }
  revalidatePath("/people", "layout");
  redirect(`/people/${personId}?tab=relations`);
}

// ── "함께 만남" 제안: 연결 / 무시 ─────────────────────────────
async function togetherTypeId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase
    .from("relationship_types")
    .select("id")
    .eq("name", "함께 만남")
    .maybeSingle<{ id: string }>();
  return data?.id ?? null;
}

const pair = (x: string, y: string) => (x < y ? [x, y] : [y, x]);

// 같은 행사에서 만난 사람(들)과 "함께 만남"으로 연결 (status: confirmed 또는 dismissed)
async function saveTogether(
  personId: string,
  otherIds: string[],
  eventLabel: string,
  status: "confirmed" | "dismissed",
): Promise<{ error?: string }> {
  const ids = [...new Set(otherIds)].filter((o) => UUID.test(o) && o !== personId);
  if (!UUID.test(personId) || ids.length === 0) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();
  const typeId = await togetherTypeId(supabase);
  if (!typeId) return { error: "설정 › 관계 유형에 '함께 만남'이 없어요. 이름을 '함께 만남'으로 되돌려 주세요." };

  const rows = ids.map((o) => {
    const [a, b] = pair(personId, o);
    return {
      person_a_id: a,
      person_b_id: b,
      relationship_type_id: typeId,
      source: "same_event",
      status,
      notes: eventLabel.slice(0, 200) || null,
    };
  });
  // 이미 같은 줄이 있으면 상태만 바꿈
  const { error } = await supabase
    .from("relationships")
    .upsert(rows, { onConflict: "person_a_id,person_b_id,relationship_type_id" });
  if (error) {
    console.error("[함께 만남 저장 실패]", error);
    return { error: "저장하지 못했어요. 다시 시도해 주세요." };
  }
  revalidatePath("/people", "layout");
  return {};
}

export async function connectTogether(personId: string, otherIds: string[], eventLabel: string) {
  return saveTogether(personId, otherIds, eventLabel, "confirmed");
}

export async function dismissTogether(personId: string, otherId: string, eventLabel: string) {
  return saveTogether(personId, [otherId], eventLabel, "dismissed");
}
