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
  const svgRef = useRef<SVGSVGElement>(null);
  // The camera keeps the box's own shape (height / width), so the plan fills a tall phone
  // screen instead of shrinking to a strip in the middle of it.
  const [ratio, setRatio] = useState(height / width);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      if (r.width > 0 && r.height > 0) setRatio(r.height / r.width);
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  const placed = lots.filter((l) => l.polygon && l.polygon.length >= 3);
  // Home view: the lots with some margin, not the whole sheet (title block and legend).
  const lotBox = useMemo(() => {
    const xs = placed.flatMap((l) => l.polygon!.map((p) => p[0]! * width));
    const ys = placed.flatMap((l) => l.polygon!.map((p) => p[1]! * height));
    if (xs.length === 0) return { x: 0, y: 0, w: width, h: height };
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = 0.06 * Math.max(x1 - x0, y1 - y0);
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lots, width, height]);
  const full = useMemo<View>(() => {
    const w = Math.max(lotBox.w, lotBox.h / ratio);
    const h = w * ratio;
    return { x: lotBox.x + (lotBox.w - w) / 2, y: lotBox.y + (lotBox.h - h) / 2, w, h };
  }, [lotBox, ratio]);
  const maxW = Math.max(full.w, width);
  const minW = width / 12;
  /** Keeps a view on the sheet; a view wider than the sheet stays centered on it. */
  const fit = (x: number, y: number, w: number): View => {
    const h = w * ratio;
    return { x: w >= width ? (width - w) / 2 : clamp(x, 0, width - w), y: h >= height ? (height - h) / 2 : clamp(y, 0, height - h), w, h };
  };

  const [view, setView] = useState<View | null>(null);
  // A view from before a resize keeps its center and width, with the new shape.
  const v = view ? (Math.abs(view.h / view.w - ratio) < 1e-3 ? view : fit(view.x, view.y + (view.h - view.w * ratio) / 2, view.w)) : full;
  const dimmedSet = useMemo(() => new Set(dimmed), [dimmed]);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  // Fingers on the plan, for pinch zoom.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; mx: number; my: number; view: View } | null>(null);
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

  /** Zooms to width `w` keeping the sheet point under (fx, fy) — fractions of the box — in place. */
  const zoomAround = (from: View, w: number, fx: number, fy: number): View => {
    const nw = Math.min(maxW, Math.max(minW, w));
    return fit(from.x + (from.w - nw) * fx, from.y + (from.h - nw * ratio) * fy, nw);
  };
  const zoomRef = useRef(zoomAround);
  zoomRef.current = zoomAround;

  // Wheel zoom around the cursor (non-passive so the page does not scroll).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const cur = viewRef.current;
      const factor = e.deltaY < 0 ? 0.85 : 1 / 0.85;
      setView(zoomRef.current(cur, cur.w * factor, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const zoom = (factor: number) => animateTo(zoomAround(v, v.w * factor, 0.5, 0.5), 320);

  const onDown = (e: PointerEvent) => {
    cancelAnimationFrame(tween.current);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size === 2) {
      // Second finger: from here on it is a pinch, and no lot gets selected on release.
      const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: v };
      if (drag.current) drag.current.moved = true;
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false };
  };
  const onMove = (e: PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = svg.getBoundingClientRect();
    const p = pinch.current;
    if (p && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (!d || !p.d) return;
      // Zoom around where the pinch started, then follow the fingers' midpoint.
      const z = zoomAround(p.view, p.view.w * (p.d / d), (p.mx - r.left) / r.width, (p.my - r.top) / r.height);
      const mx = (a.x + b.x) / 2 - p.mx;
      const my = (a.y + b.y) / 2 - p.my;
      setView(fit(z.x - (mx / r.width) * z.w, z.y - (my / r.height) * z.h, z.w));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (!d.moved) return;
    setView(fit(d.vx - (dx / r.width) * v.w, d.vy - (dy / r.height) * v.h, v.w));
  };
  const onUp = (e: PointerEvent) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    if (touches.current.size === 1) {
      // One finger left after a pinch: keep panning from where it is.
      const [t] = [...touches.current.values()] as [{ x: number; y: number }];
      drag.current = { x: t.x, y: t.y, vx: viewRef.current.x, vy: viewRef.current.y, moved: true };
      return;
    }
    setTimeout(() => (drag.current = null), 0);
  };

  const pts = (poly: Array<number[]>) => poly.map(([x, y]) => `${x! * width},${y! * height}`).join(" ");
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
    const w = Math.min(width / 2.6, (height / 2.6) / ratio);
    const t = setTimeout(() => {
      flew.current = true;
      animateTo(fit(cx - w / 2, cy - (w * ratio) / 2, w), 900);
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
        onPointerCancel={onUp}
        onPointerLeave={(e) => e.pointerType === "mouse" && onUp(e)}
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
        <button type="button" aria-label="Acercar" onClick={() => zoom(0.7)} className="press size-10 rounded-control text-lg md:size-8 md:text-base bg-black/80 text-white transition-colors hover:bg-black">
          +
        </button>
        <button type="button" aria-label="Alejar" onClick={() => zoom(1 / 0.7)} className="press size-10 rounded-control text-lg md:size-8 md:text-base bg-black/80 text-white transition-colors hover:bg-black">
          −
        </button>
        <button type="button" onClick={() => animateTo(null)} className="press h-10 rounded-control bg-black/80 px-3 text-xs md:h-8 font-medium text-white transition-colors hover:bg-black">
          Restablecer
        </button>
      </div>
    </div>
  );
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));
