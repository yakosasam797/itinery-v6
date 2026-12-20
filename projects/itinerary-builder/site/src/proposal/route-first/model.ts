import { dateAt, newDay, type PlannerDay, type ProposalRoute } from "../direction-model";
import { details, newOperationalProposal, operations, partyPatch, type OperationalProposal } from "../l-model";
import type { AssignedRoom, Traveller } from "../l-types";
import { event, isOperationalProposal } from "../operations-model";
import { proposalAssignment } from "../team";
import { handoffKey, routeFirstStorageKey, type RouteFirstFamilyRequest, type RouteFirstHandoff, type RouteFirstIntake, type RouteSetupDraft } from "./handoff";
import { readRouteFirstDraft, writeRouteFirstDraft } from "./draft-storage";
import { daysBetween } from "../../supply/dates";
import { applyProposalRoute, routeFor, routeLocations, validRoute } from "../proposal-route-model";
import { regionByName } from "../v4l/regions";
import { isVariantAL } from "../variant";
import { routePhoto } from "./photos";
import { isRouteHire, legacyRouteVehicles, requestedVehiclesPrefix, setRouteHires } from "./transport";
import { loadProposalVehicles } from "./vehicles";

type Stops = ProposalRoute["stops"];
type RouteDayOptions = { manualDays?: boolean; inheritLocations?: boolean };

function stopAt(stops: Stops, index: number) {
  let first = 0;
  for (const stop of stops) {
    if (index >= first && index < first + stop.nights) return { stop, first };
    first += stop.nights;
  }
}

export function stayWindow(proposal: Pick<OperationalProposal, "route" | "requestedRoute" | "days" | "start">, dayId: string) {
  const i = proposal.days.findIndex(({ id }) => id === dayId);
  if (i < 0 || i >= proposal.days.length - 1) return;
  const route = proposal.requestedRoute ?? proposal.route;
  const window = route && stopAt(route.stops, i);
  if (!window) return;
  const { stop, first } = window;
  return { dayId: proposal.days[first].id, nights: stop.nights, city: stop.city,
    checkIn: dateAt(proposal.start, first), checkOut: dateAt(proposal.start, first + stop.nights) };
}

export function routeDayContext(proposal: Pick<OperationalProposal, "route" | "requestedRoute" | "days">, dayId: string) {
  const index = proposal.days.findIndex(({ id }) => id === dayId);
  const route = proposal.requestedRoute ?? proposal.route;
  return route && index >= 0 ? routeLocations(route)[index] : undefined;
}

function routeDay(route: ProposalRoute, city: string, index: number): PlannerDay {
  const window = stopAt(route.stops, index);
  const night = window ? index - window.first : 0;
  const region = regionByName(city);
  const title = !window ? (index ? "Departure" : city)
    : night ? `Explore ${city}` : index ? `On to ${city}` : `Arrive in ${city}`;
  return { ...newDay(city), title, image: routePhoto(city, night) ?? (night === 0 ? region?.image : undefined) ?? "" };
}

function newRouteDays(route: ProposalRoute, manualDays: boolean, inheritLocations: boolean) {
  return routeLocations(route).map((city, index) => manualDays
    ? newDay(inheritLocations ? city : "") : routeDay(route, city, index));
}

function savedRoute(id: string, setup: RouteFirstHandoff["route"], inheritLocations: boolean): ProposalRoute {
  const finalStop = setup.stops.at(-1)?.city;
  return {
    startCity: setup.pickup,
    endCity: setup.dropOff,
    ...(inheritLocations && finalStop && finalStop !== setup.dropOff && { finalDayCity: finalStop }),
    stops: setup.stops.length ? setup.stops : [{ id: `${id}:visit`, city: setup.dropOff, nights: 0 }],
  };
}

