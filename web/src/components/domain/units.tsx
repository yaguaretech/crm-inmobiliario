"use client";

import Link from "next/link";

import { Card, EmptyState, Pill, type Tone } from "@/components/ui";
import type { Unit, UnitStatus } from "@/lib/api/types";
import { money, UNIT_KIND_LABEL, UNIT_STATUS_LABEL } from "@/lib/format";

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
    <Card className="overflow-x-auto">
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
          {units.map((u) => (
            <tr key={u.id} className="border-b border-rule last:border-0 hover:bg-raised">
              <td className="max-w-[380px] px-4 py-2">
                <div className="flex items-center gap-3">
                  {u.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={u.cover_url} alt="" loading="lazy" className="size-10 flex-none rounded-[6px] object-cover" />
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
  );
}
