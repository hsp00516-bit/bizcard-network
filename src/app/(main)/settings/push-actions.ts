"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cronTokenHash, sendPush, type PushTarget } from "@/lib/push";

export type PushResult = { error?: string; ok?: boolean; sent?: number };

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, userId: user.id };
}

const clean = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

// 이 휴대폰을 알림 받는 곳으로 저장
export async function savePushSubscription(sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }): Promise<PushResult> {
  const { supabase, userId } = await requireUser();
  const endpoint = clean(sub?.endpoint, 1000);
  const p256dh = clean(sub?.keys?.p256dh, 200);
  const auth = clean(sub?.keys?.auth, 100);
  if (!endpoint || !/^https:\/\//.test(endpoint) || !p256dh || !auth) return { error: "알림 정보가 올바르지 않아요." };

  let hash: string;
  try {
    hash = cronTokenHash();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    supabase.from("push_subscriptions").upsert({ user_id: userId, endpoint, p256dh, auth }, { onConflict: "endpoint" }),
    supabase.from("push_settings").upsert({ user_id: userId, cron_token_hash: hash, updated_at: new Date().toISOString() }),
  ]);
  if (e1 || e2) {
    console.error("[알림 저장 실패]", e1 ?? e2);
    return { error: "저장하지 못했어요. (DB 추가 SQL을 실행했는지 확인해 주세요)" };
  }
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<PushResult> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { error: "알림을 끄지 못했어요." };
  return { ok: true };
}

// 시험 알림: 내 휴대폰들로 바로 한 번 보내기
export async function sendTestPush(): Promise<PushResult> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) return { error: "알림 정보를 읽지 못했어요." };
  const targets = (data ?? []) as PushTarget[];
  if (targets.length === 0) return { error: "먼저 알림을 켜 주세요." };
  let sent = 0;
  for (const t of targets) {
    const r = await sendPush(t, {
      title: "🔔 시험 알림",
      body: "알림이 잘 와요! 매일 아침 9시쯤 연락할 사람을 알려 드릴게요.",
      url: "/settings",
      tag: "test",
    });
    if (r === "ok") sent++;
    if (r === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", t.endpoint);
  }
  return sent > 0 ? { ok: true, sent } : { error: "알림을 보내지 못했어요. 알림을 껐다가 다시 켜 보세요." };
}
