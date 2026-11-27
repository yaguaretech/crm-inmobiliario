"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState, Spinner } from "@/components/ui";
import { BASE_PATH } from "@/lib/routing/base-path";
import { FALLBACK_KEY } from "@/lib/routing/use-route-id";

// Detail routes, longest first. A path like /leads/<id>/ that was not pre-rendered is sent to /leads/_/.
const DETAIL = [/^\/catalogo\/unidad\/[^/]+\/?$/, /^\/catalogo\/[^/]+\/?$/, /^\/leads\/[^/]+\/?$/, /^\/clientes\/[^/]+\/?$/];

export default function NotFound() {
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const path = window.location.pathname.slice(BASE_PATH.length);
    const route = DETAIL.find((r) => r.test(path));
    const isFallback = path.split("/").filter(Boolean).pop() === "_";
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" && route && !isFallback) {
      sessionStorage.setItem(FALLBACK_KEY, BASE_PATH + path);
      const parent = path.replace(/[^/]+\/?$/, "");
      window.location.replace(`${BASE_PATH}${parent}_/`);
      return;
    }
    setLost(true);
  }, []);

  if (!lost) return <Spinner />;
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <EmptyState title="Esta página no existe" action={<Link className="text-brand-text hover:underline" href="/">Ir al inicio</Link>} />
    </main>
  );
}
