/**
 * V4 · L "New proposal" form model: K's form with headcount-first travellers (rooms and families optional), a route
 * that alone sets the days, and "Services needed" as requirements (never bookings). Pure; unit-tested.
 */
import type { PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { details, operations } from "../l-model";
import { proposalAssignment } from "../team";
import { routeTotalNights, toProposalRoute, type FormErrors, type RouteDraft } from "../v4h/new-proposal-model";
import { buildKProposal, validateKForm, type KNewProposalForm } from "../v4k/new-proposal-model";
import { trimNames } from "../v4k/travellers-model";
import type { LService } from "./l-proposal";
import { applyLParty, lPartyErrors, type LParty } from "./l-travellers-model";

export interface LNewProposalForm extends Omit<KNewProposalForm, "party"> {
  party: LParty;
  services: LService[];
  assignees?: string[];
}

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

/** Stops staff have named. A stop added but not typed yet never counts or prints (“… 2N” was K's bug). */
export const namedStops = (route: Pick<RouteDraft, "stops">) => route.stops.filter(({ place }) => place.trim());

/** "Bengaluru → Srinagar 1N → Gulmarg 2N → Bengaluru"; empty stops are left out. */
export function lRouteSummary(route: RouteDraft): string {
  const end = route.endsWhereStarts ? route.start : route.end;
  return [route.start.trim(), ...namedStops(route).map(({ place, nights }) => `${place.trim()} ${nights}N`), end.trim()]
    .filter(Boolean).join(" → ");
}

/** Days follow the named stops: one per night plus the last day. Undefined without stops (staff set a day count). */
export function lRouteDays(route: Pick<RouteDraft, "stops">): number | undefined {
  const stops = namedStops(route);
  return stops.length ? routeTotalNights({ stops }) + 1 : undefined;
}

/** "4 nights · 5 days" */
export const lLength = (days: number) => `${plural(Math.max(0, days - 1), "night")} · ${plural(days, "day")}`;

/** The form's days: from the route when it has a named stop, else the plain day count. Never both. */
export const formDays = (form: Pick<LNewProposalForm, "route" | "days">, fallback: number) => lRouteDays(form.route) ?? form.days ?? fallback;

/** K's checks with L's party rules. An untyped stop is only an error once staff try to create the proposal. */
export function validateLForm(form: LNewProposalForm, sourceDays: readonly PlannerDay[] = [], includeDayStops = false): FormErrors {
  const k = validateKForm(toK(form), sourceDays);
  const { days: _days, ...rest } = k;
  const errors: FormErrors = { ...Object.fromEntries(Object.entries(rest).filter(([key]) => !key.startsWith("child.") && !key.startsWith("family.") && key !== "party")), ...lPartyErrors(form.party) };
  if (includeDayStops) {
    for (const { id, nights } of form.route.stops) {
      if (nights === 0) delete errors[`stop.${id}.nights`];
    }
  }
  if (!namedStops(form.route).length && (form.days === null || !Number.isInteger(form.days) || form.days < 1 || form.days > 60)) errors.days = "Choose 1 to 60 days.";
  return errors;
}

/** The K form underneath: days come from the route when it has stops, so the K builder never sees a conflict. */
function toK(form: LNewProposalForm): KNewProposalForm {
  const { party, services: _services, assignees: _assignees, ...rest } = form;
  return { ...rest, party: { families: party.families, rooms: party.rooms }, days: lRouteDays(form.route) === undefined ? form.days : null };
}

/** The finished proposal: K's build (route → days, contact, assignee), the L party, and the services needed. */
export function buildLProposal(base: OperationalProposal, form: LNewProposalForm): OperationalProposal {
  const route = { ...form.route, stops: namedStops(form.route) };
  const built = buildKProposal(base, toK({ ...form, route }));
  const withParty = applyLParty(built, { ...trimNames(form.party), roomsPlanned: form.party.roomsPlanned });
  const l = details(withParty);
  const wants = (service: LService) => form.services.includes(service);
  return {
    ...withParty,
    ...(form.assignees ? { operations: { ...operations(withParty), ...proposalAssignment(form.owner, form.assignees) } } : {}),
    lServicesNeeded: [...form.services],
    l: { ...l, coverage: { flights: wants("flights"), hotels: wants("hotels"), transfers: wants("transfers") } },
  };
}

export function lRequest(form: LNewProposalForm, fallbackDays: number): Pick<OperationalProposal, "requestedRoute" | "requestedDays"> {
  const route = toProposalRoute({ ...form.route, stops: namedStops(form.route) });
  return {
    requestedRoute: route.stops.length || route.startCity || route.endCity ? route : null,
    requestedDays: formDays(form, fallbackDays),
  };
}

/** Apply the requested trip details without rebuilding the working itinerary or replacing its services. */
export function updateLRequirements(base: OperationalProposal, form: LNewProposalForm, partyChanged: boolean): OperationalProposal {
  const { email, phone, countryCode } = form;
  const withParty = partyChanged ? applyLParty(base, { ...trimNames(form.party), roomsPlanned: form.party.roomsPlanned }) : base;
  const l = details(withParty);
  const wants = (service: LService) => form.services.includes(service);
  const request = lRequest(form, base.days.length);
  const previous = base.requestedRoute === undefined ? base.route : base.requestedRoute;
  if (request.requestedRoute && previous?.finalDayCity) request.requestedRoute.finalDayCity = previous.finalDayCity;
  return {
    ...withParty,
    title: form.title.trim(),
    client: form.customer.trim(),
    start: form.start,
    ...request,
    operations: { ...operations(withParty), ...proposalAssignment(form.owner, form.assignees ?? [form.owner]) },
    lServicesNeeded: [...form.services],
    l: { ...l,
      customerContact: { email: email.trim(), phone: phone.trim() ? `${countryCode} ${phone.trim()}` : "" },
      coverage: { flights: wants("flights"), hotels: wants("hotels"), transfers: wants("transfers") },
    },
  };
}
