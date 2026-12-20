import type { ProposalRoute } from "../direction-model";
import { details, operations } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { loadProposalVehicles, vehicleOf, VEHICLE_OPTIONS, type ProposalVehicle } from "./vehicles";

const hirePrefix = "route-hire-";
export const requestedVehiclesPrefix = "Requested vehicles: ";

export function legacyRouteVehicles(preferences: string): ProposalVehicle[] {
  if (!preferences.startsWith(requestedVehiclesPrefix)) return [];
  return loadProposalVehicles(preferences.slice(requestedVehiclesPrefix.length).split(", ").flatMap((entry) => {
    const match = /^(\d+) × (.+)$/.exec(entry);
    const vehicle = VEHICLE_OPTIONS.find(({ label }) => label === match?.[2]);
    return vehicle && match ? [{ type: vehicle.id, quantity: Number(match[1]) }] : [];
  }));
}

export function isRouteHire(service: Service) {
  return service.type === "Transfer" && (service.tierGroup ?? service.id).startsWith(hirePrefix);
}

function hireClass(service: Service) {
  return (service.tierGroup ?? service.id).slice(hirePrefix.length).split("--")[0];
}

export function routeVia(route: ProposalRoute) {
  return route.stops.map(({ city }) => city).filter((city, index, cities) =>
    city !== (index === 0 ? route.startCity : cities[index - 1]) &&
    (index !== cities.length - 1 || city !== route.endCity));
}

/** Each class is hired for the trip once. The quote uses dates and route facts from that single line. */
export function setRouteHires(
  proposal: OperationalProposal,
  requested: ProposalVehicle[],
  existing: Service[] = [],
  optionId?: string,
): Partial<OperationalProposal> {
  const route = proposal.requestedRoute ?? proposal.route;
  const firstDay = proposal.days[0];
  if (!route || !firstDay || (!requested.length && !existing.length)) return {};

  const allocated = new Map(existing.map((service) => [service.id, service]));
  const hires = proposal.days.flatMap(({ services }) => services.filter(isRouteHire));
  for (const { type, quantity } of requested) {
    const sameClass = hires.filter((service) => hireClass(service) === type);
    if (sameClass.some(({ tierIds }) => !optionId || !tierIds || tierIds.includes(optionId))) continue;
    const id = `${hirePrefix}${type}--${uid()}`;
    const sibling = sameClass[0];
    const { label, seats } = vehicleOf(type);
    allocated.set(id, {
      id, type: "Transfer", title: `${label} hire`, description: "", time: "", price: 0, cost: 0,
      image: "", layout: "text", internalNote: "", optional: false,
      vehicle: { type: `${quantity} × ${label}`, seats: quantity * seats, bags: 0 },
      ...(optionId && proposal.tiers?.length && { tierIds: [optionId], tierGroup: sibling?.tierGroup ?? sibling?.id }),
    });
  }
  if (!allocated.size) return {};

  const l = details(proposal);
  const ops = operations(proposal);
  const selections = { ...l.selections };
  const facts = { ...ops.facts };
  const rates = { ...ops.rates };
  const endDay = proposal.days.length;
  const via = routeVia(route);
  const dropoff = via.length ? `${route.endCity} via ${via.join(", ")}` : route.endCity;
  const description = `${route.startCity} → ${dropoff}`;
  const arrivals = Array.from(allocated.values(), (service) => {
    const type = hireClass(service);
    const count = selections[service.id]?.vehicles || requested.find((entry) => entry.type === type)?.quantity || 1;
    facts[service.id] = {
      ...facts[service.id], startDay: 1, endDay, pickup: route.startCity, dropoff, quantity: count,
      basis: "Per vehicle", roomType: "", mealPlan: "", confirmation: facts[service.id]?.confirmation ?? "To confirm",
    };
    selections[service.id] = {
      ...selections[service.id], startDay: 1, endDay, vehicles: count,
      tierId: selections[service.id]?.tierId ?? "", participantIds: selections[service.id]?.participantIds ?? [],
      bags: selections[service.id]?.bags ?? 0, handBags: selections[service.id]?.handBags ?? 0,
    };
    rates[service.id] ??= "Unpriced";
    return { ...service, description };
  });

  return {
    days: proposal.days.map((day, index) => ({
      ...day,
      services: [...day.services.filter(({ id }) => !allocated.has(id)), ...(index === 0 ? arrivals : [])],
      ...(day.plan && { plan: day.plan.filter(({ serviceId }) => !serviceId || !allocated.has(serviceId)) }),
    })),
    l: { ...l, selections, coverage: { ...l.coverage, transfers: true } },
    operations: { ...ops, facts, rates, ratesReviewed: false },
  };
}