function requestedParty(request: Omit<RouteFirstFamilyRequest, "id" | "name">, lead: string, familyId?: string) {
  const adults = Number(request.adults);
  const family = familyId ? { familyId } : {};
  const travellers: Traveller[] = [
    ...Array.from({ length: adults }, (_, index): Traveller => ({
      id: crypto.randomUUID(), name: index === 0 ? lead : "", age: 30, category: "Adult", needs: "", ...family,
    })),
    ...request.childAges.map((age): Traveller => ({
      id: crypto.randomUUID(), name: "", age: Number(age), category: "Child", needs: "", ...family,
    })),
    ...Array.from({ length: Number(request.infants) }, (): Traveller => ({
      id: crypto.randomUUID(), name: "", age: 0, category: "Infant", needs: "", ...family,
    })),
  ];
  const rooms: AssignedRoom[] = Array.from({ length: Number(request.rooms) }, (): AssignedRoom => ({
    id: crypto.randomUUID(), travellerIds: [], childBeds: {}, beds: {}, ...family,
  }));
  const adultExtra = Number(request.adultExtraBeds);
  const childExtra = Number(request.childExtraBeds);
  const childWithout = Number(request.childrenWithoutBed);
  travellers.forEach((person, index) => {
    if (!rooms.length) return;
    const room = rooms[index % rooms.length];
    room.travellerIds.push(person.id);
    const childIndex = index - adults;
    if (person.category === "Adult") room.beds![person.id] = index >= adults - adultExtra ? "extra-bed" : "own";
    if (person.category === "Child") {
      const bed = childIndex < childExtra ? "extra-bed" : childIndex < childExtra + childWithout ? "cnb" : "own";
      room.beds![person.id] = bed;
      room.childBeds[person.id] = bed === "cnb" ? "Without bed" : "With bed";
    }
    if (person.category === "Infant") room.beds![person.id] = "shares";
  });
  return { travellers, rooms };
}

export function proposalFromRouteFirst(intake: RouteFirstIntake | RouteFirstHandoff): OperationalProposal {
  const { id, queryId, request, manualDays } = intake;
  const setup = "route" in intake ? intake.route : undefined;
  const inheritLocations = isVariantAL();
  const route = setup ? savedRoute(id, setup, inheritLocations) : undefined;
  const days = route ? newRouteDays(route, manualDays === true, inheritLocations) : [newDay("")];
  const nights = Math.min(59, Math.max(0, daysBetween(request.startDate, request.endDate)));
  const routeSetup: RouteSetupDraft | undefined = !route ? {
    startDate: request.startDate, endDate: request.endDate, pickup: "", dropOff: "", sameDropOff: true,
    stops: nights > 0 ? [{ id: crypto.randomUUID(), city: "", nights: 1 }] : [],
  } : undefined;
  const base = newOperationalProposal();
  const families = request.families?.length ? request.families.map((group, index) => ({
    ...requestedParty(group, index === 0 ? request.leadName : "", group.id), id: group.id, name: group.name.trim(),
  })) : undefined;
  const { travellers, rooms } = families ? {
    travellers: families.flatMap((family) => family.travellers),
    rooms: families.flatMap((family) => family.rooms),
  } : requestedParty(request, request.leadName);
  const preferences = request.vehicles ? `${requestedVehiclesPrefix}${request.vehicles}` : "";
  const routeVehicles = request.transport === undefined ? legacyRouteVehicles(preferences) : loadProposalVehicles(request.transport);
  const proposal = {
    ...base, id, queryId, days, route, requestedRoute: route ?? null, requestedDays: route ? days.length : nights + 1, routeSetup, routeVehicles,
    ...(manualDays && { routeDayAuthoring: "manual" as const }),
    title: `${request.destination} proposal`, client: request.leadName, destination: request.destination,
    start: setup?.startDate ?? request.startDate, cover: days.find(({ image }) => image)?.image ?? "",
    lRoomsPlanned: rooms.length > 0, commercialOptions: {},
    requirements: { customerType: "Individual" as const, destinationType: "Domestic" as const,
      email: request.email, phone: request.phone, departureCity: request.startingLocation, preferences },
    l: { ...details(base), preferences, customerContact: { email: request.email, phone: request.phone },
      ...(families && { families: families.map(({ id, name }) => ({ id, name })), billing: "lead" as const }),
      coverage: { flights: false, hotels: route ? days.length > 1 : nights > 0, transfers: Boolean(routeVehicles.length) } },
    operations: {
      ...operations(base),
      ...(request.assignees ? proposalAssignment(request.assignee, request.assignees) : { owner: request.assignee }),
      ...(request.assignmentRoster && { assignmentRoster: request.assignmentRoster }),
      events: [event(route ? "Created proposal and saved route" : "Created proposal")],
    },
  };
  const withParty = { ...proposal, ...partyPatch(proposal, travellers, rooms) };
  return { ...withParty, ...setRouteHires(withParty, routeVehicles) };
}

