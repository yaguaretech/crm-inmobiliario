"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { Spinner } from "@/components/ui";
import { BASE_PATH } from "@/lib/routing/base-path";

/**
 * Without NEXT_PUBLIC_API_URL the app runs against the MSW mock API (docs/api/openapi-v1.yaml),
 * so the front can move ahead before the FastAPI backend exists.
 */
const useMocks = !process.env.NEXT_PUBLIC_API_URL;

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } }),
  );
  const [ready, setReady] = useState(!useMocks);

  useEffect(() => {
    if (!useMocks) return;
    let cancelled = false;
    import("@/mocks/browser")
      .then(({ worker }) => worker.start({ onUnhandledRequest: "bypass", quiet: true, serviceWorker: { url: `${BASE_PATH}/mockServiceWorker.js` } }))
      // If the mock worker cannot start, show the app anyway: requests fail with a visible error instead of an endless spinner.
      .catch((e) => console.error("MSW no arrancó", e))
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  return <QueryClientProvider client={client}>{ready ? children : <Spinner label="Preparando…" />}</QueryClientProvider>;
}
