"use client";

import Link from "next/link";
import { useState } from "react";

import { AvailabilityStack, UnitTable } from "@/components/domain/units";
import { ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Facts, PageHeader, Select, Spinner } from "@/components/ui";
import { errorText, isStatus, useAguavistaPlan, useDevelopment, useHasModule, useUnits } from "@/lib/api/queries";
import type { UnitStatus } from "@/lib/api/types";
import { UNIT_STATUS_LABEL } from "@/lib/format";
import { useRouteId } from "@/lib/routing/use-route-id";

export default function DevelopmentPage() {
  const id = useRouteId();
  const dev = useDevelopment(id);
  const [status, setStatus] = useState<UnitStatus | "">("");
  const units = useUnits({ development_id: id, status: status || undefined }, !!dev.data);
  const stock = useUnits({ development_id: id }, !!dev.data);
  const aguavista = useHasModule("aguavista");
  // The module config says which development has the master plan; never match by name.
  const plan = useAguavistaPlan(aguavista.enabled);

  if (dev.error)
    return isStatus(dev.error, 404) ? (
      <Card>
        <EmptyState title="Este desarrollo no existe" action={<Link className="text-brand-text hover:underline" href="/catalogo">Volver al catálogo</Link>} />
      </Card>
    ) : (
      <ErrorBox>{errorText(dev.error)}</ErrorBox>
    );
  if (!dev.data) return <Spinner />;
  const d = dev.data;
  const hasMasterPlan = aguavista.enabled && plan.data?.development_id === d.id;

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Catálogo", href: "/catalogo" }, { label: d.name }]}
        title={d.name}
        subtitle={[d.city, d.status].filter(Boolean).join(" · ")}
        actions={
          <>
            {hasMasterPlan && <ButtonLink href="/aguavista">Ver master plan</ButtonLink>}
            <ButtonLink href={`/leads/nuevo?desarrollo=${d.id}`}>Nuevo lead</ButtonLink>
            <ButtonLink href={`/leads?development_id=${d.id}&vista=lista`} variant="primary">
              {d.open_lead_count} {d.open_lead_count === 1 ? "lead abierto" : "leads abiertos"}
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          {stock.data && <AvailabilityStack units={stock.data} active={status} onPick={setStatus} />}
          <div className="flex items-center justify-between gap-3 pt-2">
            <h2 className="text-section font-semibold">Unidades</h2>
            <Select aria-label="Estado" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as UnitStatus | "")}>
              <option value="">Estado: todos</option>
              {Object.entries(UNIT_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          {units.error ? <ErrorBox>{errorText(units.error)}</ErrorBox> : !units.data ? <Spinner /> : <UnitTable units={units.data} showCity={false} />}
        </div>

        <Card className="anim-rise self-start" style={{ ["--i" as string]: 2 }}>
          <CardHeader title="Datos" />
          <div className="space-y-4 p-4">
            <Facts
              items={[
                ["Ciudad", d.city],
                ["Dirección", d.address ?? "—"],
                ["Unidades", `${d.available_count} disponibles de ${d.unit_count}`],
                ...(d.financing ? ([["Financiación", d.financing]] as Array<[string, string]>) : []),
              ]}
            />
            {d.description && <p className="whitespace-pre-line text-[13.5px] text-muted">{d.description}</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
