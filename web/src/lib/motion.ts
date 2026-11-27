"use client";

import { useEffect, useRef, useState } from "react";

export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Eases a number from its previous value to `target` (instant with reduced motion).
 * With `fromZero`, the first value also counts up from 0.
 */
export function useCountUp(target: number, duration = 650, fromZero = false) {
  const [value, setValue] = useState(fromZero ? 0 : target);
  const from = useRef(fromZero ? 0 : target);
  useEffect(() => {
    const start = from.current;
    if (start === target || prefersReducedMotion()) {
      from.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      const v = start + (target - start) * eased;
      setValue(v);
      from.current = v;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/** True during the first `ms` after mount: lets a list stagger in once, not on every refetch. */
export function useFirstMount(ms = 1200) {
  const [first, setFirst] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setFirst(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return first;
}
