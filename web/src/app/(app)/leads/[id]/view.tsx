"use client";

import Link from "next/link";
import { useState } from "react";

import { InteractionComposer, InteractionTimeline } from "@/components/domain/interactions";
import { StagePill, StageTrack, isStale } from "@/components/domain/leads";
import { Card, CardHeader, EmptyState, ErrorBox, Facts, Field, PageHeader, Pill, Select, Spinner } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { errorText, isStatus, useAgents, useInteractionTypes, useLead, useLeadInteractions, useMe, useStages, useUpdateLead } from "@/lib/api/queries";
import type { Channel, LeadPatch, Operation } from "@/lib/api/types";
import { ago, CHANNEL_LABEL, CREATED_VIA_LABEL } from "@/lib/format";
import { useRouteId } from "@/lib/routing/use-route-id";

export default function LeadPage() {
  const id = useRouteId();
  const lead = useLead(id);
  const me = useMe();
  const stages = useStages();
  const agents = useAgents();
  const update = useUpdateLead();
  const types = useInteractionTypes();
  const interactions = useLeadInteractions(id);
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (lead.error)
    return isStatus(lead.error, 404) ? (
      <Card>
        <EmptyState title="Este lead no existe" action={<Link className="text-brand-text hover:underline" href="/leads">Volver a leads</Link>} />
      </Card>
    ) : (
      <ErrorBox>{errorText(lead.error)}</ErrorBox>
    );
  if (!lead.data || !me.data || !stages.data) return <Spinner />;

  const l = lead.data;
  const isAdmin = me.data.user.role === "admin";
  const canEdit = isAdmin || l.assigned_agent?.id === me.data.user.id;
  const stage = stages.data.find((s) => s.id === l.stage_id);

  const save = (patch: LeadPatch) => {
    setError(null);
    update.mutate({ id: l.id, patch }, { onError: (e) => setError(errorText(e)) });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Leads", href: "/leads" }, { label: l.client.name }]}
        title={l.client.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StagePill stage={stage} />
            {isStale(l, stage) && <Pill tone="warn">Sin contacto hace 7 días o más</Pill>}
            <span>{l.property?.label ?? "Sin inmueble"}</span>
          </span>
        }
        actions={
          <a className="inline-flex h-[var(--control-height)] items-center gap-1.5 press rounded-control border border-control bg-surface px-3 text-[13.5px] font-medium transition-colors hover:bg-raised" href={`https://wa.me/${l.client.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
            <Icon name="phone" /> WhatsApp
          </a>
        }
      />

      {error && <ErrorBox>{error}</ErrorBox>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card className="anim-rise">
            <CardHeader title="Recorrido" subtitle={canEdit ? "Tocá una etapa para mover el lead." : undefined} />
            <div className="px-4 pb-4 pt-5">
              <StageTrack stages={stages.data} currentId={l.stage_id} disabled={!canEdit || update.isPending} onPick={(id) => save({ stage_id: id })} />
            </div>
          </Card>

          <Card className="anim-rise" style={{ ["--i" as string]: 1 }}>
            <CardHeader
              title="Interacciones"
              subtitle={canEdit ? "Registrá lo que pasa con el lead: queda con tu nombre y la fecha." : "Solo lectura: este lead está asignado a otro asesor."}
              action={interactions.data && <span className="tabular text-small text-muted">{interactions.data.length}</span>}
            />
            {canEdit && types.data && <InteractionComposer leadId={l.id} types={types.data} onCreated={setFresh} />}
            {interactions.error ? (
              <div className="p-4">
                <ErrorBox>{errorText(interactions.error)}</ErrorBox>
              </div>
            ) : !interactions.data ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((k) => (
                  <div key={k} className="skeleton h-12" />
                ))}
              </div>
            ) : (
              <InteractionTimeline items={interactions.data} stages={stages.data} fresh={fresh} />
            )}
          </Card>
          <Card className="anim-rise" style={{ ["--i" as string]: 2 }}>
            <CardHeader title="Seguimiento" subtitle={canEdit ? undefined : "Solo lectura: este lead está asignado a otro asesor."} />
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              <Field label="Etapa">
                <Select value={l.stage_id} disabled={!canEdit || update.isPending} onChange={(e) => save({ stage_id: e.target.value })}>
                  {stages.data.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Asesor" hint={isAdmin ? undefined : "Solo un admin puede reasignar."}>
                <Select value={l.assigned_agent?.id ?? ""} disabled={!isAdmin || update.isPending} onChange={(e) => save({ assigned_agent_id: e.target.value || null })}>
                  <option value="">Sin asignar</option>
                  {/* Assigned to someone who left: /agents no longer lists them, but the lead still shows who has it. */}
                  {l.assigned_agent && agents.data && !agents.data.some((a) => a.id === l.assigned_agent!.id) && (
                    <option value={l.assigned_agent.id} disabled>
                      {l.assigned_agent.name} (dado de baja)
                    </option>
                  )}
                  {(agents.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Canal de origen">
                <Select value={l.channel} disabled={!canEdit || update.isPending} onChange={(e) => save({ channel: e.target.value as Channel })}>
                  {Object.entries(CHANNEL_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Operación">
                <Select value={l.operation} disabled={!canEdit || update.isPending} onChange={(e) => save({ operation: e.target.value as Operation })}>
                  <option value="compra">Compra</option>
                  <option value="alquiler">Alquiler</option>
                </Select>
              </Field>
            </div>
          </Card>

        </div>

        <div className="space-y-5">
          <Card className="anim-rise" style={{ ["--i" as string]: 1 }}>
            <CardHeader title="Cliente" action={<Link href={`/clientes/${l.client.id}`} className="text-small text-brand-text hover:underline">Ver ficha</Link>} />
            <div className="p-4">
              <Facts
                items={[
                  ["Nombre", l.client.name],
                  ["Teléfono", l.client.phone],
                ]}
              />
            </div>
          </Card>
          <Card className="anim-rise" style={{ ["--i" as string]: 2 }}>
            <CardHeader title="Datos del lead" />
            <div className="p-4">
              <Facts
                items={[
                  [
                    "Inmueble",
                    l.property ? (
                      <Link className="text-brand-text hover:underline" href={l.property.kind === "development" ? `/catalogo/${l.property.id}` : `/catalogo/unidad/${l.property.id}`}>
                        {l.property.label}
                      </Link>
                    ) : (
                      "Sin inmueble"
                    ),
                  ],
                  ["Cargado por", CREATED_VIA_LABEL[l.created_via]],
                  ["Alta", ago(l.created_at)],
                  ["Último contacto", ago(l.last_interaction_at)],
                ]}
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
