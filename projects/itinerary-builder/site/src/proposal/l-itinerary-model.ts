import type { PlannerDay } from "./direction-model";
import { commitDayContent } from "./day-content-model";
import { applySelection, defaultSelection, readInventory } from "./l-inventory";
import { details } from "./l-model";
import type { OperationalProposal } from "./l-types";
import { uid, type Service } from "./model";
import { orderedServices } from "./service-order";

// Keep supplier selections attached to their service as days move or disappear.
export function reconcileLSelections(
  p: OperationalProposal,
  days: PlannerDay[],
  l = details(p),
) {
  const ids = new Set(days.flatMap((d) => d.services.map((s) => s.id)));
  const bound = (n: number) => Math.max(1, Math.min(days.length, n));
  const remap = (n: number) => {
    const oldId = p.days[n - 1]?.id;
    const index = days.findIndex((d) => d.id === oldId);
    return index >= 0
      ? index + 1
      : bound(
          n -
            p.days
              .slice(0, n)
              .filter((d) => !days.some((next) => next.id === d.id)).length,
        );
  };
  return {
    ...l,
    selections: Object.fromEntries(
      Object.entries(l.selections)
        .filter(([id]) => ids.has(id))
        .map(([id, selection]) => {
          // A newly supplied selection already uses the new itinerary's positions.
          if (selection !== details(p).selections[id]) return [id, selection];
          const startDay = remap(selection.startDay);
          return [
            id,
            {
              ...selection,
              startDay,
              endDay: Math.max(startDay, remap(selection.endDay)),
            },
          ];
        }),
    ),
  };
}

export function editLService(
  p: OperationalProposal,
  service: Service,
  targetDay: string,
  position: number,
  serviceOrder: "chronological" | "manual",
) {
  const sourceDay = p.days.find((day) => day.services.some(({ id }) => id === service.id));
  const days = p.days.map((day) => {
    if (day !== sourceDay && day.id !== targetDay) return day;
    const services = day.services.filter(({ id }) => id !== service.id);
    if (day.id !== targetDay) return { ...day, services };
    services.splice(position, 0, service);
    return { ...day, services: orderedServices(services, serviceOrder), serviceOrder };
  });
  const l = reconcileLSelections(p, days);
  const selection = l.selections[service.id];
  if (selection && targetDay !== sourceDay?.id) {
    const startDay = days.findIndex(({ id }) => id === targetDay) + 1;
    l.selections[service.id] = {
      ...selection,
      startDay,
      endDay: Math.min(days.length, startDay + selection.endDay - selection.startDay),
    };
  }
  return { days, l };
}

export function commitLDay(
  p: OperationalProposal,
  day: PlannerDay,
  dayId: string | null,
  position: number,
): Partial<OperationalProposal> {
  const patch = commitDayContent(p, day, dayId, position, {});
  let next: OperationalProposal = {
    ...p,
    ...patch,
    l: reconcileLSelections(p, patch.days!),
  };
  const inventory = readInventory();
  for (const service of day.services) {
    if (next.l!.selections[service.id]) continue;
    const item = inventory.find((item) => item.id === service.inventoryItemId);
    if (!item) continue;
    next = {
      ...next,
      ...applySelection(
        next,
        service,
        defaultSelection(
          next,
          item,
          next.days.findIndex((d) => d.id === day.id) + 1,
        ),
      ),
    };
  }
  return {
    days: next.days,
    l: next.l,
    operations: next.operations,
    pricing: next.pricing,
  };
}

export function copyLDay(
  p: OperationalProposal,
  day: PlannerDay,
): Partial<OperationalProposal> {
  const index = p.days.findIndex((d) => d.id === day.id);
  const copy = {
    ...structuredClone(day),
    id: uid(),
    services: day.services.map((s) => ({ ...structuredClone(s), id: uid() })),
  };
  const days = [
    ...p.days.slice(0, index + 1),
    copy,
    ...p.days.slice(index + 1),
  ];
  const l = reconcileLSelections(p, days);
  for (let i = 0; i < day.services.length; i++) {
    const selection = details(p).selections[day.services[i].id];
    if (selection)
      l.selections[copy.services[i].id] = {
        ...structuredClone(selection),
        startDay: index + 2,
        endDay: Math.min(
          days.length,
          index + 2 + selection.endDay - selection.startDay,
        ),
      };
  }
  return { days, l };
}
