"use client";

import { useState, useTransition } from "react";
import { Copy, Globe, Link2, Loader2, RefreshCw, Share2, Trash2 } from "lucide-react";
import { SHARE_DEFAULTS, SHARE_OPTIONS, type ShareKey } from "@/lib/share-fields";
import { disablePublicCard, publishPublicCard } from "./public-card-actions";

type Props = {
  link: string | null; // 켜져 있을 때만 (https://…/c/무작위문자열)
  chosen: ShareKey[] | null; // 지금 공개 중인 항목 (없으면 기본값)
  updatedAt: string | null;
};

// 내 명함 공개 링크: 켜기·내용 새로 고치기·링크 바꾸기·끄기
export function PublicCardControls({ link, chosen, updatedAt }: Props) {
  const [on, setOn] = useState<Record<ShareKey, boolean>>(() =>
    chosen
      ? (Object.fromEntries(SHARE_OPTIONS.map((o) => [o.key, chosen.includes(o.key)])) as Record<ShareKey, boolean>)
      : SHARE_DEFAULTS,
  );
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const keys = SHARE_OPTIONS.filter((o) => on[o.key]).map((o) => o.key);

  function run(fn: () => Promise<{ error?: string }>, done: string) {
    setMessage(null);
    startTransition(async () => {
      const r = await fn();
      setMessage(r.error ? { text: r.error, error: true } : { text: done });
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setMessage({ text: "링크를 복사했어요." });
    } catch {
      setMessage({ text: "복사하지 못했어요. 링크를 길게 눌러 복사해 주세요.", error: true });
    }
  }

  async function share() {
    if (!link) return;
    try {
      if (navigator.share) await navigator.share({ title: "내 명함", url: link });
      else await copy();
    } catch {}
  }

  const chips = (
    <div className="flex flex-wrap gap-1.5">
      <span className="rounded-full bg-gray-900 px-3 py-1.5 text-sm text-white">이름</span>
      <span className="rounded-full bg-gray-900 px-3 py-1.5 text-sm text-white">명함 사진</span>
      {SHARE_OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => setOn((p) => ({ ...p, [o.key]: !p[o.key] }))}
          aria-pressed={on[o.key]}
          className={`rounded-full px-3 py-1.5 text-sm ${
            on[o.key] ? "bg-brand-600 text-white" : "bg-white text-gray-500 shadow-card"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  if (!link) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-500">
          링크를 받은 사람은 로그인 없이 <b>내 명함 사진과 아래에서 고른 정보</b>를 보고 연락처에 저장할 수 있어요. 내
          명함첩·메모 등 다른 정보는 절대 공개되지 않아요.
        </p>
        {chips}
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => publishPublicCard(keys), "공개 링크를 만들었어요.")}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={17} className="animate-spin" /> : <Globe size={17} />} 공개 링크 만들기
        </button>
        {message && <Msg {...message} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5">
        <Link2 size={16} className="shrink-0 text-brand-600" />
        <a href={link ?? "#"} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm text-brand-700">
          {link}
        </a>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copy}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50"
        >
          <Copy size={16} /> 링크 복사
        </button>
        <button
          type="button"
          onClick={share}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700"
        >
          <Share2 size={16} /> 링크 보내기
        </button>
      </div>

      <details className="group rounded-xl bg-gray-50 px-3 py-2">
        <summary className="cursor-pointer list-none text-sm font-medium text-gray-600">공개 내용·링크 관리</summary>
        <div className="mt-3 flex flex-col gap-3 pb-1">
          {chips}
          <p className="text-xs text-gray-400">
            내 명함을 바꾸거나 정보를 고친 뒤에는 &lsquo;공개 내용 새로 고치기&rsquo;를 눌러야 링크에도 반영돼요.
            {updatedAt && ` (마지막 반영: ${new Date(updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })})`}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => publishPublicCard(keys), "공개 내용을 새로 고쳤어요.")}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-medium text-gray-700 shadow-card active:bg-gray-50 disabled:opacity-60"
          >
            {pending ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} 공개 내용 새로 고치기
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (confirm("링크를 바꾸면 예전에 보낸 링크는 더 이상 열리지 않아요. 바꿀까요?"))
                run(() => publishPublicCard(keys, true), "새 링크를 만들었어요. 예전 링크는 이제 안 열려요.");
            }}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-medium text-gray-700 shadow-card active:bg-gray-50 disabled:opacity-60"
          >
            <Link2 size={16} /> 링크 바꾸기 (예전 링크 막기)
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (confirm("공개 링크를 끌까요? 링크가 더 이상 열리지 않아요."))
                run(disablePublicCard, "공개 링크를 껐어요.");
            }}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-red-600 active:bg-red-50 disabled:opacity-60"
          >
            <Trash2 size={16} /> 공개 링크 끄기
          </button>
        </div>
      </details>
      {message && <Msg {...message} />}
    </div>
  );
}

function Msg({ text, error }: { text: string; error?: boolean }) {
  return (
    <p role="status" className={`text-sm ${error ? "text-red-600" : "text-green-700"}`}>
      {text}
    </p>
  );
}
