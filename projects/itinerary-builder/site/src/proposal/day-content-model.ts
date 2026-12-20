import { serviceCatalog } from "./catalog";
import type { PlannerDay } from "./direction-model";
import type { Service } from "./model";
import {
  factsFor,
  operations,
  rateState,
  type OperationalProposal,
  type RateState,
  type ServiceFacts,
} from "./operations-model";
import type { VendorCosting } from "./vendor-rates";

export interface SavedActivity {
  service: Service;
  source: string;
  rate: RateState;
  facts?: ServiceFacts;
  costing?: VendorCosting;
}
export const activityKey = (service: Service) =>
  service.inventoryItemId ||
  `${service.title.toLowerCase()}|${service.vendorName || ""}`;

export function savedActivities(
  records: OperationalProposal[],
): SavedActivity[] {
  const saved = records.flatMap((p) =>
    p.days.flatMap((day, i) =>
      day.services
        .filter((s) => s.type === "Experience")
        .map((service) => ({
          service,
          source: p.title,
          rate: rateState(p, service),
          facts: factsFor(p, service, i + 1),
          costing: p.operations?.costings?.[service.id],
        })),
    ),
  );
  const catalog: SavedActivity[] = serviceCatalog
    .filter((s) => s.type === "Experience")
    .map((service) => ({
      service,
      source: "Vendor inventory",
      rate: service.price > 0 ? "Priced" : "Unpriced",
    }));
  const seen = new Set<string>();
  return [...saved, ...catalog].filter(({ service }) => {
    const key = activityKey(service);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function commitDayContent(
  p: OperationalProposal,
  day: PlannerDay,
  dayId: string | null,
  position: number,
  added: Record<string, SavedActivity>,
): Partial<OperationalProposal> {
  const days = dayId ? p.days.filter((d) => d.id !== dayId) : [...p.days];
  const target = dayId ? Math.min(position, days.length) : days.length;
  days.splice(target, 0, day);
  const o = operations(p),
    rates = { ...o.rates },
    facts = { ...o.facts },
    costings = { ...o.costings };
  for (const service of day.services) {
    const source = added[service.id];
    if (!source) continue;
    rates[service.id] = source.rate;
    facts[service.id] = {
      ...factsFor(p, service, target + 1),
      ...source.facts,
      startDay: target + 1,
      endDay: target + 1,
      confirmation: "To confirm",
    };
    if (source.costing)
      costings[service.id] = {
        ...structuredClone(source.costing),
        startDay: target + 1,
        endDay: target + 1,
      };
  }
  const ids = new Set(days.flatMap((d) => d.services.map((s) => s.id)));
  const keep = <T>(values: Record<string, T>) =>
    Object.fromEntries(Object.entries(values).filter(([id]) => ids.has(id)));
  return {
    days,
    operations: {
      ...o,
      rates: keep(rates),
      facts: keep(facts),
      costings: keep(costings),
    },
    pricing: p.pricing
      ? { ...p.pricing, serviceMargins: keep(p.pricing.serviceMargins) }
      : undefined,
  };
}
