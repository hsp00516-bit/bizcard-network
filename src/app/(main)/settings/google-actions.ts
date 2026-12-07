"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { decryptToken, googleConfig, revokeToken } from "@/lib/google/oauth";
import { SYNC_COLUMNS, syncPeople, type SyncPerson, type SyncResult } from "@/lib/google/contacts";

// 구글 주소록 연결 끊기: 구글에 권한 취소 요청 + 저장된 토큰 삭제
export async function disconnectGoogle(): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: row } = await supabase.from("google_connections").select("refresh_token_enc").maybeSingle();
  const cfg = googleConfig();
  if (row && cfg) {
    try {
      await revokeToken(decryptToken(row.refresh_token_enc as string, cfg.key));
    } catch (e) {
      console.warn("[구글 권한 취소 실패, 토큰은 지움]", e);
    }
  }
  const { error } = await supabase.from("google_connections").delete().eq("user_id", user.id);
  if (error) {
    console.error("[구글 연결 끊기 실패]", error);
    return { error: "연결을 끊지 못했어요. 다시 시도해 주세요." };
  }
  revalidatePath("/settings");
  return {};
}

// 지금 동기화: 앱의 모든 사람을 구글 주소록에 반영
export async function syncAllGoogle(): Promise<{ error?: string; result?: SyncResult }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase.from("people").select(SYNC_COLUMNS).eq("is_me", false).order("created_at");
  if (error) {
    console.error("[동기화 대상 읽기 실패]", error);
    return { error: "사람 목록을 읽지 못했어요." };
  }
  try {
    const result = await syncPeople(supabase, (data ?? []) as SyncPerson[]);
    revalidatePath("/settings");
    return { result };
  } catch (e) {
    console.error("[구글 동기화 실패]", e);
    const msg = e instanceof Error ? e.message : "";
    if (msg.includes("invalid_grant")) return { error: "구글 연결이 끊겼어요. 연결 끊기 후 다시 연결해 주세요." };
    if (msg.includes("연결되어 있지")) return { error: msg };
    return { error: "동기화하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
}
