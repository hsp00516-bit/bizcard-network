"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, CalendarDays, CheckCircle2, ChevronLeft, ImagePlus, Loader2, ScanText, Unlink, X } from "lucide-react";
import { emptyCardInfo, type CardInfo } from "@/lib/card";
import { resizeImage, revokePicked, type Picked } from "@/lib/image";
import { requestOcr } from "@/lib/ocr-client";
import { withCrop } from "@/lib/perspective";
import { FIELD_INPUT_CLASS } from "@/components/card-field-props";
import { ReviewForm, type EventTag } from "./review-form";
import { listRecentEvents, type RecentEvent } from "./actions";

function todayLocal() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
import type { Images } from "./card-capture";

const MAX_PHOTOS = 30; // 한 번에 고를 수 있는 사진 수
const CONCURRENCY = 2; // 무료 등급 요청 제한 때문에 2장씩 차례로 읽기

type Item = { id: string; front: Picked; back: Picked | null };
// images: 명함만 잘라낸 사진 (못 잘랐으면 원래 사진 그대로)
type ReadResult = { info: CardInfo; raw: unknown; error: string | null; images: Images };
type Phase = "pick" | "reading" | "review" | "done";

function revokeItem(item: Item) {
  revokePicked(item.front);
  revokePicked(item.back);
}

function revokeResult(r: ReadResult | undefined) {
  revokePicked(r?.images.front);
  revokePicked(r?.images.back);
}

