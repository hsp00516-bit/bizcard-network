"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { suggestClassification, type AiSuggestion } from "@/lib/classify";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClassifyState = { error?: string } | undefined;

// ── 분류 저장: 조직 유형 1개, 역할 1개, 전문 분야 여러 개 ──────────
export async function saveClassification(
  personId: string,
  _prev: ClassifyState,
  formData: FormData,
): Promise<ClassifyState> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgTypeId = String(formData.get("org_type_id") ?? "");
  const roleId = String(formData.get("role_id") ?? "");
  const expertiseIds = [...new Set(formData.getAll("expertise_id").map(String))].filter((v) => UUID.test(v));
  if ((orgTypeId && !UUID.test(orgTypeId)) || (roleId && !UUID.test(roleId))) {
    return { error: "잘못된 요청이에요." };
  }

  const { data, error } = await supabase
    .from("people")
    .update({ org_type_id: orgTypeId || null, role_id: roleId || null, ai_suggestion: null })
    .eq("id", personId)
    .eq("is_me", false)
    .select("id");
  if (error || !data?.length) {
    console.error("[분류 저장 실패]", error);
    return { error: "저장하지 못했어요. 다시 시도해 주세요." };
  }

  // 전문 분야: 빠진 것은 지우고, 새로 고른 것만 추가 (이미 있던 것은 그대로)
  const { data: existing } = await supabase
    .from("person_expertise")
    .select("expertise_id")
    .eq("person_id", personId);
  const had = new Set((existing ?? []).map((r) => r.expertise_id as string));
  const removed = [...had].filter((id) => !expertiseIds.includes(id));
  const added = expertiseIds.filter((id) => !had.has(id));

  if (removed.length) {
    const { error: e } = await supabase
      .from("person_expertise")
      .delete()
      .eq("person_id", personId)
      .in("expertise_id", removed);
    if (e) {
      console.error("[전문 분야 삭제 실패]", e);
      return { error: "전문 분야를 저장하지 못했어요." };
    }
  }
  if (added.length) {
    const { error: e } = await supabase
      .from("person_expertise")
      .insert(added.map((id) => ({ person_id: personId, expertise_id: id, source: "manual" })));
    if (e) {
      console.error("[전문 분야 추가 실패]", e);
      return { error: "전문 분야를 저장하지 못했어요." };
    }
  }

  revalidatePath("/people", "layout");
  redirect(`/people/${personId}`);
}

// ── AI 분류 제안: 받기 / 적용 / 무시 ─────────────────────────
async function requireSupabase() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}

export async function requestSuggestion(personId: string): Promise<{ error?: string; message?: string }> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireSupabase();
  try {
    const s = await suggestClassification(supabase, personId);
    revalidatePath(`/people/${personId}`);
    return s ? {} : { message: "더 제안할 분류가 없어요. (정보가 부족하거나 이미 분류돼 있어요)" };
  } catch (e) {
    console.error("[AI 분류 제안 실패]", e);
    return { error: "AI가 지금 바빠요. 잠시 후 다시 해 주세요." };
  }
}

export async function applySuggestion(personId: string): Promise<{ error?: string }> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireSupabase();

  const { data: person } = await supabase
    .from("people")
    .select("ai_suggestion")
    .eq("id", personId)
    .maybeSingle<{ ai_suggestion: AiSuggestion | null }>();
  const s = person?.ai_suggestion;
  if (!s) return { error: "적용할 제안이 없어요." };

  // 제안에 값이 있는 항목만 바꾼다 (비어 있는 항목은 지금 분류 유지)
  const { error } = await supabase
    .from("people")
    .update({
      ...(s.org_type_id ? { org_type_id: s.org_type_id } : {}),
      ...(s.role_id ? { role_id: s.role_id } : {}),
      ai_suggestion: null,
    })
    .eq("id", personId);
  if (error) {
    console.error("[제안 적용 실패]", error);
    return { error: "적용하지 못했어요. 다시 시도해 주세요." };
  }

  if (s.expertise_ids.length) {
    const { data: existing } = await supabase
      .from("person_expertise")
      .select("expertise_id")
      .eq("person_id", personId);
    const had = new Set((existing ?? []).map((r) => r.expertise_id as string));
    const added = s.expertise_ids.filter((id) => UUID.test(id) && !had.has(id));
    if (added.length) {
      const { error: e } = await supabase
        .from("person_expertise")
        .insert(added.map((id) => ({ person_id: personId, expertise_id: id, source: "ai" })));
      if (e) console.error("[전문 분야 추가 실패]", e);
    }
  }

  revalidatePath("/people", "layout");
  return {};
}

export async function dismissSuggestion(personId: string): Promise<{ error?: string }> {
  if (!UUID.test(personId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireSupabase();
  const { error } = await supabase.from("people").update({ ai_suggestion: null }).eq("id", personId);
  if (error) return { error: "처리하지 못했어요." };
  revalidatePath(`/people/${personId}`);
  return {};
}
