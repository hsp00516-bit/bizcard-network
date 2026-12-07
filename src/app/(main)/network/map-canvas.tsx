"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from "react-force-graph-2d";
import { ChevronRight, Maximize2, X } from "lucide-react";
import type { MapLink, MapPerson } from "./types";

type GNode = { id: string; name: string; color: string; isMe: boolean; person: MapPerson | null };
type GLink = MapLink;
type N = NodeObject<GNode>;
type L = LinkObject<GNode, GLink>;

const NO_COLOR = "#9CA3AF"; // 분류 안 된 사람
const ME_COLOR = "#1D4ED8";

// 그리기 도구가 선의 양 끝을 사람 정보로 바꿔 넣으므로 id만 꺼내는 도우미
const idOf = (v: unknown) =>
  typeof v === "object" && v !== null ? String((v as { id: unknown }).id) : String(v);

// d3 힘 설정용 최소 타입 (도구 타입이 any 덩어리라 필요한 것만)
type LinkForce = { distance(fn: (l: L) => number): LinkForce; strength(fn: (l: L) => number): LinkForce };
type ChargeForce = { strength(v: number): ChargeForce };

export function MapCanvas({ people, relations }: { people: MapPerson[]; relations: MapLink[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<N, L> | undefined>(undefined);
  const fitted = useRef(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // 화면 크기에 맞춰 지도 크기 정하기 (휴대폰 돌릴 때도)
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const graph = useMemo(() => {
    const nodes: GNode[] = [
      { id: "me", name: "나", color: ME_COLOR, isMe: true, person: null },
      ...people.map((p) => ({ id: p.id, name: p.name, color: p.color ?? NO_COLOR, isMe: false, person: p })),
    ];
    // 나를 가운데에 고정
    (nodes[0] as N).fx = 0;
    (nodes[0] as N).fy = 0;

    const linkedToMe = new Set(
      relations.flatMap((r) => (r.source === "me" ? [r.target] : r.target === "me" ? [r.source] : [])),
    );
    const meLinks: GLink[] = people
      .filter((p) => !linkedToMe.has(p.id))
      .map((p) => ({ source: "me", target: p.id, kind: "me", types: [] }));
    return { nodes, links: [...meLinks, ...relations.map((r) => ({ ...r, types: [...r.types] }))] };
  }, [people, relations]);

  // 선택한 사람과 직접 이어진 사람들 (나머지는 흐리게)
  const neighbors = useMemo(() => {
    if (!selected) return null;
    const set = new Set([selected]);
    for (const l of graph.links as L[]) {
      if (l.kind === "me") continue;
      const a = idOf(l.source);
      const b = idOf(l.target);
      if (a === selected) set.add(b);
      if (b === selected) set.add(a);
    }
    return set;
  }, [selected, graph]);

  // 퍼지는 힘: 나와의 옅은 선은 길고 느슨하게, 실제 관계선은 짧고 단단하게
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg || !size) return;
    (fg.d3Force("link") as unknown as LinkForce | undefined)
      ?.distance((l) => (l.kind === "me" ? 90 : 40))
      .strength((l) => (l.kind === "me" ? 0.08 : 0.5));
    (fg.d3Force("charge") as unknown as ChargeForce | undefined)?.strength(-90);
    fg.d3ReheatSimulation();
  }, [size, graph]);

  const sel = selected ? graph.nodes.find((n) => n.id === selected)?.person ?? null : null;
  const selRelations = useMemo(() => {
    if (!selected) return [];
    const nameOf = new Map(graph.nodes.map((n) => [n.id, n.name]));
    return (graph.links as L[])
      .filter((l) => l.kind !== "me" && (idOf(l.source) === selected || idOf(l.target) === selected))
      .map((l) => {
        const other = idOf(l.source) === selected ? idOf(l.target) : idOf(l.source);
        return { name: nameOf.get(other) ?? "", types: l.types, ai: l.kind === "ai" };
      });
  }, [selected, graph]);

  const dim = (id: string) => neighbors !== null && !neighbors.has(id);

  return (
    <div
      ref={boxRef}
      className="relative h-[calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] touch-none overflow-hidden bg-gray-50"
    >
      {size && (
        <ForceGraph2D<GNode, GLink>
          ref={fgRef}
          width={size.w}
          height={size.h}
          graphData={graph}
          backgroundColor="#F9FAFB"
          cooldownTicks={150}
          onEngineStop={() => {
            if (fitted.current) return;
            fitted.current = true;
            fgRef.current?.zoomToFit(400, 40);
          }}
          linkColor={(l) => {
            const faded = selected !== null && idOf(l.source) !== selected && idOf(l.target) !== selected;
            if (l.kind === "me") return faded ? "rgba(156,163,175,0.08)" : "rgba(156,163,175,0.3)";
            if (l.kind === "ai") return faded ? "rgba(139,92,246,0.15)" : "#8B5CF6";
            return faded ? "rgba(55,65,81,0.12)" : "#374151";
          }}
          linkWidth={(l) => (l.kind === "me" ? 0.5 : 1.6)}
          linkLineDash={(l) => (l.kind === "ai" ? [4, 3] : null)}
          nodeCanvasObject={(node, ctx, scale) => {
            const n = node as N;
            const r = n.isMe ? 9 : 6;
            const faded = dim(String(n.id));
            ctx.globalAlpha = faded ? 0.2 : 1;
            ctx.beginPath();
            ctx.arc(n.x ?? 0, n.y ?? 0, r, 0, 2 * Math.PI);
            ctx.fillStyle = n.color;
            ctx.fill();
            if (n.id === selected) {
              ctx.lineWidth = 2.5 / scale;
              ctx.strokeStyle = "#111827";
              ctx.stroke();
            }
            if (n.isMe) {
              ctx.fillStyle = "#fff";
              ctx.font = "bold 8px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText("나", n.x ?? 0, n.y ?? 0);
            } else if (scale > 0.6) {
              // 이름: 확대해도 글자 크기가 일정하게
              const fs = 12 / scale;
              ctx.font = `${fs}px sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              ctx.lineWidth = 3 / scale;
              ctx.strokeStyle = "rgba(249,250,251,0.9)";
              ctx.strokeText(n.name, n.x ?? 0, (n.y ?? 0) + r + 2 / scale);
              ctx.fillStyle = "#1F2937";
              ctx.fillText(n.name, n.x ?? 0, (n.y ?? 0) + r + 2 / scale);
            }
            ctx.globalAlpha = 1;
          }}
          nodePointerAreaPaint={(node, color, ctx) => {
            // 손가락으로 누르기 쉽게 눌리는 범위를 넉넉하게
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(node.x ?? 0, node.y ?? 0, 14, 0, 2 * Math.PI);
            ctx.fill();
          }}
          onNodeClick={(node) => setSelected(node.isMe ? null : String(node.id))}
          onBackgroundClick={() => setSelected(null)}
        />
      )}

      <button
        type="button"
        onClick={() => fgRef.current?.zoomToFit(400, 40)}
        aria-label="전체 보기"
        className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm active:bg-gray-100"
      >
        <Maximize2 size={18} />
      </button>

      {!sel && (
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/80 px-2.5 py-1 text-xs text-gray-500">
          두 손가락으로 확대 · 사람을 누르면 정보
        </p>
      )}

      {sel && (
        <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-lg">
          <div className="flex items-start gap-3">
            <span
              className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: sel.color ?? NO_COLOR }}
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{sel.name}</p>
              <p className="truncate text-sm text-gray-500">
                {[sel.company, sel.title].filter(Boolean).join(" · ") || "소속 정보 없음"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="닫기"
              className="-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{sel.orgLabel ?? "조직 유형 없음"}</span>
            {sel.role && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{sel.role}</span>}
            {sel.expertise.map((e) => (
              <span key={e} className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                {e}
              </span>
            ))}
          </div>

          <p className="mt-2 text-sm text-gray-600">
            {selRelations.length === 0
              ? "아직 기록된 관계가 없어요"
              : selRelations
                  .map((r) => `${r.name}${r.types.length ? `(${r.types.join("·")})` : ""}${r.ai ? " – AI 추천" : ""}`)
                  .join(", ")}
          </p>

          <Link
            href={`/people/${sel.id}`}
            className="mt-3 flex h-11 items-center justify-center gap-1 rounded-xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700"
          >
            상세 보기 <ChevronRight size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
