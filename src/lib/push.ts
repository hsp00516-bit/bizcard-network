import "server-only";
import { createHash } from "node:crypto";
import * as webpush from "web-push";

// 휴대폰 알림 보내기 (Web Push). 알림 내용은 휴대폰 공개키로 암호화되어 푸시 서비스도 읽을 수 없다.

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; tag?: string };

let configured = false;
function configure() {
  if (configured) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error("알림 키(VAPID)가 설정되지 않았어요.");
  webpush.setVapidDetails("https://bizcard-network.vercel.app", pub, priv);
  configured = true;
}

// 보내기 결과: ok / gone(휴대폰에서 알림을 끄거나 앱을 지워서 더 못 보냄) / error
export async function sendPush(target: PushTarget, message: PushMessage): Promise<"ok" | "gone" | "error"> {
  configure();
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      { TTL: 60 * 60 * 12, urgency: "normal" },
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[알림 보내기 실패]", status, (e as Error).message);
    return "error";
  }
}

// "오늘 연락할 사람 3명 — 홍길동 외 2명"
export function dueMessage(count: number, names: string[]): PushMessage {
  const first = names[0];
  return {
    title: `🔔 오늘 연락할 사람 ${count}명`,
    body: first ? (count > 1 ? `${first} 외 ${count - 1}명` : `${first}님에게 연락할 날이에요`) : "명함첩에서 확인하세요",
    url: "/people",
    tag: "due-daily",
  };
}

// 예약 작업 확인값: CRON_SECRET 원래 값 대신 sha256만 DB에 둔다
export function cronTokenHash() {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) throw new Error("CRON_SECRET이 설정되지 않았어요.");
  return createHash("sha256").update(secret, "utf8").digest("hex");
}
