"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import type { AguavistaLot, UnitStatus } from "@/lib/api/types";
import { prefersReducedMotion, useFirstMount } from "@/lib/motion";

/**
 * Interactive master plan, ported from the Oct demo (demo-ia/components/MasterPlan.tsx).
 * Polygons are normalized (0–1) over the plan image; the image and its size come from the
 * module config, so nothing about Aguavista is hardcoded here.
 */
export const LOT_COLOR: Record<UnitStatus, string> = { disponible: "#22c55e", reservado: "#FFD500", vendido: "#6b7280" };

type View = { x: number; y: number; w: number; h: number };

export function MasterPlan({
  imageUrl,
  width,
  height,
  lots,
  dimmed = [],
  selected,
  onSelect,
  className,
}: {
  imageUrl: string;
  width: number;
  height: number;
  lots: AguavistaLot[];
  dimmed?: string[];
  selected?: string | null;
  onSelect?: (unitId: string) => void;
  className?: string;
}) {
  const full = useMemo<View>(() => ({ x: 0, y: 0, w: width, h: height }), [width, height]);
  const [view, setView] = useState<View | null>(null);
  const v = view ?? full;
  const dimmedSet = useMemo(() => new Set(dimmed), [dimmed]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const viewRef = useRef(v);
  viewRef.current = v;
  const entering = useFirstMount(1500);
  const tween = useRef(0);

  /** Glides the camera to a view instead of jumping (instant with reduced motion). */
  const animateTo = (to: View | null, duration = 480) => {
    cancelAnimationFrame(tween.current);
    const target = to ?? full;
    const from = viewRef.current;
    if (prefersReducedMotion()) return setView(to);
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - p, 4);
      const mix = (a: number, b: number) => a + (b - a) * e;
      setView({ x: mix(from.x, target.x), y: mix(from.y, target.y), w: mix(from.w, target.w), h: mix(from.h, target.h) });
      if (p < 1) tween.current = requestAnimationFrame(step);
      else setView(to);
    };
    tween.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(tween.current), []);

  // Wheel zoom around the cursor (non-passive so the page does not scroll).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const cur = viewRef.current;
      const factor = e.deltaY < 0 ? 0.85 : 1 / 0.85;
      const w = Math.min(width, Math.max(width / 12, cur.w * factor));
      const h = w * (height / width);
      const fx = (e.clientX - r.left) / r.width;
      const fy = (e.clientY - r.top) / r.height;
      setView({ x: clamp(cur.x + (cur.w - w) * fx, 0, width - w), y: clamp(cur.y + (cur.h - h) * fy, 0, height - h), w, h });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [width, height]);

  const zoom = (factor: number) => {
    const w = Math.min(width, Math.max(width / 12, v.w * factor));
    const h = w * (height / width);
    animateTo({ x: clamp(v.x + (v.w - w) / 2, 0, width - w), y: clamp(v.y + (v.h - h) / 2, 0, height - h), w, h }, 320);
  };

  const onDown = (e: PointerEvent) => {
    cancelAnimationFrame(tween.current);
    drag.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    const svg = svgRef.current;
    if (!d || !svg) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (!d.moved) return;
    const r = svg.getBoundingClientRect();
    setView({ ...v, x: clamp(d.vx - (dx / r.width) * v.w, 0, width - v.w), y: clamp(d.vy - (dy / r.height) * v.h, 0, height - v.h) });
  };
  const onUp = () => setTimeout(() => (drag.current = null), 0);

  const pts = (poly: Array<number[]>) => poly.map(([x, y]) => `${x! * width},${y! * height}`).join(" ");
  const placed = lots.filter((l) => l.polygon && l.polygon.length >= 3);
  const sel = placed.find((l) => l.unit_id === selected);

  // Lots settle in block by block, like the plan being filled.
  const delays = useMemo(() => {
    const blocks = [...new Set(lots.map((l) => l.block))].sort((a, b) => String(a).localeCompare(String(b), "es", { numeric: true }));
    return new Map(lots.map((l) => [l.unit_id, blocks.indexOf(l.block) * 70 + (Number(l.number) % 10) * 14]));
  }, [lots]);

  // Arriving with a lot already chosen (a shared link, "Ver en el master plan"): fly to it.
  const initial = useRef(selected);
  const flew = useRef(false);
  useEffect(() => {
    if (flew.current || !sel || sel.unit_id !== initial.current) return;
    const xs = sel.polygon!.map((p) => p[0]! * width);
    const ys = sel.polygon!.map((p) => p[1]! * height);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const w = width / 2.6;
    const h = w * (height / width);
    const t = setTimeout(() => {
      flew.current = true;
      animateTo({ x: clamp(cx - w / 2, 0, width - w), y: clamp(cy - h / 2, 0, height - h), w, h }, 900);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.unit_id]);

  return (
    <div className={`relative ${className ?? ""}`}>
      <svg
        ref={svgRef}
        viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
        role="img"
        aria-label="Master plan"
        className={`h-full w-full select-none bg-white ${entering ? "mp-enter" : ""}`}
        style={{ touchAction: "none", cursor: "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
      >
        <image href={imageUrl} width={width} height={height} />
        {placed.map((l) => {
          const isSel = l.unit_id === selected;
          const isDim = dimmedSet.has(l.unit_id);
          return (
            <polygon
              key={l.unit_id}
              data-unit-id={l.unit_id}
              data-status={l.status}
              className="mp-lot"
              points={pts(l.polygon!)}
              fill={LOT_COLOR[l.status]}
              fillOpacity={isDim ? 0.12 : l.status === "vendido" ? 0.6 : 0.8}
              stroke={isSel ? "#111" : "#222"}
              strokeWidth={isSel ? 4 : 1.5}
              strokeDasharray={l.approximate ? "5 3" : undefined}
              vectorEffect="non-scaling-stroke"
              style={{ cursor: onSelect ? "pointer" : "default", ["--d" as string]: `${delays.get(l.unit_id) ?? 0}ms` }}
              onClick={() => {
                if (drag.current?.moved) return;
                onSelect?.(l.unit_id);
              }}
            >
              <title>{`${l.kind === "lote" ? "Lote" : "Casa"} ${l.number} · Mz ${l.block} · ${l.status}`}</title>
            </polygon>
          );
        })}
        {sel && (
          <g key={sel.unit_id} pointerEvents="none" className="anim-fade">
            <polygon points={pts(sel.polygon!)} fill="none" stroke="#fff" strokeWidth={9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <polygon className="mp-march" points={pts(sel.polygon!)} fill="none" stroke="#111" strokeWidth={4} strokeDasharray="10 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-1">
        <button type="button" aria-label="Acercar" onClick={() => zoom(0.7)} className="press size-8 rounded-control bg-black/80 text-white transition-colors hover:bg-black">
          +
        </button>
        <button type="button" aria-label="Alejar" onClick={() => zoom(1 / 0.7)} className="press size-8 rounded-control bg-black/80 text-white transition-colors hover:bg-black">
          −
        </button>
        <button type="button" onClick={() => animateTo(null)} className="press h-8 rounded-control bg-black/80 px-3 text-xs font-medium text-white transition-colors hover:bg-black">
          Restablecer
        </button>
      </div>
    </div>
  );
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));
