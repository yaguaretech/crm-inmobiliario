"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Card, EmptyState, Spinner } from "@/components/ui";
import { useHasModule } from "@/lib/api/queries";
import type { ModuleKey } from "@/lib/api/types";

/**
 * Renders a module page only for organizations that have the module on. Typing the URL
 * of a module the organization does not have shows "not found", same as the API (404).
 */
export function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  const m = useHasModule(module);
  if (m.loading) return <Spinner />;
  if (!m.enabled)
    return (
      <Card>
        <EmptyState title="Esta página no existe" action={<Link className="text-brand-text hover:underline" href="/leads">Ir a leads</Link>} />
      </Card>
    );
  return <>{children}</>;
}
