"use client";

import Link from "next/link";

import { StagePill } from "@/components/domain/leads";
import { UnitStatusPill } from "@/components/domain/units";
import { ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Facts, PageHeader, Spinner } from "@/components/ui";
import { errorText, isStatus, useAguavistaLots, useDevelopment, useHasModule, useLeads, useStages, useUnit } from "@/lib/api/queries";
import { ago, money, UNIT_KIND_LABEL } from "@/lib/format";
import { useRouteId } from "@/lib/routing/use-route-id";

export default function UnitPage() {
  const id = useRouteId();
  const unit = useUnit(id);
  const dev = useDevelopment(unit.data?.development_id ?? "");
  const leads = useLeads({ unit_id: id });
  const stages = useStages();
  const aguavista = useHasModule("aguavista");
  // Only units that are lots of the master plan link to it; never match by development name.
  const lots = useAguavistaLots(aguavista.enabled);

  if (unit.error)
    return isStatus(unit.error, 404) ? (
      <Card>
        <EmptyState title="Esta unidad no existe" action={<Link className="text-brand-text hover:underline" href="/catalogo?ver=unidades">Volver al catálogo</Link>} />
      </Card>
    ) : (
      <ErrorBox>{errorText(unit.error)}</ErrorBox>
    );
  if (!unit.data) return <Spinner />;
  const u = unit.data;
  const stageById = new Map((stages.data ?? []).map((s) => [s.id, s]));
  const crumbs = [{ label: "Catálogo", href: "/catalogo" }, ...(u.development_id && dev.data ? [{ label: dev.data.name, href: `/catalogo/${u.development_id}` }] : [{ label: "Unidades", href: "/catalogo?ver=unidades" }]), { label: u.code }];

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={crumbs}
        title={u.title}
        subtitle={<UnitStatusPill status={u.status} />}
        actions={
          <>
            {aguavista.enabled && lots.data?.some((l) => l.unit_id === u.id) && <ButtonLink href={`/aguavista?lote=${u.id}`}>Ver en el master plan</ButtonLink>}
            {u.status !== "vendido" && (
              <ButtonLink href={`/leads/nuevo?unidad=${u.id}${u.development_id ? `&desarrollo=${u.development_id}` : ""}`} variant="primary">
                Nuevo lead
              </ButtonLink>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="self-start overflow-hidden">
          {u.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={u.cover_url} alt="" className="aspect-[4/3] w-full object-cover" />
          )}
          <CardHeader title="Datos" />
          <div className="p-4">
            <Facts
              items={[
                ["Código", <span key="c" className="font-mono text-[12.5px]">{u.code}</span>],
                ["Tipo", `${UNIT_KIND_LABEL[u.kind]} · ${u.operation}`],
                ["Ciudad", u.city],
                ["Superficie", u.area_m2 ? `${u.area_m2} m²` : "—"],
                ["Precio", money(u.price, u.currency)],
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Leads de esta unidad" />
          {!leads.data ? (
            <Spinner />
          ) : leads.data.length === 0 ? (
            <EmptyState title="Nadie consultó por esta unidad todavía" />
          ) : (
            <ul>
              {leads.data.map((l) => (
                <li key={l.id} className="border-b border-rule last:border-0">
                  <Link href={`/leads/${l.id}`} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-raised">
                    <span>
                      <span className="block font-medium">{l.client.name}</span>
                      <span className="text-small text-muted">
                        {l.assigned_agent?.name ?? "Sin asignar"} · {ago(l.updated_at)}
                      </span>
                    </span>
                    <StagePill stage={stageById.get(l.stage_id)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
