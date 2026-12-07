"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { decryptToken, googleConfig, revokeToken } from "@/lib/google/oauth";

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