export async function acceptRouteFirstHandoff(id: string | null, stored: string | null): Promise<string | null> {
  if (!id) return stored;
  const key = handoffKey(id);
  const raw = sessionStorage.getItem(key);
  const routeFirstStorage = routeFirstStorageKey();
  for (let attempt = 0; attempt < 3; attempt++) {
    const next = routeFirstHandoffUpdate(id, stored, raw);
    if (next === stored || (next !== null && await writeRouteFirstDraft(routeFirstStorage, stored, next))) {
      if (raw) sessionStorage.removeItem(key);
      return next;
    }
    stored = await readRouteFirstDraft(routeFirstStorage);
  }
  throw new Error("Another tab is saving proposals. Try opening this proposal again.");
}

function routeFirstHandoffUpdate(id: string, stored: string | null, handoff: string | null): string | null {
  let parsed: unknown;
  try { parsed = JSON.parse(stored ?? "[]"); }
  catch (error) { if (handoff) throw error; return stored; }
  if (!Array.isArray(parsed)) {
    if (handoff) throw new Error("Saved proposals could not be opened.");
    return stored;
  }
  const index = parsed.findIndex((proposal) => proposal?.id === id);
  if (index < 0) {
    if (!handoff) return stored;
    const proposal = proposalFromRouteFirst(JSON.parse(handoff));
    if (proposal.id !== id || !isOperationalProposal(proposal)) throw new Error("The planned route could not be opened.");
    return JSON.stringify([proposal, ...parsed]);
  }
  const proposal = parsed[index] as OperationalProposal;
  if (!isOperationalProposal(proposal) || proposal.routeVehicles !== undefined) return stored;
  const routeVehicles = legacyRouteVehicles(proposal.l?.preferences ?? "");
  if (!routeVehicles.length) return stored;
  const hasTransfers = proposal.days.some(({ services }) => services.some(({ type }) => type === "Transfer"));
  parsed[index] = { ...proposal, routeVehicles, ...(!hasTransfers && setRouteHires(proposal, routeVehicles)) };
  return JSON.stringify(parsed);
}

function routeFirstDays(
  proposal: OperationalProposal, next: ProposalRoute, start: string, manualDays: boolean, inheritLocations: boolean,
) {
  const previous = proposal.requestedRoute ?? proposal.route ?? (proposal.days.length ? routeFor(proposal) : undefined);
  if (!previous) return undefined;
  const locations = routeLocations(next);
  const previousLocations = routeLocations(previous);
  const nextDays = locations.map((city, index) => {
    const target = stopAt(next.stops, index);
    let priorIndex = previous.stops.reduce((total, stop) => total + stop.nights, 0);
    if (target) {
      priorIndex = 0;
      for (const stop of previous.stops) {
        if (stop.id === target.stop.id) break;
        priorIndex += stop.nights;
      }
      priorIndex += index - target.first;
    }
    const old = proposal.days[priorIndex];
    const oldStop = stopAt(previous.stops, priorIndex);
    const sameStop = oldStop?.stop.id === target?.stop.id;
    if (old && sameStop && (manualDays || previousLocations[priorIndex] === city)) {
      if (inheritLocations && (!old.location || old.location === previousLocations[priorIndex])) return { ...old, location: city };
      return old;
    }
    return manualDays ? newDay(inheritLocations ? city : "") : routeDay(next, city, index);
  });
  const candidate = { ...proposal, start, requestedRoute: next, days: nextDays };
  for (const [index, day] of proposal.days.entries()) {
    const nextIndex = nextDays.findIndex(({ id }) => id === day.id);
    const before = stayWindow(proposal, day.id);
    const after = stayWindow(candidate, day.id);
    const hasStay = day.services.some(({ type }) => type === "Stay");
    const stayChanged = (!manualDays || hasStay) && (before?.checkIn !== after?.checkIn || before?.checkOut !== after?.checkOut
      || (manualDays && before?.city !== after?.city));
    const autoHires = new Set(day.services.filter(isRouteHire).map(({ id }) => id));
    const authored = day.services.some(({ id }) => !autoHires.has(id)) || day.plan?.some(({ serviceId }) => !serviceId || !autoHires.has(serviceId));
    const routeCityChanged = inheritLocations && nextIndex >= 0 && previousLocations[index] !== locations[nextIndex];
    if ((authored || proposal.lStaffNotes?.[day.id]) &&
      (nextIndex !== index || start !== proposal.start || stayChanged || routeCityChanged)) {
      throw new Error(`Review the services on Day ${index + 1} before changing its dates or stop.`);
    }
    if (nextIndex < 0 || routeCityChanged) {
      const original = manualDays ? undefined : routeDay(previous, day.location, index);
      const editedLocation = day.location && (!inheritLocations || day.location !== previousLocations[index]);
      const edited = day.description || (original ? day.title !== original.title || day.image !== original.image
        : day.title || day.image || editedLocation || day.gallery?.length || day.media?.length || day.weatherOverride);
      if (edited)
        throw new Error(`Review the edits on Day ${index + 1} before changing its stop.`);
    }
  }
  return nextDays;
}

