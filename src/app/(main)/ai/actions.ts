"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { askWhoToMeet } from "@/lib/recommend";
import { suggestConnections } from "@/lib/connect";
import { findIntroPath } from "@/lib/intro-path";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AskState = { error?: string; question?: string } | undefined;

// ── 질문하기: 만날 사람 추천(question) 또는 소개 경로 찾기(path) ──────────
export async function askQuestion(_prev: AskState, formData: FormData): Promise<AskState> {
  const question = String(formData.get("question") ?? "").trim();
  const kind = formData.get("kind") === "path" ? "path" : "question";
  if (question.length < 2) return { error: "조금 더 자세히 적어 주세요.", question };
  if (question.length > 500) return { error: "질문은 500자 안으로 적어 주세요.", question };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let id: string;
  try {
    id = kind === "path" ? await findIntroPath(supabase, question) : await askWhoToMeet(supabase, question);
  } catch (e) {
    console.error("[AI 추천 실패]", e);
    const msg = e instanceof Error && e.message.startsWith("아직") ? e.message : null;
    return { error: msg ?? "AI가 지금 답하지 못했어요. 잠시 후 다시 시도해 주세요.", question };
  }
  revalidatePath("/ai", "layout");
  redirect(`/ai/q/${id}`);
}

// ── 지난 질문 지우기 ──────────
export async function deleteQuery(id: string) {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("ai_queries").delete().eq("id", id);
  if (error) {
    console.error("[질문 삭제 실패]", error);
    return { error: "지우지 못했어요. 다시 시도해 주세요." };
  }
  revalidatePath("/ai", "layout");
  redirect("/ai");
}

// ── 5-2: 서로 연결하면 좋을 두 사람 ──────────
function refreshConnections() {
  revalidatePath("/ai", "layout");
  revalidatePath("/network");
  revalidatePath("/people", "layout");
}

export async function findConnections(): Promise<{ error?: string; added?: number }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const added = await suggestConnections(supabase);
    refreshConnections();
    return { added };
  } catch (e) {
    console.error("[연결 추천 실패]", e);
    const msg = e instanceof Error && e.message.startsWith("아직") ? e.message : null;
    return { error: msg ?? "AI가 지금 답하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
}

// 연결 = AI 추천을 확정 관계로, 무시 = 다시 제안하지 않게 표시
export async function decideConnection(relId: string, accept: boolean): Promise<{ error?: string }> {
  if (!UUID.test(relId)) return { error: "잘못된 요청이에요." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("relationships")
    .update({ status: accept ? "confirmed" : "dismissed", updated_at: new Date().toISOString() })
    .eq("id", relId)
    .eq("source", "ai")
    .eq("status", "suggested")
    .select("id");
  if (error || !data?.length) {
    console.error("[연결 추천 처리 실패]", error);
    return { error: "처리하지 못했어요. 새로고침 후 다시 시도해 주세요." };
  }
  refreshConnections();
  return {};
}
