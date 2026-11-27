"use client";

import { ModuleGate } from "@/components/shell/module-gate";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";

/** Module `aguavista` (Solari only). The interactive master plan comes in Sprint 02. */
export default function AguavistaPage() {
  return (
    <ModuleGate module="aguavista">
      <div className="space-y-5">
        <PageHeader title="Aguavista" subtitle="Master plan con el estado y los leads de cada lote." />
        <Card>
          <EmptyState title="Llega en el Sprint 02" action={<ButtonLink href="/catalogo?ver=unidades">Ver lotes en el catálogo</ButtonLink>}>
            El plano interactivo, el estado de cada lote y la descarga del plano con el lote resaltado.
          </EmptyState>
        </Card>
      </div>
    </ModuleGate>
  );
}
