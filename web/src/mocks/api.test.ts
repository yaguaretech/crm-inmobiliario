import { describe, expect, it } from "vitest";

import type { ClientSummary, Lead, Me, Stage } from "@/lib/api/types";
import { call } from "@/test/server";

/**
 * Executable spec of the API rules (multi-tenant, modules, permissions).
 * The FastAPI backend must pass the same cases (see api/README.md).
 */
const SOLARI_ADMIN = "usr-solari-admin";
const SOLARI_AGENT = "usr-solari-a1";
const SOLARI_OTHER_AGENT = "usr-solari-a2";
const RC_ADMIN = "usr-rc-admin";

describe("sesión", () => {
  it("sin token responde 401", async () => {
    expect((await call(null, "GET", "/me")).status).toBe(401);
    expect((await call(null, "GET", "/leads")).status).toBe(401);
  });

  it("/me trae organización, marca y módulos activos según el token", async () => {
    const solari = await call<Me>(SOLARI_ADMIN, "GET", "/me");
    expect(solari.data.organization.slug).toBe("solari");
    expect(solari.data.modules.map((m) => m.key)).toEqual(["aguavista"]);

    const rc = await call<Me>(RC_ADMIN, "GET", "/me");
    expect(rc.data.organization.slug).toBe("rioclaro");
    expect(rc.data.modules).toEqual([]);
  });

  it("la marca pública se pide por slug, sin sesión", async () => {
    const r = await call<{ branding: { display_name: string } }>(null, "GET", "/public/organizations/solari/branding");
    expect(r.status).toBe(200);
    expect(r.data.branding.display_name).toBe("Solari");
    expect((await call(null, "GET", "/public/organizations/nadie/branding")).status).toBe(404);
  });
});

describe("aislamiento entre organizaciones", () => {
  it("cada organización ve solo sus leads, clientes, catálogo y etapas", async () => {
    const solari = await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads");
    const rc = await call<Lead[]>(RC_ADMIN, "GET", "/leads");
    expect(solari.data).toHaveLength(14);
    expect(rc.data).toHaveLength(3);
    const ids = new Set(solari.data.map((l) => l.id));
    expect(rc.data.some((l) => ids.has(l.id))).toBe(false);

    const stages = await call<Stage[]>(RC_ADMIN, "GET", "/stages");
    expect(stages.data.every((s) => s.id.startsWith("org-rioclaro:"))).toBe(true);

    const devs = await call<unknown[]>(RC_ADMIN, "GET", "/developments");
    expect(devs.data).toHaveLength(2);
  });

  it("un recurso de otra organización responde 404, también al editar", async () => {
    const solariLead = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads")).data[0];
    expect((await call(RC_ADMIN, "GET", `/leads/${solariLead.id}`)).status).toBe(404);
    expect((await call(RC_ADMIN, "PATCH", `/leads/${solariLead.id}`, { stage_id: "org-rioclaro:st-won" })).status).toBe(404);
    expect((await call(RC_ADMIN, "GET", `/clients/${solariLead.client.id}`)).status).toBe(404);
    expect((await call(RC_ADMIN, "GET", "/units/unit-2451")).status).toBe(404);
  });

  it("no se pueden usar etapas, asesores ni inmuebles de otra organización", async () => {
    const lead = (await call<Lead[]>(RC_ADMIN, "GET", "/leads")).data[0];
    expect((await call(RC_ADMIN, "PATCH", `/leads/${lead.id}`, { stage_id: "org-solari:st-won" })).status).toBe(422);
    expect((await call(RC_ADMIN, "PATCH", `/leads/${lead.id}`, { assigned_agent_id: SOLARI_AGENT })).status).toBe(422);
    expect((await call(RC_ADMIN, "PATCH", `/leads/${lead.id}`, { unit_id: "unit-2451" })).status).toBe(404);
  });

  it("el teléfono duplicado se busca solo dentro de la organización", async () => {
    // Río Claro has a client with the same phone as a Solari client (seed): that is allowed.
    const phone = "+595 981 555 101";
    const inRc = await call<ClientSummary[]>(RC_ADMIN, "GET", `/clients?phone=${encodeURIComponent(phone)}`);
    expect(inRc.data).toHaveLength(1);
    expect(inRc.data[0].name).toBe("Marcos B.");

    const again = await call<{ code: string }>(SOLARI_ADMIN, "POST", "/clients", { name: "Otro Marcos", phone: "595981555101" });
    expect(again.status).toBe(409);
    expect(again.data.code).toBe("duplicate_phone");

    const otherOrg = await call(RC_ADMIN, "POST", "/clients", { name: "Nuevo", phone: "+54 376 400 0000" });
    expect(otherOrg.status).toBe(201);
  });
});

describe("módulo aguavista", () => {
  it("responde solo a la organización que lo tiene activo", async () => {
    const solari = await call<{ financing_plans: unknown[] }>(SOLARI_AGENT, "GET", "/modules/aguavista/plan");
    expect(solari.status).toBe(200);
    expect(solari.data.financing_plans).toHaveLength(3);
    expect((await call(RC_ADMIN, "GET", "/modules/aguavista/plan")).status).toBe(404);
  });
});

