"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTaxonomyKind, ORG_COLORS, TAXONOMY_KINDS, type TaxonomyKind } from "./kinds";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Result = { error?: string };

async function setup(kind: string) {
  if (!isTaxonomyKind(kind)) throw new Error("잘못된 분류예요.");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, table: TAXONOMY_KINDS[kind].table };
}

function done(kind: TaxonomyKind | string): Result {
  revalidatePath(`/settings/taxonomy/${kind}`);
  revalidatePath("/people", "layout"); // 사람 화면의 분류 이름·색깔도 바뀜
  return {};
}

const cleanName = (name: string) => name.trim().replace(/\s+/g, " ").slice(0, 40);
const duplicateMessage = (e: { code?: string } | null) =>
  e?.code === "23505" ? "이미 있는 이름이에요." : "저장하지 못했어요. 다시 시도해 주세요.";

// 새 항목 추가 (조직 유형은 parentId가 있으면 세부 분류)
export async function addItem(kind: string, rawName: string, parentId: string | null): Promise<Result> {
  const { supabase, table } = await setup(kind);
  const name = cleanName(rawName);
  if (!name) return { error: "이름을 입력해 주세요." };
  if (parentId && (kind !== "org" || !UUID.test(parentId))) return { error: "잘못된 요청이에요." };

  // 맨 뒤 순서로
  let q = supabase.from(table).select("sort_order").order("sort_order", { ascending: false }).limit(1);
  if (kind === "org") q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data: last } = await q;
  const sort_order = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;

  const row: Record<string, unknown> = { name, sort_order };
  if (kind === "org") {
    row.parent_id = parentId;
    if (!parentId) row.color = ORG_COLORS[sort_order % ORG_COLORS.length];
  }
  const { error } = await supabase.from(table).insert(row);
  if (error) return { error: duplicateMessage(error) };
  return done(kind);
}

export async function renameItem(kind: string, id: string, rawName: string): Promise<Result> {
  const { supabase, table } = await setup(kind);
  const name = cleanName(rawName);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!name) return { error: "이름을 입력해 주세요." };
  const { error } = await supabase.from(table).update({ name }).eq("id", id);
  if (error) return { error: duplicateMessage(error) };
  return done(kind);
}

// 숨기기 / 다시 보이기 (지우지 않으므로 이미 고른 사람의 분류는 그대로 남음)
export async function setActive(kind: string, id: string, active: boolean): Promise<Result> {
  const { supabase, table } = await setup(kind);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { error } = await supabase.from(table).update({ is_active: active }).eq("id", id);
  if (error) return { error: "저장하지 못했어요." };
  return done(kind);
}

// 한 칸 위/아래로 (같은 묶음 안에서 순서를 다시 매김)
export async function moveItem(kind: string, id: string, direction: -1 | 1): Promise<Result> {
  const { supabase, table } = await setup(kind);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };

  let parentId: string | null = null;
  if (kind === "org") {
    const { data: me } = await supabase.from(table).select("parent_id").eq("id", id).maybeSingle();
    parentId = (me?.parent_id as string | null) ?? null;
  }
  let q = supabase.from(table).select("id").order("sort_order").order("name");
  if (kind === "org") q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data: siblings } = await q;
  const ids = (siblings ?? []).map((s) => s.id as string);
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= ids.length) return {};
  [ids[i], ids[j]] = [ids[j], ids[i]];

  const results = await Promise.all(
    ids.map((sid, index) => supabase.from(table).update({ sort_order: index + 1 }).eq("id", sid)),
  );
  if (results.some((r) => r.error)) return { error: "순서를 바꾸지 못했어요." };
  return done(kind);
}

export async function setColor(id: string, color: string): Promise<Result> {
  const { supabase } = await setup("org");
  if (!UUID.test(id) || !ORG_COLORS.includes(color)) return { error: "잘못된 요청이에요." };
  const { error } = await supabase.from("org_types").update({ color }).eq("id", id).is("parent_id", null);
  if (error) return { error: "저장하지 못했어요." };
  return done("org");
}
