"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ChevronDown, Loader2, QrCode, Share2, X } from "lucide-react";
import { toVcard, type VcardPerson } from "@/lib/vcard";

// QR·공유에 넣을 수 있는 항목 (이름은 항상 넣음, 메모·사진은 아예 없음)
const OPTIONS = [
  { key: "company", label: "회사·부서", on: true },
  { key: "title", label: "직함", on: true },
  { key: "mobile", label: "휴대폰", on: true },
  { key: "phone", label: "회사 전화", on: true },
  { key: "email", label: "이메일", on: true },
  { key: "fax", label: "팩스", on: false },
  { key: "address", label: "주소", on: false },
  { key: "website", label: "웹사이트", on: false },
] as const;
type OptionKey = (typeof OPTIONS)[number]["key"];
const STORAGE_KEY = "my-card-share-fields";
const DEFAULTS = Object.fromEntries(OPTIONS.map((o) => [o.key, o.on])) as Record<OptionKey, boolean>;

function loadChoice(): Record<OptionKey, boolean> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved === "object") return { ...DEFAULTS, ...saved };
  } catch {}
  return DEFAULTS;
}

// 고른 항목만 남긴 내 정보
function pickFields(me: VcardPerson, on: Record<OptionKey, boolean>): VcardPerson {
  return {
    name: me.name,
    company: on.company ? me.company : null,
    department: on.company ? me.department : null,
    title: on.title ? me.title : null,
    mobile: on.mobile ? me.mobile : null,
    phone: on.phone ? me.phone : null,
    fax: on.fax ? me.fax : null,
    email: on.email ? me.email : null,
    address: on.address ? me.address : null,
    website: on.website ? me.website : null,
  };
}

// 카톡·문자에 글로 보낼 때
function toText(p: VcardPerson) {
  return [
    [p.name, p.title].filter(Boolean).join(" "),
    [p.company, p.department].filter(Boolean).join(" "),
    p.mobile && `휴대폰 ${p.mobile}`,
    p.phone && `전화 ${p.phone}`,
    p.fax && `팩스 ${p.fax}`,
    p.email && `이메일 ${p.email}`,
    p.address && `주소 ${p.address}`,
    p.website && p.website,
  ]
    .filter(Boolean)
    .join("\n");
}

export function MyCardShare({ me }: { me: VcardPerson }) {
  const [on, setOn] = useState<Record<OptionKey, boolean>>(DEFAULTS);
  const [showQr, setShowQr] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // 저장해 둔 선택 불러오기 (휴대폰에만 저장)
  useEffect(() => {
    setOn(loadChoice()); // eslint-disable-line react-hooks/set-state-in-effect -- 브라우저 저장소는 화면을 그린 뒤에만 읽을 수 있음
  }, []);

  function toggle(key: OptionKey) {
    setOn((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  const card = pickFields(me, on);

  async function share() {
    setMessage(null);
    const vcf = toVcard(card) + "\r\n";
    const file = new File([vcf], `${me.name}.vcf`, { type: "text/vcard" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${me.name} 명함` });
      } else if (navigator.share) {
        await navigator.share({ title: `${me.name} 명함`, text: toText(card) });
      } else {
        // 공유 기능이 없는 기기(PC 등): 연락처 파일로 내려받기
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage("공유하지 못했어요. 다시 시도해 주세요.");
    }
  }

  async function shareText() {
    setMessage(null);
    const text = toText(card);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMessage("내 정보를 복사했어요. 붙여 넣어 보내세요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage("보내지 못했어요.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowQr(true)}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700"
        >
          <QrCode size={19} /> QR 보여주기
        </button>
        <button
          type="button"
          onClick={share}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-50 text-base font-semibold text-brand-700 active:bg-brand-100"
        >
          <Share2 size={18} /> 공유하기
        </button>
      </div>
      <button type="button" onClick={shareText} className="py-1 text-sm text-gray-500 underline-offset-4 active:underline">
        연락처 파일 대신 글로 보내기
      </button>
      {message && (
        <p role="status" className="text-center text-sm text-gray-600">
          {message}
        </p>
      )}

      <details className="group rounded-xl bg-gray-50 px-3 py-2">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-gray-600">
          보낼 정보 고르기
          <ChevronDown size={16} className="transition group-open:rotate-180" />
        </summary>
        <div className="mt-2 flex flex-wrap gap-1.5 pb-1">
          <span className="rounded-full bg-gray-900 px-3 py-1.5 text-sm text-white">이름</span>
          {OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => toggle(o.key)}
              aria-pressed={on[o.key]}
              className={`rounded-full px-3 py-1.5 text-sm ${
                on[o.key] ? "bg-brand-600 text-white" : "bg-white text-gray-500 shadow-card"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="pb-1 text-xs text-gray-400">메모와 명함 사진은 보내지 않아요. 항목이 많으면 QR이 촘촘해져 잘 안 찍힐 수 있어요.</p>
      </details>

      {showQr && <QrView card={card} onClose={() => setShowQr(false)} />}
    </div>
  );
}

// 전체 화면 QR: 상대방이 휴대폰 카메라로 찍으면 연락처 추가 화면이 뜬다
function QrView({ card, onClose }: { card: VcardPerson; onClose: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const vcard = toVcard(card);
  useEffect(() => {
    QRCode.toDataURL(vcard, { errorCorrectionLevel: "M", margin: 2, width: 720 })
      .then(setSrc)
      .catch(() => setError(true));
  }, [vcard]);

  // QR을 보여 주는 동안 화면이 꺼지지 않게 (지원하는 휴대폰만)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center bg-white" role="dialog" aria-label="내 명함 QR">
      <div className="flex w-full justify-end px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-700"
        >
          <X size={22} />
        </button>
      </div>
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 px-6 pb-10">
        <div className="text-center">
          <p className="text-2xl font-bold">{card.name}</p>
          <p className="mt-1 text-gray-500">{[card.company, card.title].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex aspect-square w-full items-center justify-center rounded-3xl border border-gray-200 p-3">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- 휴대폰 안에서 만든 QR 그림
            <img src={src} alt="내 명함 QR 코드" className="h-full w-full [image-rendering:pixelated]" />
          ) : error ? (
            <p className="text-sm text-red-600">QR을 만들지 못했어요. 보낼 정보를 줄여 보세요.</p>
          ) : (
            <Loader2 size={28} className="animate-spin text-gray-400" />
          )}
        </div>
        <p className="text-center text-sm leading-relaxed text-gray-600">
          상대방이 휴대폰 <b>카메라</b>로 이 QR을 찍으면
          <br />
          내 연락처를 바로 저장할 수 있어요.
          <br />
          <span className="text-gray-400">잘 안 찍히면 화면 밝기를 높여 주세요.</span>
        </p>
      </div>
    </div>
  );
}
