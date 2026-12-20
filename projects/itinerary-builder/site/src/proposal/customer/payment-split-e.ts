import type { CustomerPaymentPlan, CustomerPaymentStep } from "../v4b/contracts";
import { sum } from "./price-breakdown";

// V4 · E only: the whole trip's payment schedule. Payment is for the whole trip; families are only a price breakdown.

export type Payer = CustomerPaymentPlan["payers"][number];

const stepKey = ({ label, dueText }: CustomerPaymentStep) => `${label}\u0000${dueText}`;

/** One timeline for everyone: each step is the payers' amounts for that step added together (same due dates). */
export function wholeTripPayer(payers: readonly Payer[], name: string): Payer | undefined {
  if (!payers.length) return;
  if (payers.length === 1) return { ...payers[0], name };
  const steps = new Map<string, CustomerPaymentStep>();
  for (const payer of payers) for (const step of payer.steps) {
    const key = stepKey(step);
    const seen = steps.get(key);
    steps.set(key, seen ? { ...seen, amount: seen.amount + step.amount, tcs: seen.tcs + step.tcs, pays: seen.pays + step.pays } : { ...step });
  }
  const total = sum(payers.map((payer) => payer.total));
  const ordered = [...steps.values()].map((step) => ({
    ...step,
    // A percentage stays true only when every payer pays the same percentage at this step.
    percentLabel: payers.every((payer) => payer.steps.some((own) => stepKey(own) === stepKey(step) && own.percentLabel === step.percentLabel))
      ? step.percentLabel : undefined,
  }));
  return { familyId: "trip", name, total, tcs: sum(payers.map((payer) => payer.tcs)), pays: sum(payers.map((payer) => payer.pays)), steps: ordered };
}
