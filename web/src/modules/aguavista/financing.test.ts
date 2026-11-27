import { describe, expect, it } from "vitest";

import { computeFinancing, type FinancingPlan } from "./financing";

const plan = (p: Partial<FinancingPlan>): FinancingPlan => ({ id: "x", name: "x", down_payment_pct: 0, installments: 0, discount_pct: 0, annual_rate_pct: 0, ...p });

describe("computeFinancing (planes de Aguavista)", () => {
  it("contado con 10 % de descuento", () => {
    expect(computeFinancing(198000, plan({ down_payment_pct: 100, discount_pct: 10 }))).toEqual({ down_payment: 178200, balance: 0, installment: 0, total: 178200 });
  });

  it("30 % + 36 cuotas sin interés", () => {
    expect(computeFinancing(198000, plan({ down_payment_pct: 30, installments: 36 }))).toEqual({ down_payment: 59400, balance: 138600, installment: 3850, total: 198000 });
  });

  it("20 % + 60 cuotas al 6 % anual (cuota francesa)", () => {
    const r = computeFinancing(198000, plan({ down_payment_pct: 20, installments: 60, annual_rate_pct: 6 }));
    expect(r.down_payment).toBe(39600);
    expect(r.installment).toBe(3062);
    expect(r.total).toBeGreaterThan(198000);
  });
});
