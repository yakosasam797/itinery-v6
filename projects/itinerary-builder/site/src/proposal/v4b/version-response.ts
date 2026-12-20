import type { FrozenVersion } from "../l-types";
import { resolvePaymentPlan } from "./payment-resolve";

export function withVersionResponse(v: FrozenVersion, response: NonNullable<FrozenVersion["response"]>): FrozenVersion {
  if (response.status !== "Accepted" || !v.document.tiers?.length) return { ...v, response };
  const tier = v.document.tiers.find(({ id }) => id === response.tierId)
    ?? (response.tierId ? undefined : v.document.tiers.find(({ recommended }) => recommended));
  if (!tier || tier.priceBreakdown.status !== "ready" || !v.document.leadName)
    throw new Error("Choose a priced option and confirm as the lead traveller.");
  return {
    ...v,
    response: { ...response, tierId: tier.id, acceptedBy: v.document.leadName },
    document: { ...v.document, tiers: v.document.tiers.map((option) => option.id === tier.id
      ? { ...option, payments: resolvePaymentPlan(option.payments, { travelStart: v.document.start, acceptedAt: response.at }) }
      : option) },
  };
}
