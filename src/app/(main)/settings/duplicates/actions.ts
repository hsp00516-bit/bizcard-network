"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CARD_FIELDS } from "@/lib/card";
import { mergePeople, type MergeChoice } from "@/lib/merge";
import { syncPersonLater, unlabelLater } from "@/lib/google/contacts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type MergeState = { error?: string } | undefined;

export async function mergeAction(keepId: string, dropId: string, _prev: MergeState, formData: FormData): Promise<MergeState> {
  if (!UUID.test(keepId) || !UUID.test(dropId) || keepId === dropId) return { error: "잘못된 요청이에요." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const choice: MergeChoice = {
    fields: Object.fromEntries(
      CARD_FIELDS.map(({ key }) => [key, formData.get(key) === "drop" ? "drop" : "keep"]),
    ),
    memo: (["both", "keep", "drop"] as const).find((m) => m === formData.get("memo")) ?? "both",
  };

  try {
    const { droppedGoogle } = await mergePeople(supabase, keepId, dropId, choice);
    unlabelLater(supabase, droppedGoogle); // 지운 쪽의 구글 연락처는 "명함 네트워크" 라벨만 뗌
    syncPersonLater(supabase, keepId);
  } catch (e) {
    console.error("[합치기 실패]", e);
    return { error: "합치지 못했어요. 다시 시도해 주세요. (일부만 옮겨졌다면 다시 합치기를 하면 이어서 돼요)" };
  }
  revalidatePath("/", "layout");
  redirect(`/people/${keepId}`);
}
