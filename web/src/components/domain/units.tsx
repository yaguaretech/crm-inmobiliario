"use client";

import Link from "next/link";
import { useState } from "react";

import { Card, EmptyState, Pill, type Tone } from "@/components/ui";
import type { Unit, UnitStatus } from "@/lib/api/types";
import { cn, money, UNIT_KIND_LABEL, UNIT_STATUS_LABEL } from "@/lib/format";

const STATUS_TONE: Record<UnitStatus, Tone> = { disponible: "ok", reservado: "warn", vendido: "neutral" };

export function UnitStatusPill({ status }: { status: UnitStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{UNIT_STATUS_LABEL[status]}</Pill>;
}

export function UnitTable({ units, showCity = true }: { units: Unit[]; showCity?: boolean }) {
  if (units.length === 0)
    return (
      <Card>
        <EmptyState title="No hay unidades con estos filtros" />
      </Card>
    );
  return (
    <>
      {/* Phones: photo, title, price and status in one tappable row. */}
      <Card className="md:hidden">
        <ul>
          {units.map((u, i) => (
            <li key={u.id} style={{ ["--i" as string]: i }} className="anim-rise border-b border-rule last:border-0">
              <Link href={`/catalogo/unidad/${u.id}`} className="flex items-center gap-3 px-3 py-2.5 active:bg-raised">
                {u.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.cover_url} alt="" loading="lazy" className="size-12 flex-none rounded-[6px] object-cover" />
                ) : (
                  <span aria-hidden className="size-12 flex-none rounded-[6px] bg-raised" />
                )}
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate font-medium">{u.title}</span>
                  <span className="block truncate text-small text-muted">
                    {UNIT_KIND_LABEL[u.kind]}
                    {u.operation === "alquiler" && " · alquiler"}
                    {showCity && ` · ${u.city}`}
                    {u.area_m2 ? ` · ${u.area_m2} m²` : ""}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="tabular text-[13.5px] font-medium">{money(u.price, u.currency)}</span>
                    <UnitStatusPill status={u.status} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-left text-[13.5px]">
          <thead className="border-b border-rule text-small text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Unidad</th>
              <th className="px-3 py-2.5 font-medium">Tipo</th>
              {showCity && <th className="px-3 py-2.5 font-medium">Ciudad</th>}
              <th className="px-3 py-2.5 text-right font-medium">Sup.</th>
              <th className="px-3 py-2.5 text-right font-medium">Precio</th>
              <th className="px-3 py-2.5 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u, i) => (
              <tr key={u.id} style={{ ["--i" as string]: i }} className="anim-rise group border-b border-rule transition-colors duration-150 last:border-0 hover:bg-raised">
                <td className="max-w-[380px] px-4 py-2">
                  <div className="flex items-center gap-3">
                    {u.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.cover_url} alt="" loading="lazy" className="size-10 flex-none rounded-[6px] object-cover transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-110" />
                    ) : (
                      <span aria-hidden className="size-10 flex-none rounded-[6px] bg-raised" />
                    )}
                    <div className="min-w-0">
                      <Link href={`/catalogo/unidad/${u.id}`} className="block truncate font-medium hover:underline">
                        {u.title}
                      </Link>
                      <div className="font-mono text-[12px] text-muted">{u.code}</div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  {UNIT_KIND_LABEL[u.kind]}
                  {u.operation === "alquiler" && <span className="text-muted"> · alquiler</span>}
                </td>
                {showCity && <td className="px-3 py-2.5">{u.city}</td>}
                <td className="px-3 py-2.5 text-right tabular-nums">{u.area_m2 ? `${u.area_m2} m²` : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(u.price, u.currency)}</td>
                <td className="px-3 py-2.5">
                  <UnitStatusPill status={u.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

const CELL: Record<UnitStatus, string> = {
  disponible: "bg-[var(--positive)] hover:brightness-110",
  reservado: "bg-[var(--reserved)] hover:brightness-110",
  vendido: "bg-[var(--control)] hover:brightness-95",
};

/**
 * The development's stock at a glance: every unit is a cell, stacked in rows that rise
 * from the ground one after the other (the "building goes up floor by floor" idea of the
 * inmuebles_saas demo). Rows are only a layout, not real floors. Clicking a status in the
 * legend filters the table below.
 */
export function AvailabilityStack({ units, active, onPick }: { units: Unit[]; active: UnitStatus | ""; onPick: (s: UnitStatus | "") => void }) {
  const [hover, setHover] = useState<Unit | null>(null);
  if (units.length === 0) return null;
  const perRow = units.length > 60 ? 14 : units.length > 24 ? 10 : 8;
  const order: Record<UnitStatus, number> = { vendido: 0, reservado: 1, disponible: 2 };
  const sorted = [...units].sort((a, b) => order[a.status] - order[b.status] || a.code.localeCompare(b.code));
  const rows: Unit[][] = [];
  for (let i = 0; i < sorted.length; i += perRow) rows.push(sorted.slice(i, i + perRow));
  const count = (st: UnitStatus) => units.filter((u) => u.status === st).length;

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-section font-semibold">Disponibilidad</h2>
          <p className="mt-0.5 text-small text-muted">
            {hover ? (
              <span key={hover.id} className="anim-fade">
                <strong className="font-medium text-text">{hover.title}</strong> · {UNIT_STATUS_LABEL[hover.status]} · {money(hover.price, hover.currency)}
              </span>
            ) : (
              "Pasá el mouse por una unidad para verla; tocá para abrir su ficha."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["disponible", "reservado", "vendido"] as const).map((st) => (
            <button
              key={st}
              type="button"
              aria-pressed={active === st}
              onClick={() => onPick(active === st ? "" : st)}
              className={cn(
                "press flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] transition-colors duration-200",
                active === st ? "border-text bg-text text-surface" : "border-border bg-surface text-muted hover:border-control hover:text-text",
              )}
            >
              <span aria-hidden className={cn("size-2 rounded-full", CELL[st].split(" ")[0])} />
              <span className="tabular font-medium">{count(st)}</span> {UNIT_STATUS_LABEL[st].toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col-reverse gap-1" onMouseLeave={() => setHover(null)}>
        {rows.map((row, f) => (
          <div key={f} className="floor flex gap-1" style={{ ["--f" as string]: f }}>
            {row.map((u) => (
              <Link
                key={u.id}
                href={`/catalogo/unidad/${u.id}`}
                aria-label={`${u.title}: ${UNIT_STATUS_LABEL[u.status]}`}
                onMouseEnter={() => setHover(u)}
                onFocus={() => setHover(u)}
                className={cn(
                  "h-7 min-w-0 flex-1 rounded-[4px] transition-[opacity,transform,filter] duration-200 ease-[var(--ease-out)] hover:-translate-y-0.5",
                  CELL[u.status],
                  active && active !== u.status && "opacity-20",
                )}
              />
            ))}
            {/* Keep cells the same width on the last row. */}
            {Array.from({ length: perRow - row.length }, (_, k) => (
              <span key={`e${k}`} aria-hidden className="h-7 flex-1" />
            ))}
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1 h-[3px] rounded-full bg-text/80" />
    </Card>
  );
}