export function BatchCapture({ onExit }: { onExit: () => void }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<Phase>("pick");
  const [preparing, setPreparing] = useState<{ done: number; total: number } | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [results, setResults] = useState<ReadResult[]>([]);
  const [index, setIndex] = useState(0);
  const [stats, setStats] = useState({ saved: 0, skipped: 0 });
  const [error, setError] = useState<string | null>(null);
  // 행사 정보 (선택)
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState(todayLocal);
  const [eventLocation, setEventLocation] = useState("");
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  useEffect(() => {
    listRecentEvents()
      .then(setRecentEvents)
      .catch(() => {});
  }, []);
  const eventTag: EventTag | null = eventName.trim()
    ? { name: eventName.trim(), date: eventDate, location: eventLocation.trim() }
    : null;

  // 예전 행사명을 고르면 그 날짜·장소를 채움
  function chooseEvent(name: string) {
    setEventName(name);
    const ev = recentEvents.find((e) => e.name === name);
    if (!ev) return;
    if (ev.held_on) setEventDate(ev.held_on);
    if (ev.location) setEventLocation((prev) => prev || ev.location || "");
  }
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);

  // 화면을 닫거나 새로고침하려 하면 경고 (읽는 중·확인 중)
  useEffect(() => {
    if (phase !== "reading" && phase !== "review") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  // 화면을 벗어날 때 미리보기 사진 정리
  const itemsRef = useRef<Item[]>([]);
  const resultsRef = useRef<ReadResult[]>([]);
  useEffect(() => {
    itemsRef.current = items;
    resultsRef.current = results;
  }, [items, results]);
  useEffect(
    () => () => {
      itemsRef.current.forEach(revokeItem);
      resultsRef.current.forEach(revokeResult);
    },
    [],
  );

  const newId = () => `p${nextId.current++}`;

  // ── ① 사진 고르기 ─────────────────────────────────────
  async function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setError(null);
    const room = MAX_PHOTOS - items.length;
    const files = Array.from(fileList).slice(0, room);
    const tooMany = fileList.length - files.length;

    setPreparing({ done: 0, total: files.length });
    const added: Item[] = [];
    let failed = 0;
    for (const [i, file] of files.entries()) {
      try {
        const blob = await resizeImage(file);
        added.push({ id: newId(), front: { blob, url: URL.createObjectURL(blob) }, back: null });
      } catch {
        failed += 1;
      }
      setPreparing({ done: i + 1, total: files.length });
    }
    setItems((prev) => [...prev, ...added]);
    setPreparing(null);

    const notes = [
      failed > 0 ? `${failed}장은 열 수 없는 사진 형식이라 뺐어요.` : "",
      tooMany > 0 ? `한 번에 ${MAX_PHOTOS}장까지만 올릴 수 있어서 ${tooMany}장은 뺐어요.` : "",
    ].filter(Boolean);
    if (notes.length) setError(notes.join(" "));
  }

  // 다음 사진을 이 명함의 뒷면으로 묶기
  function pairWithNext(i: number) {
    setItems((prev) => {
      const cur = prev[i];
      const next = prev[i + 1];
      if (!cur || !next || cur.back || next.back) return prev;
      return [...prev.slice(0, i), { ...cur, back: next.front }, ...prev.slice(i + 2)];
    });
  }

  // 묶은 뒷면을 다시 따로 떼기
  function unpair(i: number) {
    const cur = items[i];
    if (!cur?.back) return;
    const separated: Item = { id: newId(), front: cur.back, back: null };
    setItems((prev) => [...prev.slice(0, i), { ...prev[i], back: null }, separated, ...prev.slice(i + 1)]);
  }

  function removeItem(i: number) {
    const target = items[i];
    if (!target) return;
    revokeItem(target);
    setItems((prev) => prev.filter((it) => it.id !== target.id));
  }

  // ── ② 한꺼번에 글자 읽기 (2장씩 차례로) ──────────────────
  async function readAll() {
    setPhase("reading");
    setReadCount(0);
    setError(null);

    const out: ReadResult[] = new Array(items.length);
    let cursor = 0;
    async function worker() {
      while (cursor < items.length) {
        const i = cursor++;
        const item = items[i];
        try {
          const { info, raw, crop } = await requestOcr(item.front.blob, item.back?.blob);
          const [front, back] = await Promise.all([
            withCrop(item.front, crop.front),
            item.back ? withCrop(item.back, crop.back) : null,
          ]);
          out[i] = { info, raw, error: null, images: { front, back } };
        } catch (e) {
          out[i] = {
            info: emptyCardInfo(),
            raw: null,
            error: e instanceof Error ? e.message : "글자를 읽지 못했어요.",
            images: { front: item.front, back: item.back },
          };
        }
        setReadCount((c) => c + 1);
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));

    setResults(out);
    setIndex(0);
    setPhase("review");
  }

  // ── ③ 한 장씩 확인 ──────────────────────────────────
  function goNext(kind: "saved" | "skipped") {
    setStats((s) => ({ ...s, [kind]: s[kind] + 1 }));
    if (index + 1 < items.length) {
      setIndex(index + 1);
      window.scrollTo({ top: 0 });
    } else {
      setPhase("done");
      window.scrollTo({ top: 0 });
    }
  }

  function finish(to: "people" | "again") {
    items.forEach(revokeItem);
    results.forEach(revokeResult);
    setItems([]);
    if (to === "people") {
      router.push("/people");
    } else {
      setResults([]);
      setIndex(0);
      setStats({ saved: 0, skipped: 0 });
      setPhase("pick");
    }
  }

  // ── 화면 ──────────────────────────────────────────
  if (phase === "reading") {
    const percent = items.length ? Math.round((readCount / items.length) * 100) : 0;
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-5 py-16 text-center">
        <Loader2 size={40} className="animate-spin text-brand-600" />
        <p className="text-lg font-semibold">
          {readCount} / {items.length} 읽는 중…
        </p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-sm text-gray-500">화면을 닫지 말고 잠시 기다려 주세요.</p>
      </div>
    );
  }

  if (phase === "review") {
    const item = items[index];
    const result = results[index];
    const isLast = index + 1 === items.length;
    return (
      <ReviewForm
        key={item.id}
        images={result.images}
        initialInfo={result.info}
        ocrRaw={result.raw}
        progress={`${index + 1} / ${items.length}`}
        notice={result.error ? `글자를 읽지 못했어요 (${result.error}). 사진을 보고 직접 입력해 주세요.` : null}
        retakeLabel="건너뛰기"
        saveLabel={isLast ? "저장하고 끝내기" : "저장하고 다음"}
        event={eventTag}
        onRetake={() => goNext("skipped")}
        onSaved={() => goNext("saved")}
      />
    );
  }

  if (phase === "done") {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-5 py-16 text-center">
        <CheckCircle2 size={56} strokeWidth={1.5} className="text-green-600" />
        <p className="text-lg font-bold">모두 확인했어요</p>
        <p className="text-gray-600">
          <b>{stats.saved}장 저장</b>
          {stats.skipped > 0 && `, ${stats.skipped}장 건너뜀`}
        </p>
        <div className="mt-4 flex w-full gap-3">
          <button
            type="button"
            onClick={() => finish("again")}
            className="h-12 flex-1 rounded-xl border border-gray-300 bg-white text-base font-medium text-gray-700 active:bg-gray-50"
          >
            더 올리기
          </button>
          <button
            type="button"
            onClick={() => finish("people")}
            className="h-12 flex-1 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700"
          >
            사람 목록 보기
          </button>
        </div>
      </div>
    );
  }

  // phase === "pick"
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 py-5">
      <button
        type="button"
        onClick={() => {
          items.forEach(revokeItem);
          onExit();
        }}
        className="flex items-center gap-1 self-start text-sm text-gray-500"
      >
        <ChevronLeft size={16} /> 한 장씩 올리기로 돌아가기
      </button>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={Boolean(preparing) || items.length >= MAX_PHOTOS}
        className="flex h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-white text-gray-600 active:bg-gray-50 disabled:opacity-50"
      >
        {preparing ? (
          <>
            <Loader2 size={22} className="animate-spin" />
            사진 준비 중 {preparing.done} / {preparing.total}
          </>
        ) : (
          <>
            <ImagePlus size={24} />
            {items.length ? "사진 더 고르기" : "앨범에서 명함 사진 여러 장 고르기"}
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {error && (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <>
          <p className="text-sm text-gray-500">
            명함 <b className="text-gray-800">{items.length}장</b> · 뒷면 사진은 &lsquo;다음 사진을 뒷면으로&rsquo;를 눌러 묶어 주세요.
          </p>
          <ul className="flex flex-col gap-2">
            {items.map((item, i) => {
              const canPair = !item.back && i + 1 < items.length && !items[i + 1].back;
              return (
                <li key={item.id} className="flex items-center gap-3 rounded-xl bg-white shadow-card p-2">
                  <span className="w-6 shrink-0 text-center text-sm font-semibold text-gray-400">{i + 1}</span>
                  <div className="flex shrink-0 gap-1">
                    {[item.front, item.back].filter((p): p is Picked => Boolean(p)).map((p, k) => (
                      // eslint-disable-next-line @next/next/no-img-element -- 내 기기 안의 미리보기 사진
                      <img
                        key={k}
                        src={p.url}
                        alt={k === 0 ? `${i + 1}번 앞면` : `${i + 1}번 뒷면`}
                        className="h-12 w-[4.5rem] rounded-md border border-gray-200 bg-gray-50 object-cover"
                      />
                    ))}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="text-xs text-gray-500">{item.back ? "앞면 + 뒷면" : "앞면"}</span>
                    {item.back ? (
                      <button
                        type="button"
                        onClick={() => unpair(i)}
                        className="flex items-center gap-1 text-xs font-medium text-gray-600"
                      >
                        <Unlink size={13} /> 풀기
                      </button>
                    ) : (
                      canPair && (
                        <button
                          type="button"
                          onClick={() => pairWithNext(i)}
                          className="flex items-center gap-1 text-xs font-medium text-brand-700"
                        >
                          <ArrowDownToLine size={13} /> 다음 사진을 뒷면으로
                        </button>
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    aria-label={`${i + 1}번 명함 빼기`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
                  >
                    <X size={18} />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* 어디서 받은 명함인지: 적어 두면 저장할 때 만남 기록이 함께 남음 */}
          <section className="flex flex-col gap-2 rounded-xl bg-white shadow-card p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-700">
              <CalendarDays size={16} /> 어디서 받은 명함인가요? <span className="font-normal text-gray-400">(선택)</span>
            </p>
            <input
              value={eventName}
              onChange={(e) => chooseEvent(e.target.value)}
              list="batch-event-options"
              autoComplete="off"
              placeholder="행사명 (예: 2026 약국경영 세미나)"
              className={FIELD_INPUT_CLASS}
            />
            <datalist id="batch-event-options">
              {recentEvents.map((ev) => (
                <option key={`${ev.name}-${ev.held_on}`} value={ev.name}>
                  {ev.held_on ?? ""}
                </option>
              ))}
            </datalist>
            {eventName.trim() && (
              <div className="flex gap-2">
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  aria-label="행사 날짜"
                  className={`${FIELD_INPUT_CLASS} w-40 shrink-0`}
                />
                <input
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  autoComplete="off"
                  placeholder="장소 (선택)"
                  className={`${FIELD_INPUT_CLASS} min-w-0 flex-1`}
                />
              </div>
            )}
            <p className="text-xs text-gray-400">
              적어 두면 저장하는 사람마다 이 행사의 만남 기록이 함께 남아요.
            </p>
          </section>

          <button
            type="button"
            onClick={readAll}
            disabled={Boolean(preparing)}
            className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white shadow-lg active:bg-brand-700 disabled:bg-gray-300"
          >
            <ScanText size={20} /> {items.length}장 글자 읽기
          </button>
        </>
      )}
    </div>
  );
}
