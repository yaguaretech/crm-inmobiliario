"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { filtersFromParams, filtersToQuery, LeadCard, LeadFiltersBar, StagePill, isStale } from "@/components/domain/leads";
import { Avatar, Card, EmptyState, ErrorBox, PageHeader, Pill, Spinner } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { errorText, useAgents, useDevelopments, useLeads, useMe, useStages, useUpdateLead, type LeadFilters } from "@/lib/api/queries";
import type { Lead, Stage } from "@/lib/api/types";
import { ago, CHANNEL_LABEL, cn } from "@/lib/format";

type View = "board" | "list";

function LeadsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = filtersFromParams(params);
  const view: View = params.get("vista") === "lista" ? "list" : "board";

  const me = useMe();
  const stages = useStages();
  const agents = useAgents();
  const developments = useDevelopments("");
  // The board shows every stage as a column, so the stage filter only applies to the list.
  const query: LeadFilters = view === "board" ? { ...filters, stage_id: undefined } : filters;
  const leads = useLeads(query);

  const setFilters = (f: LeadFilters) => {
    const q = filtersToQuery(f);
    const v = view === "list" ? `${q ? "&" : "?"}vista=lista` : "";
    router.replace(`${pathname}${q}${v}`, { scroll: false });
  };
  const setView = (v: View) => {
    const q = filtersToQuery(v === "board" ? { ...filters, stage_id: undefined } : filters);
    router.replace(`${pathname}${q}${v === "list" ? `${q ? "&" : "?"}vista=lista` : ""}`, { scroll: false });
  };

  const stageById = new Map((stages.data ?? []).map((s) => [s.id, s]));
  const total = leads.data?.length ?? 0;
  const stale = (leads.data ?? []).filter((l) => isStale(l, stageById.get(l.stage_id))).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads"
        subtitle={leads.data ? `${total} ${total === 1 ? "lead" : "leads"}${stale ? ` · ${stale} sin contacto hace 7 días o más` : ""}` : " "}
        actions={
          <div role="tablist" aria-label="Vista" className="flex rounded-control border border-control bg-surface p-0.5">
            {(
              [
                ["board", "Tablero", "board"],
                ["list", "Lista", "list"],
              ] as const
            ).map(([v, label, icon]) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={cn("flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[13px]", view === v ? "bg-brand-soft font-medium text-brand-text" : "text-muted hover:text-text")}
              >
                <Icon name={icon} size={14} /> {label}
              </button>
            ))}
          </div>
        }
      />

      <LeadFiltersBar value={filters} onChange={setFilters} stages={stages.data ?? []} agents={agents.data ?? []} developments={developments.data ?? []} showStage={view === "list"} />

      {leads.error ? (
        <ErrorBox>{errorText(leads.error)}</ErrorBox>
      ) : !leads.data || !stages.data || !me.data ? (
        <Spinner />
      ) : view === "board" ? (
        <Board leads={leads.data} stages={stages.data} userId={me.data.user.id} isAdmin={me.data.user.role === "admin"} />
      ) : (
        <LeadTable leads={leads.data} stageById={stageById} />
      )}
    </div>
  );
}

function Board({ leads, stages, userId, isAdmin }: { leads: Lead[]; stages: Stage[]; userId: string; isAdmin: boolean }) {
  const update = useUpdateLead();
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canMove = (l: Lead) => isAdmin || l.assigned_agent?.id === userId;

  const drop = (stageId: string, leadId: string) => {
    setOver(null);
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.stage_id === stageId) return;
    setError(null);
    update.mutate({ id: leadId, patch: { stage_id: stageId } }, { onError: (e) => setError(errorText(e)) });
  };

  return (
    <div className="space-y-3">
      {error && <ErrorBox>{error}</ErrorBox>}
      <p className="text-small text-faint">Arrastrá una tarjeta para cambiarla de etapa.{!isAdmin && " Podés mover solo los leads que tenés asignados."}</p>
      <div className="-mx-4 overflow-x-auto px-4 pb-2 md:-mx-7 md:px-7">
        <div className="flex min-w-max gap-3">
          {stages.map((s) => {
            const items = leads.filter((l) => l.stage_id === s.id);
            return (
              <section
                key={s.id}
                aria-label={s.name}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(s.id);
                }}
                onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(s.id, e.dataTransfer.getData("text/plain"));
                }}
                className={cn("flex w-[248px] flex-col rounded-card border bg-raised", over === s.id ? "border-brand" : "border-border")}
              >
                <header className="flex items-center justify-between px-3 py-2.5">
                  <StagePill stage={s} />
                  <span className="text-small text-muted">{items.length}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                  {items.map((l) => (
                    <LeadCard key={l.id} lead={l} stage={s} draggable={canMove(l)} />
                  ))}
                  {items.length === 0 && <p className="px-1 py-4 text-center text-small text-faint">Sin leads</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function LeadTable({ leads, stageById }: { leads: Lead[]; stageById: Map<string, Stage> }) {
  if (leads.length === 0)
    return (
      <Card>
        <EmptyState title="No hay leads con estos filtros">Probá sacando algún filtro.</EmptyState>
      </Card>
    );
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-[13.5px]">
        <thead className="border-b border-rule text-small text-muted">
          <tr>
            <th className="px-4 py-2.5 font-medium">Cliente</th>
            <th className="px-3 py-2.5 font-medium">Inmueble</th>
            <th className="px-3 py-2.5 font-medium">Etapa</th>
            <th className="px-3 py-2.5 font-medium">Asesor</th>
            <th className="px-3 py-2.5 font-medium">Canal</th>
            <th className="px-3 py-2.5 font-medium">Último contacto</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((l) => {
            const st = stageById.get(l.stage_id);
            return (
              <tr key={l.id} className="border-b border-rule last:border-0 hover:bg-raised">
                <td className="px-4 py-2.5">
                  <Link href={`/leads/${l.id}`} className="font-medium hover:underline">
                    {l.client.name}
                  </Link>
                  <div className="text-small text-muted">{l.client.phone}</div>
                </td>
                <td className="max-w-[240px] truncate px-3 py-2.5">{l.property?.label ?? <span className="text-faint">Sin inmueble</span>}</td>
                <td className="px-3 py-2.5">
                  <StagePill stage={st} />
                </td>
                <td className="px-3 py-2.5">
                  {l.assigned_agent ? (
                    <span className="flex items-center gap-2">
                      <Avatar name={l.assigned_agent.name} size={22} /> {l.assigned_agent.name}
                    </span>
                  ) : (
                    <Pill tone="warn">Sin asignar</Pill>
                  )}
                </td>
                <td className="px-3 py-2.5">{CHANNEL_LABEL[l.channel]}</td>
                <td className={cn("px-3 py-2.5", isStale(l, st) && "font-medium text-[var(--warning)]")}>{ago(l.last_interaction_at ?? l.created_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <LeadsPage />
    </Suspense>
  );
}
