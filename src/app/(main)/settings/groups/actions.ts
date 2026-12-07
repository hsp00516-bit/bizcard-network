"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { GROUP_COLORS } from "@/lib/groups";

export type GroupResult = { error?: string; id?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}

const cleanName = (v: string) => v.trim().replace(/\s+/g, " ").slice(0, 30);
const done = () => {
  revalidatePath("/settings/groups");
  revalidatePath("/people", "layout");
};

export async function createGroup(name: string, color?: string): Promise<GroupResult> {
  const supabase = await requireUser();
  const n = cleanName(name);
  if (!n) return { error: "그룹 이름을 적어 주세요." };
  const { count } = await supabase.from("groups").select("id", { count: "exact", head: true });
  const { data, error } = await supabase
    .from("groups")
    .insert({ name: n, color: color && GROUP_COLORS.includes(color) ? color : GROUP_COLORS[(count ?? 0) % GROUP_COLORS.length], sort_order: count ?? 0 })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { error: "같은 이름의 그룹이 이미 있어요." };
    console.error("[그룹 만들기 실패]", error);
    return { error: "만들지 못했어요. (DB 추가 SQL을 실행했는지 확인해 주세요)" };
  }
  done();
  return { id: data.id };
}

export async function updateGroup(id: string, patch: { name?: string; color?: string }): Promise<GroupResult> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();
  const update: Record<string, string> = {};
  if (patch.name !== undefined) {
    const n = cleanName(patch.name);
    if (!n) return { error: "그룹 이름을 적어 주세요." };
    update.name = n;
  }
  if (patch.color !== undefined && GROUP_COLORS.includes(patch.color)) update.color = patch.color;
  const { error } = await supabase.from("groups").update(update).eq("id", id);
  if (error) {
    if (error.code === "23505") return { error: "같은 이름의 그룹이 이미 있어요." };
    console.error("[그룹 고치기 실패]", error);
    return { error: "저장하지 못했어요." };
  }
  done();
  return {};
}

// 그룹 삭제: 그룹 이름표만 없어지고 사람은 그대로
export async function deleteGroup(id: string): Promise<GroupResult> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) {
    console.error("[그룹 삭제 실패]", error);
    return { error: "삭제하지 못했어요." };
  }
  done();
  return {};
}
