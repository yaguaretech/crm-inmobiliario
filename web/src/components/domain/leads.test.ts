import { describe, expect, it } from "vitest";

import type { Lead, Stage } from "@/lib/api/types";

import { filtersFromParams, filtersToQuery, isStale } from "./leads";

const NOW = new Date("2026-11-27T12:00:00Z").getTime();
const open: Stage = { id: "s1", name: "Contactado", position: 1, kind: "open" };
const won: Stage = { id: "s2", name: "Cerrado", position: 5, kind: "won" };
const lead = (last: string | null, created = "2026-11-01T00:00:00Z") => ({ last_interaction_at: last, created_at: created }) as Lead;

describe("isStale", () => {
  it("marca leads abiertos sin contacto hace 7 días o más", () => {
    expect(isStale(lead("2026-11-19T12:00:00Z"), open, NOW)).toBe(true);
    expect(isStale(lead("2026-11-25T12:00:00Z"), open, NOW)).toBe(false);
  });

  it("sin interacciones usa la fecha de alta; los cerrados nunca se marcan", () => {
    expect(isStale(lead(null, "2026-11-10T00:00:00Z"), open, NOW)).toBe(true);
    expect(isStale(lead("2026-10-01T00:00:00Z"), won, NOW)).toBe(false);
  });
});

describe("filtros en la URL", () => {
  it("ida y vuelta", () => {
    const f = { stage_id: "org-solari:st-new", agent_id: "none", q: "marcos" };
    expect(filtersFromParams(new URLSearchParams(filtersToQuery(f)))).toEqual(f);
    expect(filtersToQuery({})).toBe("");
  });
});
