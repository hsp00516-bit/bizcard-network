"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CARD_FIELDS, cleanCardInfo } from "@/lib/card";

export type MyCardState = { error?: string } | undefined;

// 내 정보 고치기 ("나" 행만, 명함 이력은 그대로)
export async function updateMyCard(_prev: MyCardState, formData: FormData): Promise<MyCardState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const info = cleanCardInfo(
    Object.fromEntries(CARD_FIELDS.map((f) => [f.key, String(formData.get(f.key) ?? "")])),
  );
  if (!info.name) return { error: "이름을 입력해 주세요." };

  const fields = Object.fromEntries(CARD_FIELDS.map((f) => [f.key, info[f.key] || null]));
  const { data, error } = await supabase.from("people").update(fields).eq("is_me", true).select("id");
  if (error || !data?.length) {
    console.error("[내 정보 수정 실패]", error);
    return { error: "저장하지 못했어요. 먼저 내 명함을 등록해 주세요." };
  }

  revalidatePath("/settings");
  redirect("/settings");
}
