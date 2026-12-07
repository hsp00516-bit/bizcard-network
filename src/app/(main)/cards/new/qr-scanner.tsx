"use client";

import { useEffect, useRef, useState } from "react";
import { ImageIcon, Loader2, X } from "lucide-react";
import type { CardInfo } from "@/lib/card";
import { parseContactQr } from "@/lib/contact-qr";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

// 휴대폰에 들어 있는 QR 읽기 기능(안드로이드 크롬)이 있으면 쓰고, 없으면 jsQR로 읽는다
async function makeReader(): Promise<(src: HTMLVideoElement | ImageBitmap, w: number, h: number) => Promise<string | null>> {
  const BD = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (BD) {
    try {
      const detector = new BD({ formats: ["qr_code"] });
      return async (src) => (await detector.detect(src))[0]?.rawValue ?? null;
    } catch {}
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return async (src, w, h) => {
    const scale = Math.min(1, 800 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height)?.data ?? null;
  };
}

// 상대방 연락처 QR 찍기 → 명함 항목으로 바꿔서 확인 화면으로
export function QrScanner({
  onResult,
  onClose,
}: {
  onResult: (info: CardInfo, text: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"starting" | "scanning" | "denied">("starting");
  const [notice, setNotice] = useState<string | null>(null);
  const done = useRef(false);
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  // 읽은 글자 처리: 연락처면 끝, 아니면 안내만 하고 계속 찍기
  const handleText = useRef((text: string) => {
    const r = parseContactQr(text);
    if ("info" in r) {
      done.current = true;
      onResultRef.current(r.info, text);
    } else {
      setNotice(`${r.error} (${r.text.slice(0, 60)}${r.text.length > 60 ? "…" : ""})`);
    }
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let lastText = "";

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        if (!stopped) setStatus("denied");
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => {});
      setStatus("scanning");
      const read = await makeReader();

      const tick = async () => {
        if (stopped || done.current) return;
        if (video.readyState >= 2 && video.videoWidth) {
          try {
            const text = await read(video, video.videoWidth, video.videoHeight);
            if (text && text !== lastText) {
              lastText = text;
              handleText.current(text);
            }
          } catch {}
        }
        timer = setTimeout(tick, 200);
      };
      tick();
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function fromAlbum(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    try {
      const bitmap = await createImageBitmap(file);
      const read = await makeReader();
      const text = await read(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
      if (text) handleText.current(text);
      else setNotice("사진에서 QR을 찾지 못했어요.");
    } catch {
      setNotice("사진을 열 수 없어요.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="QR 스캔">
      <div className="flex items-center justify-between px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <p className="pl-2 font-semibold">상대방 연락처 QR 찍기</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
        >
          <X size={22} />
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
        {status === "scanning" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="aspect-square w-[70%] max-w-xs rounded-3xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
          </div>
        )}
        {status === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 size={32} className="animate-spin text-white/70" />
          </div>
        )}
        {status === "denied" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-8 text-center">
            <p className="font-semibold">카메라를 쓸 수 없어요</p>
            <p className="text-sm text-white/70">
              크롬 주소창 왼쪽 아이콘 → 권한 → 카메라를 &lsquo;허용&rsquo;으로 바꾸거나, 아래 &lsquo;앨범에서 QR 사진 고르기&rsquo;를 써 주세요.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
        <p className="text-center text-sm text-white/80" role="status">
          {notice ?? "네모 안에 상대방 휴대폰의 연락처 QR을 맞춰 주세요"}
        </p>
        <button
          type="button"
          onClick={() => albumRef.current?.click()}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white/15 text-sm font-medium active:bg-white/25"
        >
          <ImageIcon size={17} /> 앨범에서 QR 사진 고르기
        </button>
        <input
          ref={albumRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            fromAlbum(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
