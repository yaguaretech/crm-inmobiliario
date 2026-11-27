"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import type { AguavistaLot, UnitStatus } from "@/lib/api/types";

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
    setView({ x: clamp(v.x + (v.w - w) / 2, 0, width - w), y: clamp(v.y + (v.h - h) / 2, 0, height - h), w, h });
  };

  const onDown = (e: PointerEvent) => {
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

  return (
    <div className={`relative ${className ?? ""}`}>
      <svg
        ref={svgRef}
        viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
        role="img"
        aria-label="Master plan"
        className="h-full w-full select-none bg-white"
        style={{ touchAction: "none", cursor: "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
      >
        <style>{"@keyframes mp-pulse{0%,100%{opacity:.95}50%{opacity:.2}}.mp-pulse{animation:mp-pulse 1.4s ease-in-out infinite}"}</style>
        <image href={imageUrl} width={width} height={height} />
        {placed.map((l) => {
          const isSel = l.unit_id === selected;
          const isDim = dimmedSet.has(l.unit_id);
          return (
            <polygon
              key={l.unit_id}
              data-unit-id={l.unit_id}
              data-status={l.status}
              points={pts(l.polygon!)}
              fill={LOT_COLOR[l.status]}
              fillOpacity={isDim ? 0.12 : l.status === "vendido" ? 0.6 : 0.8}
              stroke={isSel ? "#111" : "#222"}
              strokeWidth={isSel ? 4 : 1.5}
              strokeDasharray={l.approximate ? "5 3" : undefined}
              vectorEffect="non-scaling-stroke"
              style={{ cursor: onSelect ? "pointer" : "default" }}
              onClick={() => {
                if (drag.current?.moved) return;
                onSelect?.(l.unit_id);
              }}
            >
              <title>{`${l.kind === "lote" ? "Lote" : "Casa"} ${l.number} · Mz ${l.block} · ${l.status}`}</title>
            </polygon>
          );
        })}
        {sel && <polygon className="mp-pulse" points={pts(sel.polygon!)} fill="none" stroke="#e11d48" strokeWidth={10} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-1">
        <button type="button" aria-label="Acercar" onClick={() => zoom(0.7)} className="size-8 rounded-control bg-black/80 text-white hover:bg-black">
          +
        </button>
        <button type="button" aria-label="Alejar" onClick={() => zoom(1 / 0.7)} className="size-8 rounded-control bg-black/80 text-white hover:bg-black">
          −
        </button>
        <button type="button" onClick={() => setView(null)} className="h-8 rounded-control bg-black/80 px-3 text-xs font-medium text-white hover:bg-black">
          Restablecer
        </button>
      </div>
    </div>
  );
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));
