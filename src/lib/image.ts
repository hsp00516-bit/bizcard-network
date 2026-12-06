// 브라우저에서 사진을 줄여서 JPEG로 만든다 (휴대폰 사진은 용량이 크기 때문)
// 긴 변을 maxSide 픽셀로 맞추고, 글자가 잘 보이도록 화질은 높게 유지한다.
export async function resizeImage(
  file: File,
  maxSide = 1600,
  quality = 0.88,
): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("이 사진 형식은 열 수 없어요. JPG나 PNG 사진으로 골라 주세요.");
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("사진을 처리할 수 없어요.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("사진을 처리할 수 없어요."))),
      "image/jpeg",
      quality,
    ),
  );
}

// 화면에 올린 사진 한 장. 명함만 잘라냈으면 original에 원래 사진을 보관한다.
export type Photo = { blob: Blob; url: string };
export type Picked = Photo & { original?: Photo };

export function revokePicked(p: Picked | null | undefined) {
  if (!p) return;
  URL.revokeObjectURL(p.url);
  if (p.original) URL.revokeObjectURL(p.original.url);
}

// 사진을 시계 방향으로 90도 돌린 JPEG를 만든다
export async function rotateClockwise(blob: Blob, quality = 0.9): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.height;
  canvas.height = bitmap.width;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("사진을 돌릴 수 없어요.");
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("사진을 돌릴 수 없어요."))), "image/jpeg", quality),
  );
}
