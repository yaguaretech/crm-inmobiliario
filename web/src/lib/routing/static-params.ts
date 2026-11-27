import { createSeed } from "@/mocks/seed";

/**
 * Detail pages to pre-render for the static (GitHub Pages) export: every record of the mock
 * seed plus "_", the page that records created later in the demo fall back to (see
 * app/not-found.tsx and useRouteId). In the normal build it returns nothing and pages render
 * on demand.
 */
export function staticIds(table: "leads" | "clients" | "developments" | "units") {
  if (process.env.STATIC_EXPORT !== "1") return [];
  const ids = createSeed()[table].map((r) => r.id);
  return [...ids, "_"].map((id) => ({ id }));
}
