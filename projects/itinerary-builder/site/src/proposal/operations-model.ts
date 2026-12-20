import { isCustomerProposal, isProposal, sample, uid, type Service } from "./model";
import {
  dateAt,
  validRoute,
  dateLabel,
  blankProposal,
  quoteBreakdown,
  type PlannerProposal,
  type ProposalRoute,
  type TravelQuery,
} from "./direction-model";
import {
  calculateVendorCost,
  validVendorCosting,
  type VendorCosting,
} from "./vendor-rates";

export const operationsStorageKey = "parya.proposals.h.v1";
export const operationTabs = [
  "Overview",
  "Itinerary",
  "Costing",
  "Settings",
  "Preview",
  "Activity",
] as const;
export type OperationTab = (typeof operationTabs)[number];
export type RateState = "Unpriced" | "Priced" | "Included at no charge";
export interface RoomAllocation {
  id: string;
  adults: number;
  childAges: number[];
  infants: number;
  childBeds: "With bed" | "Without bed";
}
export interface ServiceFacts {
  quantity: number;
  basis: "Total" | "Per person" | "Per room" | "Per vehicle";
  startDay: number;
  endDay: number;
  roomType: string;
  mealPlan: string;
  pickup: string;
  dropoff: string;
  confirmation: "To confirm" | "Confirmed";
}
export interface ProposalEvent {
  id: string;
  at: string;
  title: string;
  note: string;
  actor: string;
}
export interface FrozenVersion {
  id: string;
  number: number;
  created: string;
  expires: string;
  revoked?: string;
  document: PlannerProposal;
  response?: {
    status: "Accepted" | "Declined" | "Changes requested";
    name: string;
    note: string;
    at: string;
  };
}
export interface Operations {
  costings?: Record<string, VendorCosting>;
  rateQuotes?: Record<string, import("./v4-rate-quotes").V4RateQuote>;
  rooms: RoomAllocation[];
  rates: Record<string, RateState>;
  facts: Record<string, ServiceFacts>;
  events: ProposalEvent[];
  versions: FrozenVersion[];
  notes: { id: string; at: string; text: string }[];
  owner: string;
  coAssignees?: string[];
  assignmentRoster?: string[];
  expiryDays: number;
  internalNote: string;
  archived: boolean;
  source?: string;
  ratesReviewed: boolean;
}
export type OperationalProposal = PlannerProposal & {
  operations?: Operations;
  /** The route entered on the proposal, before itinerary day edits reconcile `route`. */
  requestedRoute?: ProposalRoute | null;
  requestedDays?: number;
};
export const event = (
  title: string,
  note = "",
  actor = "Demo Owner",
): ProposalEvent => ({
  id: uid(),
  at: new Date().toISOString(),
  title,
  note,
  actor,
});
export function operations(p: OperationalProposal): Operations {
  return (
    p.operations || {
      rooms: [],
      rates: Object.fromEntries(
        p.days
          .flatMap((d) => d.services)
          .map((s) => [s.id, s.price > 0 ? "Priced" : "Unpriced"]),
      ),
      facts: {},
      events: [event("Draft created")],
      versions: [],
      notes: [],
      owner: "Demo Owner",
      expiryDays: 14,
      internalNote: "",
      archived: false,
      ratesReviewed: true,
    }
  );
}
export function rateState(p: OperationalProposal, s: Service): RateState {
  const costing = p.operations?.costings?.[s.id];
  if (costing) {
    if (calculateVendorCost(p, s, costing).issues.length) return "Unpriced";
    return costing.noCharge ? "Included at no charge" : "Priced";
  }
  return operations(p).rates[s.id] || (s.price > 0 ? "Priced" : "Unpriced");
}
export function factsFor(
  p: OperationalProposal,
  s: Service,
  day: number,
): ServiceFacts {
  return (
    operations(p).facts[s.id] || {
      quantity: 1,
      basis: "Total",
      startDay: day,
      endDay: day,
      roomType: "",
      mealPlan: "",
      pickup: "",
      dropoff: "",
      confirmation: "To confirm",
    }
  );
}
export function lineAmount(p: OperationalProposal, s: Service): number {
  const costing = p.operations?.costings?.[s.id];
  if (costing) return calculateVendorCost(p, s, costing).sell;
  const state = rateState(p, s);
  if (state === "Unpriced" || state === "Included at no charge") return 0;
  const index = p.days.findIndex((d) => d.services.some((x) => x.id === s.id));
  const f = factsFor(p, s, index + 1);
  const units = f.basis === "Total" ? 1 : f.quantity;
  const nights =
    f.basis === "Per room" ? Math.max(1, f.endDay - f.startDay) : 1;
  return Math.round(s.price * units * nights);
}
export function supplierCostFor(p: OperationalProposal, s: Service): number {
  const costing = p.operations?.costings?.[s.id];
  return costing ? calculateVendorCost(p, s, costing).supplierTotal : s.cost;
}
export function pricedProposal(p: OperationalProposal): PlannerProposal {
  return {
    ...p,
    days: p.days.map((d) => ({
      ...d,
      services: d.services.map((s) => ({ ...s, price: lineAmount(p, s) })),
    })),
  };
}
export function quoteFor(p: OperationalProposal) {
  const included = p.days.flatMap((d) => d.services).filter((s) => !s.optional);
  const unpriced = included.filter(
    (s) =>
      rateState(p, s) === "Unpriced" ||
      (rateState(p, s) === "Priced" && lineAmount(p, s) <= 0),
  ).length;
  const quote = quoteBreakdown(pricedProposal(p));
  return {
    ...quote,
    unpriced,
    complete:
      unpriced === 0 && (included.length > 0 || p.quotedPrice !== undefined),
  };
}
export function partyProblems(p: OperationalProposal): string[] {
  const rooms = operations(p).rooms;
  const problems: string[] = [];
  if (
    rooms.some(
      (r) =>
        !Number.isInteger(r.adults) ||
        r.adults < 1 ||
        r.adults > 100 ||
        !Number.isInteger(r.infants) ||
        r.infants < 0 ||
        r.infants > 99,
    )
  )
    problems.push(
      "Use whole, non-negative traveler counts with at least one adult in each room.",
    );
  if (!rooms.length) return ["Allocate the travelers to rooms in Settings."];
  if (rooms.length !== (p.rooms || 1))
    problems.push("Room allocation must match the room count.");
  const adults = p.travelers - (p.children || 0) - (p.infants || 0);
  if (
    rooms.reduce((n, r) => n + r.adults, 0) !== adults ||
    rooms.reduce((n, r) => n + r.childAges.length, 0) !== (p.children || 0) ||
    rooms.reduce((n, r) => n + r.infants, 0) !== (p.infants || 0)
  )
    problems.push("Allocate every adult, child and infant exactly once.");
  if (
    rooms.some(
      (r) =>
        r.adults < 1 ||
        r.childAges.some((a) => !Number.isInteger(a) || a < 2 || a > 17),
    )
  )
    problems.push(
      "Each room needs an adult; child ages must be 2–17. Infant ages are under 2.",
    );
  return problems;
}
export function readiness(p: OperationalProposal): string[] {
  const problems: string[] = [];
  for (const s of p.days
    .flatMap((d) => d.services)
    .filter((s) => !s.optional)) {
    const c = p.operations?.costings?.[s.id];
    if (c)
      problems.push(
        ...calculateVendorCost(p, s, c).issues.map((v) => `${s.title}: ${v}`),
      );
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(p.start) ||
    !Number.isFinite(Date.parse(p.start))
  )
    problems.push("Choose a valid departure date.");
  if (!Number.isInteger(p.travelers) || p.travelers < 1 || p.travelers > 100)
    problems.push("Use a valid party of 1 to 100 travelers.");
  if (
    p.days.some((d, i) =>
      d.services.some((s) => {
        const f = factsFor(p, s, i + 1);
        return (
          !Number.isInteger(f.quantity) ||
          f.quantity < 1 ||
          f.startDay < 1 ||
          f.endDay > p.days.length ||
          f.endDay < f.startDay
        );
      }),
    )
  )
    problems.push(
      "Review service quantities and dates; each span must fit the itinerary.",
    );
  if (!p.title.trim() || !p.client.trim())
    problems.push("Add a proposal title and customer.");
  if (!p.days.every((d) => d.location.trim()))
    problems.push("Add the place for every day.");
  if (!p.days.some((d) => d.description.trim() || d.services.length))
    problems.push("Add itinerary content or at least one service.");
  if (
    p.days.some((d) =>
      d.services.some((s) => !s.title.trim() || !s.description.trim()),
    )
  )
    problems.push("Give each service a title and customer description.");
  const q = quoteFor(p);
  if (q.unpriced)
    problems.push(
      `${q.unpriced} included service${q.unpriced === 1 ? "" : "s"} still need a rate or an explicit no-charge decision.`,
    );
  if (!q.complete || q.total <= 0)
    problems.push("Set a complete proposal price above zero.");
  if (!p.terms.trim())
    problems.push("Add payment and cancellation terms in Costing.");
  if (!operations(p).ratesReviewed)
    problems.push("Review copied rates and confirm their validity in Costing.");
  if (p.kind === "Trip" || !p.kind) problems.push(...partyProblems(p));
  return problems;
}
function customerDescription(p: OperationalProposal, s: Service): string {
  const index = p.days.findIndex((d) => d.services.some((x) => x.id === s.id));
  const f = factsFor(p, s, index + 1);
  const facts = [
    f.roomType,
    f.mealPlan,
    f.pickup ? `From: ${f.pickup}` : "",
    f.dropoff ? `To: ${f.dropoff}` : "",
    f.startDay !== f.endDay
      ? `${dateLabel(dateAt(p.start, f.startDay - 1))} to ${dateLabel(dateAt(p.start, f.endDay - 1))}`
      : "",
    f.basis !== "Total"
      ? `${f.quantity} ${f.basis === "Per person" ? "billable travelers" : f.basis === "Per room" ? "rooms" : "vehicles"}`
      : "",
  ];
  return [s.description, ...facts.filter(Boolean)].join(" | ");
}
// Explicit customer allowlist. Never spread a staff record into a customer snapshot.
export function customerDocument(p: OperationalProposal): PlannerProposal {
  const quote = quoteFor(p);
  return {
    id: p.id,
    title: p.title,
    client: p.client,
    destination: p.destination,
    start: p.start,
    travelers: p.travelers,
    rooms: p.rooms,
    children: p.children,
    infants: p.infants,
    intro: p.intro,
    cover: p.cover,
    inclusions: p.inclusions,
    exclusions: p.exclusions,
    terms: p.terms,
    status: "Ready",
    updated: p.updated,
    route: p.route ? structuredClone(p.route) : undefined,
    kind: p.kind,
    kinds: p.kinds ? [...p.kinds] : undefined,
    editMode: p.editMode,
    quotedPrice: quote.total,
    customerQuote: {
      itinerary: quote.base + quote.margin,
      tax: quote.tax,
      total: quote.total,
    },
    days: p.days.map((d) => ({
      id: d.id,
      title: d.title,
      location: d.location,
      description: d.description,
      image: d.image,
      services: d.services.map((s) => ({
        id: s.id,
        type: s.type,
        title: s.title,
        description: customerDescription(p, s),
        time: s.time,
        price: lineAmount(p, s),
        pricePending: rateState(p, s) === "Unpriced",
        image: s.image,
        layout: s.layout,
        optional: s.optional,
        ...(s.type === "Stay" && p.operations?.facts[s.id]
          ? {
              customerStay: {
                checkIn: dateAt(p.start, p.operations.facts[s.id].startDay - 1),
                checkOut: dateAt(p.start, p.operations.facts[s.id].endDay - 1),
                rooms:
                  p.operations.facts[s.id].basis === "Per room"
                    ? p.operations.facts[s.id].quantity
                    : p.rooms || 1,
                roomType: p.operations.facts[s.id].roomType,
                mealPlan: p.operations.facts[s.id].mealPlan,
              },
            }
          : {}),
        cost: 0,
        internalNote: "",
      })),
    })),
  };
}
export function freeze(p: OperationalProposal): FrozenVersion {
  const errors = readiness(p);
  if (errors.length) throw new Error(errors.join(" "));
  const now = new Date();
  const expires = new Date(now);
  expires.setDate(expires.getDate() + operations(p).expiryDays);
  return {
    id: uid(),
    number: operations(p).versions.length + 1,
    created: now.toISOString(),
    expires: expires.toISOString(),
    document: customerDocument(p),
  };
}
export function versionAvailable(v: FrozenVersion) {
  return !v.revoked && new Date(v.expires).getTime() > Date.now();
}
export function copyProposal(
  source: OperationalProposal,
  query?: TravelQuery,
  label = "Past proposal",
): OperationalProposal {
  const p = structuredClone(source);
  const oldOps = operations(source);
  const newOps = operations(blankProposal(query));
  const idMap: Record<string, string> = {};
  p.id = uid();
  p.title = `${source.title} (copy)`;
  p.client = query?.client || "";
  p.queryId = query?.id;
  p.start = query?.start || p.start;
  p.travelers = query?.travelers || 2;
  p.children = 0;
  p.infants = 0;
  p.rooms = 1;
  p.groups = 1;
  p.days = p.days.map((d) => ({
    ...d,
    id: uid(),
    services: d.services.map((s) => {
      const id = uid();
      idMap[s.id] = id;
      return { ...s, id };
    }),
  }));
  p.pricing = undefined;
  p.quotedPrice = undefined;
  p.decision = undefined;
  p.revision = undefined;
  p.requirements = undefined;
  p.status = "Draft";
  p.updated = new Date().toISOString();
  p.operations = {
    ...newOps,
    source: `${label}: ${source.title}`,
    ratesReviewed: false,
    events: [
      event(
        "Draft copied",
        `Independent copy of ${source.title}. Dates, travelers and prices need review.`,
      ),
    ],
    rates: Object.fromEntries(
      Object.entries(idMap).map(([old, id]) => [
        id,
        oldOps.rates[old] ||
          (p.days.flatMap((d) => d.services).find((s) => s.id === id)!.price > 0
            ? "Priced"
            : "Unpriced"),
      ]),
    ),
    facts: Object.fromEntries(
      Object.entries(idMap)
        .filter(([old]) => oldOps.facts[old])
        .map(([old, id]) => [
          id,
          { ...oldOps.facts[old], confirmation: "To confirm" },
        ]),
    ),
    costings: Object.fromEntries(
      Object.entries(idMap)
        .filter(([old]) => oldOps.costings?.[old])
        .map(([old, id]) => [id, structuredClone(oldOps.costings![old])]),
    ),
  };
  return p;
}
export function newOperationalProposal(
  query?: TravelQuery,
): OperationalProposal {
  const p = blankProposal(query);
  return { ...p, operations: operations(p) };
}
export function initialOperationalProposal(): OperationalProposal {
  const p: OperationalProposal = {
    ...sample(),
    kind: "Trip",
    editMode: "Advanced",
    rooms: 1,
    groups: 1,
    children: 0,
    infants: 0,
  };
  p.operations = {
    ...operations(p),
    rooms: [
      {
        id: uid(),
        adults: 2,
        childAges: [],
        infants: 0,
        childBeds: "Without bed",
      },
    ],
  };
  return p;
}
function validOperations(value: unknown): value is Operations {
  if (!value || typeof value !== "object") return false;
  const o = value as Operations;
  return (
    (o.costings === undefined ||
      (o.costings !== null &&
        typeof o.costings === "object" &&
        !Array.isArray(o.costings) &&
        Object.values(o.costings).every(validVendorCosting))) &&
    Array.isArray(o.rooms) &&
    o.rooms.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        Number.isInteger(r.adults) &&
        r.adults >= 0 &&
        r.adults <= 100 &&
        Array.isArray(r.childAges) &&
        r.childAges.every((a) => Number.isInteger(a) && a >= 2 && a <= 17) &&
        Number.isInteger(r.infants) &&
        r.infants >= 0 &&
        r.adults + r.childAges.length + r.infants > 0 &&
        ["With bed", "Without bed"].includes(r.childBeds),
    ) &&
    typeof o.rates === "object" &&
    o.rates !== null &&
    Object.values(o.rates).every((v) =>
      ["Unpriced", "Priced", "Included at no charge"].includes(v),
    ) &&
    typeof o.facts === "object" &&
    o.facts !== null &&
    Object.values(o.facts).every(
      (f) =>
        f &&
        Number.isInteger(f.quantity) &&
        f.quantity > 0 &&
        Number.isInteger(f.startDay) &&
        f.startDay >= 1 &&
        Number.isInteger(f.endDay) &&
        f.endDay >= f.startDay &&
        ["Total", "Per person", "Per room", "Per vehicle"].includes(f.basis) &&
        ["roomType", "mealPlan", "pickup", "dropoff"].every(
          (k) => typeof f[k as keyof ServiceFacts] === "string",
        ),
    ) &&
    Array.isArray(o.events) &&
    o.events.every(
      (e) =>
        e &&
        typeof e.id === "string" &&
        typeof e.title === "string" &&
        typeof e.note === "string" &&
        Number.isFinite(Date.parse(e.at)),
    ) &&
    Array.isArray(o.versions) &&
    o.versions.every(
      (v) =>
        v &&
        typeof v.id === "string" &&
        Number.isInteger(v.number) &&
        Number.isFinite(Date.parse(v.created)) &&
        Number.isFinite(Date.parse(v.expires)) &&
        isCustomerProposal(v.document) &&
        (!v.response ||
          (["Accepted", "Declined", "Changes requested"].includes(
            v.response.status,
          ) &&
            typeof v.response.name === "string" &&
            typeof v.response.note === "string" &&
            Number.isFinite(Date.parse(v.response.at)))),
    ) &&
    Array.isArray(o.notes) &&
    o.notes.every(
      (n) =>
        n &&
        typeof n.text === "string" &&
        typeof n.id === "string" &&
        Number.isFinite(Date.parse(n.at)),
    ) &&
    typeof o.owner === "string" &&
    (o.coAssignees === undefined ||
      (Array.isArray(o.coAssignees) && o.coAssignees.every((name) => typeof name === "string"))) &&
    (o.assignmentRoster === undefined ||
      (Array.isArray(o.assignmentRoster) && o.assignmentRoster.every((name) => typeof name === "string"))) &&
    typeof o.internalNote === "string" &&
    Number.isInteger(o.expiryDays) &&
    o.expiryDays >= 1 &&
    o.expiryDays <= 365 &&
    typeof o.archived === "boolean" &&
    typeof o.ratesReviewed === "boolean"
  );
}
export function isOperationalProposal(
  value: unknown,
): value is OperationalProposal {
  if (!isProposal(value)) return false;
  if (
    new Date(`${value.start}T00:00:00Z`).toISOString().slice(0, 10) !==
    value.start
  )
    return false;
  const p = value as OperationalProposal;
  return (
    validOperations(p.operations) &&
    (p.route === undefined || validRoute(p.route)) &&
    (p.requestedRoute == null || validRoute(p.requestedRoute, true)) &&
    (p.requestedDays === undefined || (Number.isInteger(p.requestedDays) && p.requestedDays >= 1 && p.requestedDays <= 60)) &&
    (p.kinds === undefined ||
      (Array.isArray(p.kinds) &&
        p.kinds.length > 0 &&
        new Set(p.kinds).size === p.kinds.length &&
        p.kinds.every((kind) =>
          ["Trip", "Visa", "Flight", "Stay", "Transfer"].includes(kind),
        ) &&
        p.kinds[0] === p.kind &&
        (!p.kinds.includes("Trip") || p.kinds.length === 1))) &&
    p.days.length <= 60 &&
    (!p.children || (Number.isInteger(p.children) && p.children >= 0)) &&
    (!p.infants || (Number.isInteger(p.infants) && p.infants >= 0)) &&
    (p.children || 0) + (p.infants || 0) < p.travelers &&
    (!p.pricing ||
      (Number.isFinite(p.pricing.taxPercent) &&
        p.pricing.taxPercent >= 0 &&
        p.pricing.taxPercent <= 100 &&
        Number.isFinite(p.pricing.marginPercent) &&
        p.pricing.marginPercent >= 0 &&
        p.pricing.marginPercent <= 100 &&
        ["overall", "service"].includes(p.pricing.marginMode) &&
        p.pricing.serviceMargins !== null &&
        typeof p.pricing.serviceMargins === "object" &&
        Object.values(p.pricing.serviceMargins).every(
          (v) => Number.isFinite(v) && v >= 0 && v <= 100,
        ))) &&
    (p.quotedPrice === undefined ||
      (Number.isFinite(p.quotedPrice) && p.quotedPrice >= 0))
  );
}
export function loadOperations(): {
  records: OperationalProposal[];
  recovered: boolean;
} {
  try {
    const raw = localStorage.getItem(operationsStorageKey);
    if (!raw)
      return { records: [initialOperationalProposal()], recovered: false };
    const data: unknown = JSON.parse(raw);
    if (
      Array.isArray(data) &&
      data.length &&
      data.every((p) => isOperationalProposal(p))
    )
      return { records: data, recovered: false };
  } catch {
    /* Keep corrupt data untouched; UI offers explicit reset. */
  }
  return { records: [initialOperationalProposal()], recovered: true };
}
