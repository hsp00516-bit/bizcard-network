// 브라우저에서 사진 속 명함만 잘라 반듯하게 펴고(원근 보정), 글자가 바로 서게 돌린다.
import type { CardCrop } from "@/lib/card";
import type { Picked } from "@/lib/image";
import { refineQuad } from "@/lib/card-edges";

type Pt = { x: number; y: number };

const MARGIN = 0.025; // 경계선을 못 찾은 변은, 모서리가 조금 빗나가도 글자가 잘리지 않게 바깥으로 2.5% 넉넉히
const MAX_SIDE = 1600;

// 네 점을 [왼쪽위, 오른쪽위, 오른쪽아래, 왼쪽아래] (사진에 보이는 방향 기준)으로 정렬
function orderCorners(pts: Pt[]): Pt[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4;
  const cy = pts.reduce((s, p) => s + p.y, 0) / 4;
  // 화면 좌표(y 아래로)에서 각도 오름차순 = 시계 방향
  const cw = [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let start = 0;
  cw.forEach((p, i) => {
    if (p.x + p.y < cw[start].x + cw[start].y) start = i;
  });
  return [0, 1, 2, 3].map((k) => cw[(start + k) % 4]);
}

function isConvex(q: Pt[]) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

// 명함은 직사각형이라, 비스듬히 찍어도 모서리 각도가 아주 뾰족하거나 평평하진 않다
function anglesLookLikeCard(q: Pt[]) {
  for (let i = 0; i < 4; i++) {
    const prev = q[(i + 3) % 4], cur = q[i], next = q[(i + 1) % 4];
    const ax = prev.x - cur.x, ay = prev.y - cur.y, bx = next.x - cur.x, by = next.y - cur.y;
    const deg = (Math.acos((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) * 180) / Math.PI;
    if (!(deg > 50 && deg < 130)) return false;
  }
  return true;
}

function polygonArea(q: Pt[]) {
  let s = 0;
  for (let i = 0; i < 4; i++) s += q[i].x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * q[i].y;
  return Math.abs(s) / 2;
}

// 8x8 연립방정식 풀기 (가우스 소거)
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

// 반듯한 사각형(dst) → 사진 속 비뚤어진 사각형(src)으로 가는 변환식
function homography(dst: Pt[], src: Pt[]) {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i];
    const { x: u, y: v } = src[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(A, b);
  return (x: number, y: number): [number, number] => {
    const w = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 명함만 잘라 반듯하게 편 JPEG를 만든다.
 * 모서리 정보가 이상하면 null (원본을 그대로 쓰면 됨).
 */
export async function cropCard(blob: Blob, crop: CardCrop): Promise<Blob | null> {
  const bitmap = await createImageBitmap(blob);
  const W = bitmap.width;
  const H = bitmap.height;

  // 0~1000 → 픽셀, 순서 정리, 바깥으로 살짝 넓히기
  const raw = orderCorners(crop.corners.map((p) => ({ x: (p.x / 1000) * W, y: (p.y / 1000) * H })));
  const area = polygonArea(raw);
  // 모양이 명함 같지 않거나, 너무 작거나(잘못 찾음), 사진을 꽉 채우면(자를 필요 없음) 자르지 않음
  if (!isConvex(raw) || !anglesLookLikeCard(raw) || area < W * H * 0.04 || area > W * H * 0.97) {
    bitmap.close();
    return null;
  }
  // 원본 픽셀 읽기
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = W;
  srcCanvas.height = H;
  const sctx = srcCanvas.getContext("2d");
  if (!sctx) return null;
  sctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const src = sctx.getImageData(0, 0, W, H).data;

  // AI가 짚은 모서리를 사진 속 실제 경계선에 맞춰 다듬기 (못 찾은 변만 바깥으로 넉넉히)
  let refined: Pt[] | null = null;
  try {
    refined = refineQuad(src, W, H, raw, MARGIN)?.quad ?? null;
  } catch {
    refined = null;
  }
  const cx = raw.reduce((s, p) => s + p.x, 0) / 4;
  const cy = raw.reduce((s, p) => s + p.y, 0) / 4;
  const q = (refined ?? raw.map((p) => ({ x: cx + (p.x - cx) * (1 + MARGIN * 2), y: cy + (p.y - cy) * (1 + MARGIN * 2) }))).map((p) => ({
    x: Math.min(W - 1, Math.max(0, p.x)),
    y: Math.min(H - 1, Math.max(0, p.y)),
  }));

  // 결과 크기: 마주 보는 변 중 긴 쪽 기준
  let outW = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let outH = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const scale = Math.min(1, MAX_SIDE / Math.max(outW, outH));
  outW = Math.max(1, Math.round(outW * scale));
  outH = Math.max(1, Math.round(outH * scale));

  // 결과 픽셀마다 원본 위치를 계산해 색을 가져옴 (부드럽게: 주변 4픽셀 섞기)
  const map = homography(
    [{ x: 0, y: 0 }, { x: outW, y: 0 }, { x: outW, y: outH }, { x: 0, y: outH }],
    q,
  );
  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext("2d");
  if (!octx) return null;
  const out = octx.createImageData(outW, outH);
  const o = out.data;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const [sx, sy] = map(x + 0.5, y + 0.5);
      const x0 = Math.min(W - 2, Math.max(0, Math.floor(sx)));
      const y0 = Math.min(H - 2, Math.max(0, Math.floor(sy)));
      const fx = Math.min(1, Math.max(0, sx - x0));
      const fy = Math.min(1, Math.max(0, sy - y0));
      const i00 = (y0 * W + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + W * 4;
      const i11 = i01 + 4;
      const k = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
        const bottom = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
        o[k + c] = top * (1 - fy) + bottom * fy;
      }
      o[k + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);

  // 글자가 바로 서도록 돌리기
  const turn = { up: 0, right: -90, down: 180, left: 90 }[crop.textTop];
  let finalCanvas = outCanvas;
  if (turn !== 0) {
    const r = document.createElement("canvas");
    const sideways = Math.abs(turn) === 90;
    r.width = sideways ? outH : outW;
    r.height = sideways ? outW : outH;
    const rctx = r.getContext("2d");
    if (!rctx) return null;
    rctx.translate(r.width / 2, r.height / 2);
    rctx.rotate((turn * Math.PI) / 180);
    rctx.drawImage(outCanvas, -outW / 2, -outH / 2);
    finalCanvas = r;
  }

  return new Promise((resolve) => finalCanvas.toBlob((b) => resolve(b), "image/jpeg", 0.9));
}

/**
 * 원본 사진(picked)에서 명함만 잘라낸 사진을 만든다.
 * 실패하거나 자를 필요가 없으면 원본을 그대로 돌려준다.
 */
export async function withCrop(picked: Picked, crop: CardCrop | null): Promise<Picked> {
  if (!crop) return picked;
  try {
    const blob = await cropCard(picked.blob, crop);
    if (!blob) return picked;
    return { blob, url: URL.createObjectURL(blob), original: { blob: picked.blob, url: picked.url } };
  } catch {
    return picked;
  }
}
