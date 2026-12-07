"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, Loader2, Sparkles, Users } from "lucide-react";
import { decideConnection, findConnections } from "./actions";

export type ConnectItem = {
  id: string;
  type: string | null;
  reason: string | null;
  a: { id: string; name: string; company: string | null };
  b: { id: string; name: string; company: string | null };
};

function PersonLink({ p }: { p: ConnectItem["a"] }) {
  return (
    <Link href={`/people/${p.id}`} className="min-w-0 flex-1 rounded-lg px-1 py-0.5 active:bg-gray-100">
      <p className="truncate font-semibold">{p.name}</p>
      <p className="truncate text-xs text-gray-500">{p.company || "소속 정보 없음"}</p>
    </Link>
  );
}

export function ConnectSuggestions({ items }: { items: ConnectItem[] }) {
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  function find() {
    setBusy("find");
    setMessage(null);
    startTransition(async () => {
      const r = await findConnections();
      if (r.error) setMessage({ text: r.error, error: true });
      else if (!r.added) setMessage({ text: "지금은 새로 이어 줄 만한 두 사람을 찾지 못했어요." });
      else setMessage({ text: `${r.added}쌍을 찾았어요. 지도에는 보라색 점선으로 보여요.` });
    });
  }

  function decide(id: string, accept: boolean) {
    setBusy(id);
    setMessage(null);
    startTransition(async () => {
      const r = await decideConnection(id, accept);
      if (r.error) setMessage({ text: r.error, error: true });
    });
  }

  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="flex items-center gap-2 font-bold">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600">
          <Users size={18} />
        </span>
        서로 연결하면 좋을 두 사람
      </h2>
      <p className="text-sm text-gray-500">
        AI가 소개해 주면 서로 도움이 될 짝을 찾아요. <b>연결</b>하면 관계로 저장되고, <b>무시</b>하면 다시 제안하지 않아요.
      </p>

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((it) => (
            <li key={it.id} className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/40 px-3 py-3">
              <div className="flex items-center gap-1">
                <PersonLink p={it.a} />
                <ArrowLeftRight size={16} className="shrink-0 text-violet-400" />
                <PersonLink p={it.b} />
              </div>
              {it.type && (
                <span className="mt-2 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700">
                  {it.type}
                </span>
              )}
              {it.reason && <p className="mt-1.5 text-sm leading-relaxed text-gray-700">{it.reason}</p>}
              <div className="mt-2 flex justify-end gap-2">
                {pending && busy === it.id && <Loader2 size={16} className="mt-2 animate-spin text-gray-400" />}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => decide(it.id, false)}
                  className="h-9 rounded-lg px-3 text-sm text-gray-500 active:bg-gray-100 disabled:opacity-60"
                >
                  무시
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => decide(it.id, true)}
                  className="h-9 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white active:bg-violet-700 disabled:opacity-60"
                >
                  연결
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p className={`text-sm ${message.error ? "text-red-600" : "text-gray-600"}`} role="status">
          {message.text}
        </p>
      )}

      <button
        type="button"
        disabled={pending}
        onClick={find}
        className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-white text-base font-semibold text-violet-700 active:bg-violet-50 disabled:opacity-60"
      >
        {pending && busy === "find" ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
        {pending && busy === "find"
          ? "AI가 찾는 중… (10~30초)"
          : items.length
            ? "더 찾기"
            : "서로 연결하면 좋을 두 사람 찾기"}
      </button>
    </section>
  );
}
