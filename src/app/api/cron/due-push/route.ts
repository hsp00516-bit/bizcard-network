import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { dueMessage, sendPush, type PushTarget } from "@/lib/push";

// 매일 아침 9시쯤(한국 시간) Vercel 예약 작업이 부르는 주소.
// 로그인 대신 CRON_SECRET(Vercel만 아는 비밀값)으로 확인하고,
// DB에서는 get_due_push 함수로 "오늘 연락할 사람 수·이름(최대 3명)·알림 주소"만 받는다.

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const secret = process.env.CRON_SECRET!;

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("get_due_push", { p_secret: secret });
  if (error) {
    console.error("[매일 알림] 읽기 실패", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  const rows = (data ?? []) as (PushTarget & { due_count: number; names: string[] | null })[];
  let sent = 0;
  let gone = 0;
  for (const row of rows) {
    const result = await sendPush(row, dueMessage(row.due_count, row.names ?? []));
    if (result === "error") continue;
    if (result === "ok") sent++;
    else gone++;
    await supabase.rpc("mark_push_result", { p_secret: secret, p_endpoint: row.endpoint, p_gone: result === "gone" });
  }
  // 이름 등 개인정보는 기록에 남기지 않고 숫자만
  console.log(`[매일 알림] 대상 ${rows.length}곳, 보냄 ${sent}, 지운 주소 ${gone}`);
  return Response.json({ ok: true, targets: rows.length, sent, gone });
}
