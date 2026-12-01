import type { Branding } from "@/lib/api/types";

/**
 * Applies an organization's brand as CSS variables. Colors come from organizations.settings;
 * if the configured ink does not contrast enough with the brand color, pick black or white.
 */
function luminance(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

export function contrast(a: string, b: string): number | null {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function brandVars(b: Pick<Branding, "primary" | "primary_ink" | "accent">): Record<string, string> {
  if (luminance(b.primary) === null) return {};
  const inkOk = (contrast(b.primary, b.primary_ink) ?? 0) >= 4.5;
  const ink = inkOk ? b.primary_ink : (contrast(b.primary, "#ffffff") ?? 0) >= (contrast(b.primary, "#111111") ?? 0) ? "#ffffff" : "#111111";
  const accent = b.accent && luminance(b.accent) !== null ? b.accent : b.primary;
  // Brand-colored text on white (links, active items): the first of primary / accent that reads, else near-black.
  const text = [b.primary, accent].find((c) => (contrast(c, "#ffffff") ?? 0) >= 4.5) ?? "#1b1c1a";
  return { "--brand": b.primary, "--brand-ink": ink, "--brand-accent": accent, "--brand-text": text };
}

/** Product-neutral name, used until an organization's brand is known. */
export const DEFAULT_TITLE = "Gestión inmobiliaria";

type BrandInput = Pick<Branding, "primary" | "primary_ink" | "accent"> & Partial<Pick<Branding, "display_name">>;

/** Applies the brand colors and uses the organization's name as the browser tab title. */
export function applyBrand(b: BrandInput | null) {
  const root = document.documentElement;
  for (const k of ["--brand", "--brand-ink", "--brand-accent", "--brand-text"]) root.style.removeProperty(k);
  document.title = b?.display_name || DEFAULT_TITLE;
  if (!b) return;
  for (const [k, v] of Object.entries(brandVars(b))) root.style.setProperty(k, v);
}
