// AI가 대략 짚은 명함 네 변을, 사진 속 실제 경계선(종이와 배경의 밝기·색이 확 바뀌는 곳)에 맞춰 다듬는다.
// 화면·DB를 쓰지 않는 순수 계산 (브라우저·node 테스트 공용).
//
// 방법: 각 변을 따라 점 40개를 찍고, 점마다 변에 수직인 방향으로 안팎을 훑어
//       "안쪽 평균색 ↔ 바깥쪽 평균색" 차이가 큰 곳(경계)을 찾는다.
//       글자 줄 같은 가짜 경계에 속지 않도록 강한 경계 중 가장 바깥 것을 고르고,
//       점들이 한 직선 위에 모이는지(RANSAC) 확인한다. 확실하지 않은 변은 AI 값을 그대로 둔다.

export type Pt = { x: number; y: number };
type Line = { p: Pt; d: Pt }; // 점 p를 지나고 방향 d(단위 벡터)인 직선

const SAMPLES = 40;

function sub(a: Pt, b: Pt): Pt {
  return { x: a.x - b.x, y: a.y - b.y };
}
function norm(a: Pt): Pt {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
}

function intersect(a: Line, b: Line): Pt | null {
  const det = a.d.x * b.d.y - a.d.y * b.d.x;
  if (Math.abs(det) < 1e-6) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / det;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

// 점들에 가장 잘 맞는 직선 (주성분 방향)
function fitLine(points: Pt[]): Line {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { p: { x: mx, y: my }, d: { x: Math.cos(angle), y: Math.sin(angle) } };
}

const distToLine = (q: Pt, l: Line) => Math.abs((q.x - l.p.x) * l.d.y - (q.y - l.p.y) * l.d.x);

/**
 * quad: [왼쪽위, 오른쪽위, 오른쪽아래, 왼쪽아래] 픽셀 좌표 (AI 값)
 * 돌려주는 값: 다듬은 네 모서리와, 변마다 다듬었는지 여부. 결과가 이상하면 null.
 * fallbackMargin: 다듬지 못한 변은 이 비율만큼 바깥으로 넉넉히 (글자 잘림 방지)
 */
export function refineQuad(
  rgba: Uint8ClampedArray,
  W: number,
  H: number,
  quad: Pt[],
  fallbackMargin = 0.025,
): { quad: Pt[]; refined: boolean[] } | null {
  const center = {
    x: quad.reduce((s, p) => s + p.x, 0) / 4,
    y: quad.reduce((s, p) => s + p.y, 0) / 4,
  };
  const cardW = (Math.hypot(...Object.values(sub(quad[1], quad[0]))) + Math.hypot(...Object.values(sub(quad[2], quad[3])))) / 2;
  const cardH = (Math.hypot(...Object.values(sub(quad[3], quad[0]))) + Math.hypot(...Object.values(sub(quad[2], quad[1])))) / 2;
  const minSide = Math.min(cardW, cardH);
  // 훑는 폭: AI가 빗나가는 정도(사진의 약 3%, 명함 짧은 변의 12%)를 덮을 만큼
  const reach = Math.round(Math.max(0.12 * minSide, 0.03 * Math.max(W, H)));
  const win = Math.max(3, Math.round(0.012 * minSide)); // 안팎 평균을 낼 폭 (글자 획보다 넓게)

  const at = (x: number, y: number, c: number) => {
    const xi = Math.min(W - 1, Math.max(0, Math.round(x)));
    const yi = Math.min(H - 1, Math.max(0, Math.round(y)));
    return rgba[(yi * W + xi) * 4 + c];
  };

  const lines: Line[] = [];
  const refined: boolean[] = [];
  for (let e = 0; e < 4; e++) {
    const a = quad[e];
    const b = quad[(e + 1) % 4];
    const d = norm(sub(b, a));
    let n = { x: d.y, y: -d.x };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if ((mid.x - center.x) * n.x + (mid.y - center.y) * n.y < 0) n = { x: -n.x, y: -n.y }; // 바깥쪽을 향하게
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const aiLine: Line = { p: a, d };

    // 점마다 경계 후보 여러 개 (강한 봉우리 최대 4개)
    const cands: { q: Pt; k: number; s: number }[] = [];
    const total = reach * 2 + win * 2 + 1;
    for (let k = 0; k < SAMPLES; k++) {
      const f = 0.08 + (0.84 * k) / (SAMPLES - 1); // 모서리 근처(손가락·둥근 모서리)는 빼고
      const base = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      // 수직 방향 색 변화 (변 방향으로 3줄 평균해서 잡음 줄이기)
      const prof: number[][] = [[], [], []];
      for (let i = 0; i < total; i++) {
        const t = i - reach - win;
        for (let c = 0; c < 3; c++) {
          let v = 0;
          for (const s of [-2, 0, 2]) v += at(base.x + n.x * t + d.x * s, base.y + n.y * t + d.y * s, c);
          prof[c].push(v / 3);
        }
      }
      const pre = prof.map((p) => {
        const out = [0];
        for (const v of p) out.push(out[out.length - 1] + v);
        return out;
      });
      const mean = (c: number, i0: number, i1: number) => (pre[c][i1] - pre[c][i0]) / (i1 - i0);
      const scores: number[] = [];
      for (let t = -reach; t <= reach; t++) {
        const i = t + reach + win; // 프로필 안 위치
        let s2 = 0;
        for (let c = 0; c < 3; c++) {
          const diff = mean(c, i - win, i) - mean(c, i + 1, i + 1 + win);
          s2 += diff * diff;
        }
        scores.push(Math.sqrt(s2));
      }
      const max = Math.max(...scores);
      if (max < 18) continue; // 경계가 거의 안 보임 (흰 명함 + 흰 배경 등)
      const peaks: number[] = [];
      for (let j = 0; j < scores.length; j++) {
        if (scores[j] >= Math.max(18, 0.35 * max) && (j === 0 || scores[j] > scores[j - 1]) && (j === scores.length - 1 || scores[j] >= scores[j + 1])) {
          peaks.push(j);
        }
      }
      peaks.sort((p, q) => scores[q] - scores[p]);
      for (const j of peaks.slice(0, 4)) {
        const t = j - reach;
        cands.push({ q: { x: base.x + n.x * t, y: base.y + n.y * t }, k, s: scores[j] });
      }
    }

    // RANSAC: 변을 따라 가장 많은 지점에서 이어지는 직선 (명함 테두리는 끝에서 끝까지 이어짐)
    // 같은 수면 더 진한 경계, 그다음 더 바깥쪽
    const tol = Math.max(1.5, 0.006 * len);
    let best: Pt[] = [];
    let bestScore = -1;
    let bestStrength = 0;
    for (let i = 0; i < cands.length; i++) {
      for (let j = i + 1; j < cands.length; j++) {
        if (cands[i].k === cands[j].k) continue;
        const dir = norm(sub(cands[j].q, cands[i].q));
        if (Math.abs(dir.x * d.x + dir.y * d.y) < 0.985) continue; // AI 변과 각도가 너무 다르면 아님 (약 10도)
        const l: Line = { p: cands[i].q, d: dir };
        const perSample = new Map<number, { q: Pt; s: number }>();
        for (const c of cands) {
          if (distToLine(c.q, l) > tol) continue;
          const prev = perSample.get(c.k);
          if (!prev || c.s > prev.s) perSample.set(c.k, c);
        }
        const inl = [...perSample.values()];
        const strength = inl.reduce((sum, c) => sum + c.s, 0) / Math.max(1, inl.length);
        const outward = ((l.p.x - mid.x) * n.x + (l.p.y - mid.y) * n.y) / Math.max(1, reach);
        const score = inl.length + strength / 1000 + outward / 10000;
        if (score > bestScore) {
          bestScore = score;
          best = inl.map((c) => c.q);
          bestStrength = strength;
        }
      }
    }
    const ok = best.length >= SAMPLES * 0.45 && bestStrength >= 25;
    if (ok) {
      let l = fitLine(best);
      if (l.d.x * d.x + l.d.y * d.y < 0) l = { p: l.p, d: { x: -l.d.x, y: -l.d.y } };
      // 경계선 바로 위 픽셀은 배경과 섞여 있으니 안쪽으로 아주 조금(짧은 변의 0.5%) 들이기
      const inset = Math.max(1, 0.005 * minSide);
      lines.push({ p: { x: l.p.x - n.x * inset, y: l.p.y - n.y * inset }, d: l.d });
      refined.push(true);
    } else {
      // 다듬지 못한 변: AI 선을 바깥으로 살짝 밀어서 사용
      const push = fallbackMargin * (e % 2 === 0 ? cardH : cardW);
      lines.push({ p: { x: aiLine.p.x + n.x * push, y: aiLine.p.y + n.y * push }, d });
      refined.push(false);
    }
  }

  if (!refined.some(Boolean)) return null;
  // 모서리 = 이웃한 두 변의 교점 (모서리 i는 변 i-1과 변 i 사이)
  const out: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const p = intersect(lines[(i + 3) % 4], lines[i]);
    if (!p) return null;
    out.push(p);
  }
  // 안전장치: AI 값과 너무 다르면(크기 0.8배 미만·1.3배 초과, 모서리가 많이 움직임) 믿지 않음
  const area = (q: Pt[]) => {
    let s = 0;
    for (let i = 0; i < 4; i++) s += q[i].x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * q[i].y;
    return Math.abs(s) / 2;
  };
  const ratio = area(out) / area(quad);
  if (!(ratio > 0.8 && ratio < 1.3)) return null;
  if (out.some((p, i) => Math.hypot(p.x - quad[i].x, p.y - quad[i].y) > 0.25 * minSide + reach)) return null;
  return { quad: out, refined };
}
