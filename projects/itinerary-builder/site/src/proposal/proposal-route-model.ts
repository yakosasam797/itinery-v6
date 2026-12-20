import {
  validRoute,
  routeNights,
  newDay,
  type PlannerDay,
  type ProposalRoute,
} from "./direction-model";
import { operations, type OperationalProposal } from "./operations-model";

export { validRoute, routeNights } from "./direction-model";

export function routeLocations(route: ProposalRoute): string[] {
  return [
    ...route.stops.flatMap((stop) =>
      Array.from({ length: stop.nights }, () => stop.city),
    ),
    route.finalDayCity ||
      route.endCity ||
      route.stops.at(-1)?.city ||
      route.startCity,
  ];
}

export function routeMatchesDays(
  route: ProposalRoute,
  days: PlannerDay[],
): boolean {
  const locations = routeLocations(route);
  return (
    locations.length === days.length &&
    locations.every((city, i) => city === days[i].location)
  );
}

export function routeFor(p: OperationalProposal): ProposalRoute {
  if (p.route && validRoute(p.route) && routeMatchesDays(p.route, p.days))
    return p.route;
  const stops: ProposalRoute["stops"] = [];
  for (const day of p.days.slice(0, -1)) {
    const last = stops.at(-1);
    if (last && last.city === day.location) last.nights += 1;
    else stops.push({ id: day.id, city: day.location, nights: 1 });
  }
  if (!stops.length)
    stops.push({ id: p.days[0].id, city: p.days[0].location, nights: 0 });
  return {
    startCity: p.requirements?.departureCity || p.days[0].location,
    endCity: p.days.at(-1)!.location,
    stops,
  };
}

// A day's local place can change without discarding the trip's endpoints.
export function reconcileRouteDays(
  route: ProposalRoute,
  days: PlannerDay[],
): ProposalRoute {
  const stops: ProposalRoute["stops"] = [];
  for (const day of days.slice(0, -1)) {
    const last = stops.at(-1);
    if (last?.city === day.location) last.nights++;
    else stops.push({ id: day.id, city: day.location, nights: 1 });
  }
  if (!stops.length)
    stops.push({ id: days[0].id, city: days[0].location, nights: 0 });
  const finalDayCity = days.at(-1)!.location;
  return {
    ...route,
    stops,
    finalDayCity: finalDayCity === route.endCity ? undefined : finalDayCity,
  };
}

export function applyProposalRoute(
  p: OperationalProposal,
  route: ProposalRoute,
  start: string,
): Partial<OperationalProposal> {
  if (!validRoute(route))
    throw new Error(
      "Choose a city for every stop and use whole night counts, up to 59 nights in total.",
    );
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !Number.isFinite(Date.parse(`${start}T12:00:00Z`)) ||
    new Date(`${start}T12:00:00Z`).toISOString().slice(0, 10) !== start
  )
    throw new Error("Choose a valid departure date.");
  const clean: ProposalRoute = {
    startCity: route.startCity.trim(),
    endCity: route.endCity.trim(),
    ...(route.finalDayCity ? { finalDayCity: route.finalDayCity.trim() } : {}),
    stops: route.stops.map((stop) => ({ ...stop, city: stop.city.trim() })),
  };
  const locations = routeLocations(clean);
  const removedContent = p.days
    .slice(locations.length)
    .some(
      (day) =>
        day.services.length ||
        day.title.trim() ||
        day.description.trim() ||
        day.image,
    );
  if (removedContent)
    throw new Error(
      `Days ${locations.length + 1}–${p.days.length} have content. Move or remove that content before shortening the route.`,
    );
  const days = locations.map((location, i) => ({
    ...(p.days[i] || newDay(location)),
    location,
  }));
  const o = operations(p);
  const bound = (value: number) => Math.max(1, Math.min(days.length, value));
  const spans = <T extends { startDay: number; endDay: number }>(
    values: Record<string, T>,
  ) =>
    Object.fromEntries(
      Object.entries(values).map(([id, value]) => [
        id,
        {
          ...value,
          startDay: bound(value.startDay),
          endDay: Math.max(bound(value.startDay), bound(value.endDay)),
        },
      ]),
    );
  return {
    route: clean,
    start,
    days,
    destination: clean.stops
      .map((stop) => stop.city)
      .filter((city, i, all) => !i || city !== all[i - 1])
      .join(" → "),
    operations: {
      ...o,
      ratesReviewed: false,
      facts: spans(o.facts),
      costings: o.costings ? spans(o.costings) : undefined,
    },
  };
}
