import { newDay, type PlannerDay } from "./direction-model";
import { operations, type OperationalProposal } from "./operations-model";

function withRemainingServices(
  p: OperationalProposal,
  days: PlannerDay[],
): Partial<OperationalProposal> {
  const ids = new Set(days.flatMap((d) => d.services.map((s) => s.id)));
  const keep = <T>(values: Record<string, T>) =>
    Object.fromEntries(Object.entries(values).filter(([id]) => ids.has(id)));
  const o = operations(p);
  return {
    days,
    operations: {
      ...o,
      rates: keep(o.rates),
      facts: keep(o.facts),
      costings: o.costings ? keep(o.costings) : undefined,
    },
    pricing: p.pricing
      ? { ...p.pricing, serviceMargins: keep(p.pricing.serviceMargins) }
      : undefined,
  };
}
export function withoutService(
  p: OperationalProposal,
  dayId: string,
  serviceId: string,
): Partial<OperationalProposal> {
  return withRemainingServices(
    p,
    p.days.map((d) =>
      d.id === dayId
        ? {
            ...d,
            services: d.services.filter((s) => s.id !== serviceId),
            plan: d.plan?.filter((line) => line.serviceId !== serviceId),
          }
        : d,
    ),
  );
}
export function withoutDay(
  p: OperationalProposal,
  dayId: string,
): Partial<OperationalProposal> {
  const index = p.days.findIndex((d) => d.id === dayId);
  if (index < 0) return {};
  const days =
    p.days.length === 1
      ? [newDay(p.days[0].location)]
      : p.days.filter((d) => d.id !== dayId);
  const patch = withRemainingServices(p, days);
  const removedDay = index + 1;
  const bound = (value: number) => Math.max(1, Math.min(days.length, value));
  patch.operations = {
    ...patch.operations!,
    ratesReviewed: false,
    facts: Object.fromEntries(
      Object.entries(patch.operations!.facts).map(([id, f]) => {
        const startDay = bound(
          f.startDay > removedDay ? f.startDay - 1 : f.startDay,
        );
        return [
          id,
          {
            ...f,
            startDay,
            endDay: Math.max(
              startDay,
              bound(f.endDay >= removedDay ? f.endDay - 1 : f.endDay),
            ),
          },
        ];
      }),
    ),
    costings: patch.operations!.costings
      ? Object.fromEntries(
          Object.entries(patch.operations!.costings).map(([id, c]) => {
            const startDay = bound(
              c.startDay > removedDay ? c.startDay - 1 : c.startDay,
            );
            return [
              id,
              {
                ...c,
                startDay,
                endDay: Math.max(
                  startDay,
                  bound(c.endDay >= removedDay ? c.endDay - 1 : c.endDay),
                ),
              },
            ];
          }),
        )
      : undefined,
  };
  return patch;
}
