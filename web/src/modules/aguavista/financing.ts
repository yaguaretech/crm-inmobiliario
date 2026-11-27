import type { AguavistaPlan } from "@/lib/api/types";

export type FinancingPlan = AguavistaPlan["financing_plans"][number];
export type FinancingResult = { down_payment: number; balance: number; installment: number; total: number };

/** French amortization when there is a rate; balance / installments otherwise. Rounded to whole units. */
export function computeFinancing(price: number, plan: FinancingPlan): FinancingResult {
  const net = price * (1 - plan.discount_pct / 100);
  const down = net * (plan.down_payment_pct / 100);
  const balance = net - down;
  if (plan.installments === 0 || balance === 0) return { down_payment: Math.round(down), balance: 0, installment: 0, total: Math.round(down) };
  const r = plan.annual_rate_pct / 100 / 12;
  const installment = r === 0 ? balance / plan.installments : (balance * r) / (1 - Math.pow(1 + r, -plan.installments));
  return {
    down_payment: Math.round(down),
    balance: Math.round(balance),
    installment: Math.round(installment),
    total: Math.round(down + installment * plan.installments),
  };
}