export function applyRouteFirstEdit(
  proposal: OperationalProposal, route: ProposalRoute, start: string, options: RouteDayOptions = {},
): Partial<OperationalProposal> {
  if (!validRoute(route)) return applyProposalRoute(proposal, route, start);
  if (!route.startCity.trim() || !route.endCity.trim()) throw new Error("Enter a pickup and drop-off location.");
  const manualDays = options.manualDays === true || proposal.routeDayAuthoring === "manual";
  const days = routeFirstDays(proposal, route, start, manualDays, options.inheritLocations ?? isVariantAL());
  if (!days) return applyProposalRoute(proposal, route, start);
  const patch = {
    ...applyProposalRoute({ ...proposal, days }, route, start),
    days,
    requestedRoute: route,
    requestedDays: days.length,
    cover: !manualDays && proposal.cover === proposal.days.find(({ image }) => image)?.image
      ? days.find(({ image }) => image)?.image ?? "" : proposal.cover,
  };
  const existing = proposal.days.flatMap(({ services }) => services.filter(isRouteHire));
  return { ...patch, ...setRouteHires({ ...proposal, ...patch }, [], existing) };
}

export function appendRouteDay(proposal: OperationalProposal): Partial<OperationalProposal> & { days: PlannerDay[] } {
  const previous = proposal.requestedRoute ?? proposal.route;
  if (proposal.routeSetup || !proposal.days.length || !validRoute(previous, true)
    || routeLocations(previous).length !== proposal.days.length) {
    throw new Error("Save the route before adding a day.");
  }
  if (proposal.days.length >= 60) throw new Error("This trip already has 60 days.");
  const city = routeLocations(previous).at(-1)?.trim();
  if (!city) throw new Error("Enter a final city in the route before adding a day.");

  const lastStop = previous.stops.at(-1);
  const stops = lastStop?.city.trim() === city
    ? [...previous.stops.slice(0, -1), { ...lastStop, nights: lastStop.nights + 1 }]
    : [...previous.stops, { id: crypto.randomUUID(), city, nights: 1 }];
  if (stops.length > 20) throw new Error("Adding a night in the final city would exceed the route’s 20-stop limit.");

  // The new night extends the itinerary. Existing hires, transfers and stays keep their agreed dates and quotes.
  const days = [...proposal.days, newDay(isVariantAL() ? city : "")];
  const patch = applyProposalRoute({ ...proposal, days }, { ...previous, stops }, proposal.start);
  return { ...patch, days, destination: proposal.destination, requestedRoute: patch.route, requestedDays: days.length };
}

export function saveRouteSetup(proposal: OperationalProposal, draft: RouteSetupDraft, options: RouteDayOptions = {}): Partial<OperationalProposal> {
  const setup = { ...draft, pickup: draft.pickup.trim(),
    dropOff: (draft.sameDropOff ? draft.pickup : draft.dropOff).trim(),
    stops: draft.stops.map((stop) => ({ ...stop, city: stop.city.trim() })),
  };
  const inheritLocations = options.inheritLocations ?? isVariantAL();
  const route = savedRoute(proposal.id, setup, inheritLocations);
  const previous = proposal.requestedRoute ?? proposal.route;
  if (!inheritLocations && previous?.finalDayCity && previous.finalDayCity !== previous.endCity) route.finalDayCity = previous.finalDayCity;
  if (!validRoute(route)) throw new Error("Review the stops and nights.");
  const manualDays = options.manualDays === true || proposal.routeDayAuthoring === "manual";
  if (!proposal.routeSetup && proposal.days.length) return {
    ...applyRouteFirstEdit(proposal, route, setup.startDate, { manualDays, inheritLocations }), destination: proposal.destination, requestedRoute: route,
  };
  const days = newRouteDays(route, manualDays, inheritLocations);
  const patch = { ...applyProposalRoute({ ...proposal, days }, route, setup.startDate),
    destination: proposal.destination, days, requestedRoute: route, requestedDays: days.length, routeSetup: undefined,
    ...(manualDays && { routeDayAuthoring: "manual" as const }),
    cover: manualDays ? proposal.cover : days.find(({ image }) => image)?.image ?? "",
  };
  return { ...patch, ...setRouteHires({ ...proposal, ...patch }, proposal.routeVehicles ?? []) };
}
