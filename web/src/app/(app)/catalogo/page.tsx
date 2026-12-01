"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useState } from "react";

import { UnitTable } from "@/components/domain/units";
import { Card, EmptyState, ErrorBox, Input, PageHeader, Select, Spinner } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { errorText, useDevelopments, useUnits, type UnitFilters } from "@/lib/api/queries";
import type { UnitKind, UnitStatus } from "@/lib/api/types";
import { cn, UNIT_KIND_LABEL, UNIT_STATUS_LABEL } from "@/lib/format";

type Tab = "desarrollos" | "unidades";

function CatalogPage() {
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = useSearchParams().get("ver") === "unidades" ? "unidades" : "desarrollos";
  const [q, setQ] = useState("");
  const deferred = useDeferredValue(q.trim());

  return (
    <div className="space-y-5">
      <PageHeader title="Catálogo" subtitle="Desarrollos, unidades y reventas de la inmobiliaria." />

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Catálogo" className="flex rounded-control border border-control bg-surface p-0.5">
          {(["desarrollos", "unidades"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => router.replace(t === "unidades" ? `${pathname}?ver=unidades` : pathname, { scroll: false })}
              className={cn("h-7 rounded-[5px] px-3 text-[13px] capitalize", tab === t ? "bg-brand-soft font-medium text-brand-text" : "text-muted hover:text-text")}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] max-w-md flex-1">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <Input aria-label="Buscar en el catálogo" placeholder={tab === "desarrollos" ? "Buscar desarrollo o ciudad" : "Buscar por título, código o ciudad"} className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {tab === "desarrollos" ? <Developments q={deferred} /> : <Units q={deferred} />}
    </div>
  );
}

function Developments({ q }: { q: string }) {
  const devs = useDevelopments(q);
  if (devs.error) return <ErrorBox>{errorText(devs.error)}</ErrorBox>;
  if (!devs.data) return <Spinner />;
  if (devs.data.length === 0)
    return (
      <Card>
        <EmptyState title="No encontramos desarrollos" />
      </Card>
    );
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {devs.data.map((d, i) => (
        <li key={d.id} className="anim-rise" style={{ ["--i" as string]: i }}>
          <Link href={`/catalogo/${d.id}`} className="lift group flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface hover:border-control">
            {d.cover_url && (
              <span className="zoom-media block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.cover_url} alt="" loading="lazy" className="aspect-[16/7] w-full object-cover" />
              </span>
            )}
            <span className="flex flex-1 flex-col gap-1 p-4">
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{d.name}</span>
                <Icon name="arrow" size={15} className="-translate-x-1 text-brand-text opacity-0 transition-[opacity,transform] duration-200 ease-[var(--ease-out)] group-hover:translate-x-0 group-hover:opacity-100" />
              </span>
              <span className="text-small text-muted">
                {d.city}
                {d.status ? ` · ${d.status}` : ""}
              </span>
              <span className="mt-auto space-y-1.5 pt-3 text-small">
                {d.unit_count > 0 ? (
                  <>
                    <span className="block">
                      <strong className="tabular font-medium">{d.available_count}</strong> disponibles de {d.unit_count} unidades
                    </span>
                    {/* Availability as a bar: the share still on sale. */}
                    <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-active">
                      <span className="anim-grow block h-full rounded-full bg-[var(--positive)]" style={{ width: `${(d.available_count / d.unit_count) * 100}%`, ["--i" as string]: i }} />
                    </span>
                  </>
                ) : (
                  <span className="text-faint">Sin unidades cargadas</span>
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Units({ q }: { q: string }) {
  const [f, setF] = useState<UnitFilters>({});
  const devs = useDevelopments("");
  const units = useUnits({ ...f, q: q || undefined });
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Select aria-label="Desarrollo" className="w-full sm:w-auto sm:max-w-[240px]" value={f.development_id ?? ""} onChange={(e) => setF({ ...f, development_id: e.target.value || undefined })}>
          <option value="">Desarrollo: todos</option>
          <option value="none">Reventas (sin desarrollo)</option>
          {(devs.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Tipo" className="w-full sm:w-auto" value={f.kind ?? ""} onChange={(e) => setF({ ...f, kind: (e.target.value || undefined) as UnitKind | undefined })}>
          <option value="">Tipo: todos</option>
          {Object.entries(UNIT_KIND_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Estado" className="w-full sm:w-auto" value={f.status ?? ""} onChange={(e) => setF({ ...f, status: (e.target.value || undefined) as UnitStatus | undefined })}>
          <option value="">Estado: todos</option>
          {Object.entries(UNIT_STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Operación" className="w-full sm:w-auto" value={f.operation ?? ""} onChange={(e) => setF({ ...f, operation: (e.target.value || undefined) as UnitFilters["operation"] })}>
          <option value="">Venta y alquiler</option>
          <option value="venta">Venta</option>
          <option value="alquiler">Alquiler</option>
        </Select>
      </div>
      {units.error ? <ErrorBox>{errorText(units.error)}</ErrorBox> : !units.data ? <Spinner /> : <UnitTable units={units.data} />}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <CatalogPage />
    </Suspense>
  );
}
