"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

export const FALLBACK_KEY = "crm-spa-path";

/**
 * The `[id]` of the current detail page. On the static export, a record created in the demo
 * has no pre-rendered page: not-found.tsx stores the real path and sends the browser to the
 * "_" page of that route, and this hook reads the id back and restores the URL.
 */
export function useRouteId(): string {
  const { id } = useParams<{ id: string }>();
  const [real, setReal] = useState<string | null>(id === "_" ? null : id);

  useEffect(() => {
    if (id !== "_") return setReal(id);
    const path = sessionStorage.getItem(FALLBACK_KEY);
    sessionStorage.removeItem(FALLBACK_KEY);
    const found = path?.split("/").filter(Boolean).pop() ?? null;
    setReal(found);
    if (path && found) window.history.replaceState(window.history.state, "", path);
  }, [id]);

  return real ?? "";
}
