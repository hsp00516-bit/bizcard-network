"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, BellRing, Loader2, Send } from "lucide-react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "./push-actions";

type Status = "checking" | "unsupported" | "denied" | "off" | "on";

// 브라우저가 쓰는 형식으로 공개키 바꾸기
function keyToBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js");
}

// 휴대폰 알림 켜기·끄기·시험 알림
export function PushSection() {
  const [status, setStatus] = useState<Status>("checking");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setStatus("unsupported");
      }
      if (Notification.permission === "denied") return setStatus("denied");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  function turnOn() {
    setMessage(null);
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }
        const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!key) throw new Error("알림 키가 설정되지 않았어요.");
        const reg = await registration();
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) }));
        const r = await savePushSubscription(sub.toJSON());
        if (r.error) throw new Error(r.error);
        setStatus("on");
        setMessage({ text: "알림을 켰어요. '시험 알림 보내기'로 확인해 보세요." });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : "알림을 켜지 못했어요.", error: true });
      }
    });
  }

  function turnOff() {
    setMessage(null);
    startTransition(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus("off");
      setMessage({ text: "이 휴대폰의 알림을 껐어요." });
    });
  }

  function test() {
    setMessage(null);
    startTransition(async () => {
      const r = await sendTestPush();
      setMessage(r.error ? { text: r.error, error: true } : { text: "시험 알림을 보냈어요. 몇 초 안에 와요." });
    });
  }

  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          {status === "on" ? <BellRing size={17} /> : <Bell size={17} />}
        </span>
        <div className="min-w-0 text-sm">
          <p className="font-medium">
            휴대폰 알림{" "}
            {status === "on" && <span className="ml-1 rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">켜짐</span>}
          </p>
          <p className="mt-0.5 text-gray-500">
            매일 아침 9시쯤, 오늘 연락할 사람이 있으면 알려 드려요. (예: 오늘 연락할 사람 3명 — 홍길동 외 2명) 잠금화면에 이름이
            보일 수 있어요.
          </p>
        </div>
      </div>

      {status === "checking" && <Loader2 size={18} className="animate-spin self-center text-gray-400" />}
      {status === "unsupported" && (
        <p className="text-sm text-amber-700">
          이 브라우저에서는 알림을 쓸 수 없어요. 휴대폰 홈 화면에 추가한 앱(또는 크롬)에서 열어 주세요.
        </p>
      )}
      {status === "denied" && (
        <p className="text-sm text-amber-700">
          알림이 차단되어 있어요. 휴대폰 설정 → 애플리케이션 → 명함(또는 Chrome) → 알림을 &lsquo;허용&rsquo;으로 바꾼 뒤 이 화면을 다시
          열어 주세요.
        </p>
      )}
      {status === "off" && (
        <button
          type="button"
          onClick={turnOn}
          disabled={pending}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={17} className="animate-spin" /> : <Bell size={17} />} 휴대폰 알림 켜기
        </button>
      )}
      {status === "on" && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={test}
            disabled={pending}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
          >
            {pending ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />} 시험 알림 보내기
          </button>
          <button
            type="button"
            onClick={turnOff}
            disabled={pending}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50 disabled:opacity-60"
          >
            <BellOff size={16} /> 알림 끄기
          </button>
        </div>
      )}
      {message && (
        <p role="status" className={`text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
