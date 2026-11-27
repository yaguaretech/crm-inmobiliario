import type { Channel, CreatedVia, UnitKind, UnitStatus } from "@/lib/api/types";

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

/** "hace 3 días", "ayer", "hoy". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "recién";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}

export function daysSince(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  return Math.floor((now - new Date(iso).getTime()) / 86_400_000);
}

export function money(amount: number | null | undefined, currency: string): string {
  if (amount === null || amount === undefined) return "Consultar";
  const n = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(amount);
  const sym = currency === "USD" ? "US$" : currency === "PYG" ? "₲" : "$";
  return `${sym} ${n}`;
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  web: "Web",
  referido: "Referido",
  otro: "Otro",
};

export const CREATED_VIA_LABEL: Record<CreatedVia, string> = { formulario: "Formulario", ia: "Asistente IA", import: "Importación" };

export const UNIT_KIND_LABEL: Record<UnitKind, string> = {
  lote: "Lote",
  casa: "Casa",
  departamento: "Departamento",
  duplex: "Dúplex",
  monoambiente: "Monoambiente",
  local: "Local",
  oficina: "Oficina",
  deposito: "Depósito",
};

export const UNIT_STATUS_LABEL: Record<UnitStatus, string> = { disponible: "Disponible", reservado: "Reservado", vendido: "Vendido" };

/** Lead without contact for this many days shows a warning. */
export const STALE_DAYS = 7;
