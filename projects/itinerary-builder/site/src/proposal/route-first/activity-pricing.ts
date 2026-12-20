import type { OperationalProposal } from "../l-types";
import type { PartySize } from "../v4b/contracts";
import { countParty, partyOf } from "../v4b/families-model";
import type { CommercialManualQuote } from "../v4o/commercial";

export const activityBands = [
  { key: "adults", label: "Adult" },
  { key: "children", label: "Child" },
  { key: "infants", label: "Infant" },
] as const;

type ActivityBand = (typeof activityBands)[number]["key"];
export type ActivityRateLines = Partial<Record<ActivityBand, { quantity: number; rate: number }>>;
export interface ActivityPricingDraft {
  mode: "group" | "rates";
  group: number | null;
  rates: Partial<Record<ActivityBand, number>>;
}

const minor = (value: number) => Math.round(value * 100);
const validMoney = (value: number) => value >= 0 && Number.isSafeInteger(minor(value));

export function activityParty(proposal: OperationalProposal, serviceId?: string): PartySize {
  if (serviceId) {
    const options = proposal.operations?.rateQuotes?.[serviceId]?.options;
    const ids = (options?.kind === "activity" ? options.participantIds : undefined)
      ?? proposal.l?.selections[serviceId]?.participantIds;
    if (ids?.length && proposal.l?.travellers.length) {
      const selected = new Set(ids);
      return countParty(proposal.l.travellers.filter(({ id }) => selected.has(id)));
    }
  }
  return partyOf(proposal, proposal);
}

export function activityPricingDraft(quote?: CommercialManualQuote): ActivityPricingDraft {
  const rates: ActivityPricingDraft["rates"] = {};
  for (const { key } of activityBands) {
    const line = quote?.perTraveller?.[key];
    if (line) rates[key] = line.rate;
  }
  return { mode: quote?.perTraveller ? "rates" : "group", group: quote?.perTraveller ? null : quote?.amount ?? null, rates };
}

export function activityQuoteNeedsReview(quote: CommercialManualQuote | undefined, party: PartySize) {
  return Boolean(quote?.perTraveller && activityRateTotal(quote.perTraveller, party) !== quote.amount);
}

export function activityRateTotal(lines: ActivityRateLines, party: PartySize): number | null {
  let total = 0;
  let hasTraveller = false;
  for (const { key } of activityBands) {
    const line = lines[key];
    const quantity = party[key];
    if (!quantity && !line) continue;
    if (!line || quantity < 1 || line.quantity !== quantity || !Number.isSafeInteger(quantity) || !validMoney(line.rate)) return null;
    hasTraveller = true;
    total += minor(line.rate) * quantity;
  }
  return hasTraveller && Number.isSafeInteger(total) ? total / 100 : null;
}

export function activityPricing(draft: ActivityPricingDraft, party: PartySize): {
  amount: number | null;
  perTraveller?: ActivityRateLines;
  issue?: string;
} {
  if (draft.mode === "group") {
    if (draft.group !== null && !validMoney(draft.group)) return { amount: null, issue: "Enter a group cost of zero or more." };
    return { amount: draft.group === null ? null : minor(draft.group) / 100 };
  }
  const activeBands = activityBands.filter(({ key }) => party[key] > 0);
  if (activeBands.every(({ key }) => draft.rates[key] === undefined)) return { amount: null };
  const perTraveller: ActivityRateLines = {};
  for (const { key, label } of activeBands) {
    const rate = draft.rates[key];
    if (rate === undefined || !validMoney(rate)) return { amount: null, issue: `Enter a rate of zero or more for each ${label.toLowerCase()}.` };
    perTraveller[key] = { quantity: party[key], rate: minor(rate) / 100 };
  }
  const amount = activityRateTotal(perTraveller, party);
  return amount === null ? { amount, issue: "Enter smaller rates for this activity." } : { amount, perTraveller };
}
