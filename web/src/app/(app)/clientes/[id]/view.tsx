"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { InteractionTimeline } from "@/components/domain/interactions";
import { StagePill } from "@/components/domain/leads";
import { Button, ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Facts, Field, Input, PageHeader, Spinner, Textarea } from "@/components/ui";
import { errorText, isStatus, useClient, useClientInteractions, useStages, useUpdateClient } from "@/lib/api/queries";
import type { ClientDetail } from "@/lib/api/types";
import { ago, CHANNEL_LABEL } from "@/lib/format";
import { useRouteId } from "@/lib/routing/use-route-id";

export default function ClientPage() {
  const id = useRouteId();
  const client = useClient(id);
  const stages = useStages();
  const history = useClientInteractions(id);
  const [editing, setEditing] = useState(false);

  if (client.error)
    return isStatus(client.error, 404) ? (
      <Card>
        <EmptyState title="Este cliente no existe" action={<Link className="text-brand-text hover:underline" href="/clientes">Volver a clientes</Link>} />
      </Card>
    ) : (
      <ErrorBox>{errorText(client.error)}</ErrorBox>
    );
  if (!client.data) return <Spinner />;
  const c = client.data;
  const stageById = new Map((stages.data ?? []).map((s) => [s.id, s]));

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Clientes", href: "/clientes" }, { label: c.name }]}
        title={c.name}
        subtitle={`${c.leads.length} ${c.leads.length === 1 ? "lead" : "leads"} · cliente desde ${ago(c.created_at)}`}
        actions={
          !editing && (
            <>
              <Button onClick={() => setEditing(true)}>Editar datos</Button>
              <ButtonLink href={`/leads/nuevo?telefono=${encodeURIComponent(c.phone)}`} variant="primary">
                Nueva consulta
              </ButtonLink>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Datos" />
          <div className="p-4">
            {editing ? (
              <EditClient client={c} onDone={() => setEditing(false)} />
            ) : (
              <Facts
                items={[
                  ["Teléfono", c.phone],
                  ["Email", c.email ?? "—"],
                  ["Notas", c.notes ? <span className="whitespace-pre-line">{c.notes}</span> : "—"],
                ]}
              />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Leads" subtitle="Cada interés del cliente en un inmueble es un lead." />
          {c.leads.length === 0 ? (
            <EmptyState title="Sin leads" />
          ) : (
            <ul>
              {c.leads.map((l) => (
                <li key={l.id} className="border-b border-rule last:border-0">
                  <Link href={`/leads/${l.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-raised">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{l.property?.label ?? "Sin inmueble"}</span>
                      <span className="text-small text-muted">
                        {CHANNEL_LABEL[l.channel]} · {l.assigned_agent?.name ?? "Sin asignar"} · {ago(l.updated_at)}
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

      <Card>
        <CardHeader
          title="Historial"
          subtitle="Todo lo que pasó con este cliente, en todos sus leads, lo más reciente primero."
          action={history.data && <span className="tabular text-small text-muted">{history.data.length}</span>}
        />
        {history.error ? (
          <div className="p-4">
            <ErrorBox>{errorText(history.error)}</ErrorBox>
          </div>
        ) : !history.data || !stages.data ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((k) => (
              <div key={k} className="skeleton h-12" />
            ))}
          </div>
        ) : history.data.length === 0 ? (
          <EmptyState title="Todavía no hay interacciones">Se registran desde la ficha de cada lead.</EmptyState>
        ) : (
          <InteractionTimeline items={history.data} stages={stages.data} showLead />
        )}
      </Card>
    </div>
  );
}

function EditClient({ client, onDone }: { client: ClientDetail; onDone: () => void }) {
  const update = useUpdateClient(client.id);
  const [form, setForm] = useState({ name: client.name, phone: client.phone, email: client.email ?? "", notes: client.notes ?? "" });
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    update.mutate(
      { name: form.name, phone: form.phone, email: form.email.trim() || null, notes: form.notes.trim() || null },
      { onSuccess: onDone, onError: (err) => setError(errorText(err)) },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Nombre">
        <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <Field label="Teléfono" hint="Con código de país. Se usa para detectar clientes repetidos.">
        <Input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </Field>
      <Field label="Email">
        <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </Field>
      <Field label="Notas">
        <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={update.isPending}>
          {update.isPending ? "Guardando…" : "Guardar"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