describe("módulo aguavista: lotes del master plan", () => {
  type Lot = { unit_id: string; status: string; polygon: number[][] | null; open_lead_count: number };

  it("lista los lotes con polígono solo para Solari", async () => {
    const r = await call<Lot[]>(SOLARI_AGENT, "GET", "/modules/aguavista/lots");
    expect(r.status).toBe(200);
    expect(r.data).toHaveLength(56);
    expect(r.data.every((l) => (l.polygon?.length ?? 0) >= 3)).toBe(true);
    expect(r.data.some((l) => l.open_lead_count > 0)).toBe(true);
    expect((await call(RC_ADMIN, "GET", "/modules/aguavista/lots")).status).toBe(404);
  });

  it("cambiar el estado del lote cambia el estado de la unidad", async () => {
    const lot = (await call<Lot[]>(SOLARI_AGENT, "GET", "/modules/aguavista/lots")).data.find((l) => l.status === "disponible")!;
    const r = await call<Lot>(SOLARI_AGENT, "PATCH", `/modules/aguavista/lots/${lot.unit_id}`, { status: "reservado" });
    expect(r.status).toBe(200);
    expect(r.data.status).toBe("reservado");
    expect((await call<{ status: string }>(SOLARI_AGENT, "GET", `/units/${lot.unit_id}`)).data.status).toBe("reservado");
    expect((await call(SOLARI_AGENT, "PATCH", `/modules/aguavista/lots/${lot.unit_id}`, { status: "regalado" })).status).toBe(422);
    expect((await call(RC_ADMIN, "PATCH", `/modules/aguavista/lots/${lot.unit_id}`, { status: "vendido" })).status).toBe(404);
  });
});

describe("permisos sobre leads", () => {
  const leadOf = async (agent: string) => (await call<Lead[]>(SOLARI_ADMIN, "GET", `/leads?agent_id=${agent}`)).data[0];

  it("un asesor cambia la etapa de sus leads pero no la de otros", async () => {
    const mine = await leadOf(SOLARI_AGENT);
    const ok = await call<Lead>(SOLARI_AGENT, "PATCH", `/leads/${mine.id}`, { stage_id: "org-solari:st-offer" });
    expect(ok.status).toBe(200);
    expect(ok.data.stage_id).toBe("org-solari:st-offer");

    const theirs = await leadOf(SOLARI_OTHER_AGENT);
    expect((await call(SOLARI_AGENT, "PATCH", `/leads/${theirs.id}`, { stage_id: "org-solari:st-offer" })).status).toBe(403);
  });

  it("solo un admin reasigna", async () => {
    const mine = await leadOf(SOLARI_AGENT);
    expect((await call(SOLARI_AGENT, "PATCH", `/leads/${mine.id}`, { assigned_agent_id: SOLARI_OTHER_AGENT })).status).toBe(403);
    const r = await call<Lead>(SOLARI_ADMIN, "PATCH", `/leads/${mine.id}`, { assigned_agent_id: SOLARI_OTHER_AGENT });
    expect(r.status).toBe(200);
    expect(r.data.assigned_agent?.id).toBe(SOLARI_OTHER_AGENT);
  });

  it("un lead creado por un asesor queda asignado a ese asesor", async () => {
    const client = (await call<ClientSummary[]>(SOLARI_AGENT, "GET", "/clients")).data[0];
    const r = await call<Lead>(SOLARI_AGENT, "POST", "/leads", { client_id: client.id, channel: "whatsapp", operation: "compra", assigned_agent_id: SOLARI_ADMIN });
    expect(r.status).toBe(201);
    expect(r.data.assigned_agent?.id).toBe(SOLARI_AGENT);
    expect(r.data.stage_id).toBe("org-solari:st-new");
  });
});

describe("filtros de leads", () => {
  it("filtra por etapa, sin asignar, canal, desarrollo y texto", async () => {
    const all = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads")).data;
    const byStage = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads?stage_id=org-solari:st-new")).data;
    expect(byStage.every((l) => l.stage_id === "org-solari:st-new")).toBe(true);

    const unassigned = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads?agent_id=none")).data;
    expect(unassigned.every((l) => l.assigned_agent === null)).toBe(true);
    expect(unassigned.length).toBeGreaterThan(0);

    const wa = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads?channel=whatsapp")).data;
    expect(wa).toHaveLength(all.filter((l) => l.channel === "whatsapp").length);

    // Leads on an Aguavista lot count as leads of the Aguavista development.
    const agua = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads?development_id=dev-42")).data;
    expect(agua.length).toBeGreaterThan(0);

    const q = (await call<Lead[]>(SOLARI_ADMIN, "GET", "/leads?q=benítez")).data;
    expect(q.map((l) => l.client.name)).toContain("Marcos Benítez");
  });
});
