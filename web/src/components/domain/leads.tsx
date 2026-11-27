"use client";

import Link from "next/link";

import { Avatar, Input, Pill, Select, type Tone } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import type { LeadFilters } from "@/lib/api/queries";
import type { Agent, Channel, Development, Lead, Stage } from "@/lib/api/types";
import { ago, CHANNEL_LABEL, cn, daysSince, STALE_DAYS } from "@/lib/format";

export function stageTone(stage: Stage | undefined): Tone {
  if (!stage) return "neutral";
  if (stage.kind === "won") return "ok";
  if (stage.kind === "lost") return "bad";
  return stage.position === 0 ? "info" : "brand";
}

export function StagePill({ stage }: { stage: Stage | undefined }) {
  return <Pill tone={stageTone(stage)}>{stage?.name ?? "—"}</Pill>;
}

/** Open lead with no contact for STALE_DAYS or more. */
export function isStale(lead: Lead, stage: Stage | undefined, now = Date.now()) {
  if (stage && stage.kind !== "open") return false;
  const d = daysSince(lead.last_interaction_at ?? lead.created_at, now);
  return d !== null && d >= STALE_DAYS;
}

export function LeadCard({ lead, stage, draggable, onDragStart }: { lead: Lead; stage?: Stage; draggable?: boolean; onDragStart?: () => void }) {
  const stale = isStale(lead, stage);
  return (
    <Link
      href={`/leads/${lead.id}`}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", lead.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.();
      }}
      className={cn("block rounded-control border border-border bg-surface p-2.5 hover:border-control", draggable && "cursor-grab active:cursor-grabbing")}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate font-medium">{lead.client.name}</p>
        {lead.assigned_agent ? <Avatar name={lead.assigned_agent.name} size={22} /> : <Pill tone="warn">Sin asignar</Pill>}
      </div>
      <p className="mt-0.5 truncate text-small text-muted">{lead.property?.label ?? "Sin inmueble"}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-small text-muted">
        <span>{CHANNEL_LABEL[lead.channel]}</span>
        <span aria-hidden>·</span>
        <span className={cn(stale && "font-medium text-[var(--warning)]")}>
          {stale && <Icon name="alert" size={12} className="mr-0.5 inline align-[-1px]" />}
          {ago(lead.last_interaction_at ?? lead.created_at)}
        </span>
      </div>
    </Link>
  );
}

export function LeadFiltersBar({
  value,
  onChange,
  stages,
  agents,
  developments,
  showStage,
}: {
  value: LeadFilters;
  onChange: (f: LeadFilters) => void;
  stages: Stage[];
  agents: Agent[];
  developments: Development[];
  showStage: boolean;
}) {
  const set = (patch: Partial<LeadFilters>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-wrap gap-2">
      <div className="relative min-w-[200px] flex-1">
        <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input aria-label="Buscar por nombre o teléfono" placeholder="Buscar por nombre o teléfono" className="pl-8" value={value.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} />
      </div>
      {showStage && (
        <Select aria-label="Etapa" className="w-auto" value={value.stage_id ?? ""} onChange={(e) => set({ stage_id: e.target.value || undefined })}>
          <option value="">Todas las etapas</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      )}
      <Select aria-label="Asesor" className="w-auto" value={value.agent_id ?? ""} onChange={(e) => set({ agent_id: e.target.value || undefined })}>
        <option value="">Todos los asesores</option>
        <option value="none">Sin asignar</option>
        {agents.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Canal" className="w-auto" value={value.channel ?? ""} onChange={(e) => set({ channel: (e.target.value || undefined) as Channel | undefined })}>
        <option value="">Todos los canales</option>
        {Object.entries(CHANNEL_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Select aria-label="Inmueble" className="w-auto max-w-[220px]" value={value.development_id ?? ""} onChange={(e) => set({ development_id: e.target.value || undefined, unit_id: undefined })}>
        <option value="">Todos los inmuebles</option>
        {developments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Reads/writes lead filters in the URL so a filtered view can be shared or reloaded. */
export function filtersFromParams(p: URLSearchParams): LeadFilters {
  const f: LeadFilters = {};
  for (const k of ["stage_id", "agent_id", "channel", "development_id", "unit_id", "q"] as const) {
    const v = p.get(k);
    if (v) (f as Record<string, string>)[k] = v;
  }
  return f;
}

export function filtersToQuery(f: LeadFilters): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
