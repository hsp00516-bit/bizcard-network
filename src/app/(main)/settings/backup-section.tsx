"use client";

import { useState } from "react";
import { FileSpreadsheet, FolderArchive, Loader2 } from "lucide-react";
import { todayKst } from "@/lib/follow-up";

// 데이터 백업: 엑셀(모든 기록) + 명함 사진 ZIP (사진은 브라우저에서 묶음)
export function BackupSection() {
  const [zipping, setZipping] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function downloadPhotos() {
    setMessage(null);
    setZipping("사진 목록 받는 중…");
    try {
      const res = await fetch("/api/backup/photos");
      const data = (await res.json()) as { photos?: { file: string; url: string }[]; error?: string };
      if (!res.ok || !data.photos) throw new Error(data.error ?? "사진 목록을 받지 못했어요.");
      if (data.photos.length === 0) {
        setMessage({ text: "저장된 명함 사진이 없어요." });
        return;
      }
      const { zipSync } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      let failed = 0;
      for (let i = 0; i < data.photos.length; i++) {
        const p = data.photos[i];
        setZipping(`사진 받는 중… ${i + 1} / ${data.photos.length}`);
        try {
          const r = await fetch(p.url);
          if (!r.ok) throw new Error();
          files[p.file] = new Uint8Array(await r.arrayBuffer());
        } catch {
          failed++;
        }
      }
      setZipping("묶는 중…");
      // 사진은 이미 압축된 JPG라 다시 압축하지 않음(level 0) → 빠름
      const zip = zipSync(files, { level: 0 });
      const blob = new Blob([zip as BlobPart], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `명함네트워크_사진_${todayKst()}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setMessage({
        text: `사진 ${Object.keys(files).length}장을 받았어요.${failed ? ` (${failed}장은 받지 못했어요)` : ""}`,
        error: failed > 0,
      });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "사진을 받지 못했어요.", error: true });
    } finally {
      setZipping(null);
    }
  }

  return (
    <div className="card flex flex-col gap-3 p-4">
      <a
        href="/api/backup/excel"
        download
        className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700"
      >
        <FileSpreadsheet size={17} /> 엑셀로 받기 (사람·명함 이력·만남·관계)
      </a>
      <button
        type="button"
        onClick={downloadPhotos}
        disabled={zipping !== null}
        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50 disabled:opacity-60"
      >
        {zipping ? <Loader2 size={17} className="animate-spin" /> : <FolderArchive size={17} />}
        {zipping ?? "명함 사진 ZIP으로 받기"}
      </button>
      {message && (
        <p role="status" className={`text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>
          {message.text}
        </p>
      )}
      <p className="text-xs text-gray-400">
        메모까지 모두 들어 있는 파일이에요. 내 PC나 내 구글 드라이브처럼 안전한 곳에 보관하고, 다른 사람에게 보내지 마세요.
      </p>
    </div>
  );
}
