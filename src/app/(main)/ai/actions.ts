"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { askWhoToMeet } from "@/lib/recommend";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AskState = { error?: string; question?: string } | undefined;

// ── 질문하기: AI가 내 네트워크에서 만날 사람을 추천 ──────────
export async function askQuestion(_prev: AskState, formData: FormData): Promise<AskState> {
  const question = String(formData.get("question") ?? "").trim();
  if (question.length < 4) return { error: "질문을 조금 더 자세히 적어 주세요.", question };
  if (question.length > 500) return { error: "질문은 500자 안으로 적어 주세요.", question };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let id: string;
  try {
    id = await askWhoToMeet(supabase, question);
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
