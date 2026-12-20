import { travelMunkBrandKit } from "../../brand/example-brand-kit";
import { daysBetween } from "../../supply/dates";
import { freeze, operations, withVersionResponse } from "../l-model";
import type { FrozenVersion, OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { deleteTier, tiersOf } from "../v4b/tiers-model";
import { roomPlanOf } from "../v4e/rooms-model";
import { commercialSummary, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { setDetailedSelling, type SellingCharge } from "../v4p/detailed";
import { bedForRoomGuest } from "../v4q/rooming";
import { stayChargeAmount, stayChargesTotal, type StaySupplierCharge } from "../v4q/supplier-stay-charges";
import { rRajasthanProposal } from "../v4r/demo";
import { stayRoomLabels } from "../v4r/rooming";
import { withStandardDemoOption } from "../route-first/demo-option";
import { demoTransportQuote, withDemoTransport } from "./demo-transport";
import { calculateTransportCost } from "./transport-cost";

export const sRajasthanId = "v4s-rajasthan";
export const tRajasthanId = "v4t-rajasthan";
export const isSExample = (proposal: { id: string }) => proposal.id === sRajasthanId;
export const isTExample = (proposal: { id: string }) => proposal.id === tRajasthanId;

// Fixture values for the complete demo. These are entered agency costs, independent of the supplier catalogue.
const roomRates: Record<string, { rooms: Record<string, number>; extraBed: number; withoutBed: number }> = {
  "jaipur-stay": { rooms: { Standard: 8_900, Deluxe: 10_600 }, extraBed: 2_000, withoutBed: 600 },
  "pushkar-stay": { rooms: { Standard: 5_900, Deluxe: 7_400 }, extraBed: 1_600, withoutBed: 450 },
  "pushkar-split": { rooms: { Standard: 4_900, Deluxe: 6_200 }, extraBed: 1_250, withoutBed: 350 },
  "jodhpur-stay": { rooms: { Standard: 6_600, Deluxe: 8_100, "Heritage suite": 10_900 }, extraBed: 1_650, withoutBed: 500 },
  "udaipur-stay": { rooms: { Standard: 9_600, Deluxe: 11_600 }, extraBed: 2_050, withoutBed: 700 },
  "jaipur-stay-premium": { rooms: { Deluxe: 35_000, "Palace room": 43_500 }, extraBed: 5_200, withoutBed: 1_350 },
  "pushkar-stay-premium": { rooms: { Deluxe: 10_900, "Lake-view suite": 15_500 }, extraBed: 2_500, withoutBed: 800 },
  "pushkar-split-premium": { rooms: { Deluxe: 6_900, "Lake-view room": 9_200 }, extraBed: 1_750, withoutBed: 600 },
  "jodhpur-stay-premium": { rooms: { Deluxe: 32_500, "Palace room": 41_500 }, extraBed: 5_500, withoutBed: 1_450 },
  "udaipur-stay-premium": { rooms: { Deluxe: 37_000, "Luxury lake-view room": 49_000 }, extraBed: 5_900, withoutBed: 1_650 },
};

const serviceRates: Readonly<Record<string, number>> = {
  "amber-fort": 8_600,
  "city-palace": 11_800,
  fort: 9_300,
  jaswant: 4_200,
  "jain-temple": 3_800,
  "udaipur-palace": 10_200,
  "pichola-boat": 10_350,
};

function roomCharges(proposal: OperationalProposal, service: Service) {
  const rates = roomRates[service.id];
  const plan = roomPlanOf(proposal, service);
  if (!plan?.length || !rates) throw new Error(`Add room rates for ${service.title}.`);
  const names = stayRoomLabels(proposal, plan);
  const guests = new Map(proposal.l?.travellers.map((person) => [person.id, person]));
  return plan.flatMap((room) => {
    const name = names.get(room.id)!;
    const roomType = room.roomTypeName || service.customerStay?.roomType || "";
    const rate = rates.rooms[roomType];
    if (rate === undefined) throw new Error(`Add the ${roomType} rate for ${service.title}.`);
    const nightly = (label: string, price: number, travellerIds: string[], supplement = false) => ({
      supplier: { label, basis: "night", quantity: 1, rate: price, ...(supplement && { kind: "guest-supplement" }) } satisfies StaySupplierCharge,
      travellerIds,
    });
    const occupants = room.travellerIds.map((id) => guests.get(id)!);
    const billable = occupants.filter((person) => bedForRoomGuest(room, person) === "own" && person.category !== "Infant");
    return [
      nightly(`${name} · ${roomType}`, rate, billable.map(({ id }) => id)),
      ...occupants.flatMap((person) => {
        const bed = bedForRoomGuest(room, person);
        if (person.category === "Infant") return [nightly(`${name} · Infant sharing a bed`, 0, [person.id], true)];
        if (person.category === "Adult") return bed === "extra-bed"
          ? [nightly(`${name} · Adult extra bed`, rates.extraBed, [person.id], true)] : [];
        const label = bed === "extra-bed" ? "extra bed" : bed === "own" ? "own bed" : "without bed";
        const amount = bed === "extra-bed" ? rates.extraBed : bed === "own" ? 0 : rates.withoutBed;
        return [nightly(`${name} · Child age ${person.age} · ${label}`, amount, [person.id], true)];
      }),
    ];
  });
}

function priceOption(proposal: OperationalProposal, optionId: string) {
  const markup = optionId === "premium" ? 1.16 : 1.18;
  const charges: Record<string, SellingCharge[]> = {};
  let subtotal = 0;
  let next = proposal;
  for (const { service, required } of commercialSummary(proposal, optionId).services) {
    const { id, customerStay: stay, sellingPackage } = service;
    const coveredByServiceId = sellingPackage?.coveredBy;
    const covered = Boolean(coveredByServiceId);
    const rooms = stay ? roomCharges(proposal, service) : undefined;
    const stayCharges = rooms?.map(({ supplier }) => supplier);
    const nights = stay ? daysBetween(stay.checkIn, stay.checkOut) : 0;
    const transport = service.type === "Transfer" ? demoTransportQuote(id) : undefined;
    const amount = stayCharges ? stayChargesTotal(stayCharges, nights) : covered ? 0
      : transport ? calculateTransportCost(transport) : serviceRates[id];
    if (amount == null) throw new Error(`Add a cost for ${service.title}.`);
    next = { ...next, ...setCommercialManual(next, optionId, id, {
      supplier: "", origin: "agency-data", amount, currency: "INR", stayCharges, transport,
      ...(covered && { note: "Included in the grouped service cost." }),
      ...(isTExample(proposal) && coveredByServiceId && { coveredByServiceId }),
    }) };
    const rows = rooms
      ? rooms.map(({ supplier, travellerIds }) => ({
          label: supplier.label, amount: Math.round(stayChargeAmount(supplier, nights)! * markup), travellerIds,
        }))
      : [{ label: covered ? "Included in the package" : service.title,
          amount: required ? Math.round(amount * markup) : 12_600 }];
    charges[id] = rows;
    if (required) subtotal += rows.reduce((sum, line) => sum + line.amount, 0);
  }
  next = { ...next, ...setCommercialPrice(next, optionId, { mode: "package", amount: subtotal, taxPercent: 5, gstBasis: "exclusive" }) };
  return { ...next, ...setDetailedSelling(next, optionId, { mode: "detailed", charges }) };
}

export function sRajasthanDraft(id = sRajasthanId, standardOnly = false): OperationalProposal {
  const source = withDemoTransport(rRajasthanProposal());
  const lead = "Maya Mehta";
  const contact = { email: "maya.mehta@example.com", phone: "+1 202 555 0184" };
  const draft: OperationalProposal = {
    ...source,
    id,
    tiers: source.tiers?.map((tier) => tier.id === "premium"
      ? { ...tier, note: "Palace and resort stays with a private Force Traveller" }
      : { ...tier, note: "Heritage stays with two Toyota Innova Crystas" }),
    inclusions: source.inclusions.replace("Two private air-conditioned cars and drivers", "Private air-conditioned transport with a driver"),
    client: lead,
    requirements: { ...source.requirements!, ...contact },
    l: {
      ...source.l!,
      billing: "per-family",
      customerContact: contact,
      travellers: source.l!.travellers.map((person) => person.id === "edge-maya" ? { ...person, name: lead } : person),
    },
    operations: {
      ...operations(source),
      events: operations(source).events.map((record, index) => ({ ...record, id: `${id}-event-${index + 1}` })),
    },
  };
  if (standardOnly) {
    const standard = withStandardDemoOption(draft);
    return priceOption(standard, tiersOf(standard)[0].id);
  }
  return tiersOf(draft).reduce((priced, option) => priceOption(priced, option.id), draft);
}

export function sRajasthanProposal(id = sRajasthanId, standardOnly = false): OperationalProposal {
  const draft = sRajasthanDraft(id, standardOnly);
  if (standardOnly) return draft;
  const leadBilling: OperationalProposal = { ...draft, l: { ...draft.l!, billing: "lead" } };
  const accepted: OperationalProposal = {
    ...draft,
    tiers: tiersOf(draft).map((tier) => ({
      ...tier,
      schedule: { ...tier.schedule, source: "edited", balance: { label: "Balance", due: { kind: "before-travel", days: 3 } } },
    })),
  };
  const versions: FrozenVersion[] = [];
  const save = (proposal: OperationalProposal, created: string, response: Omit<NonNullable<FrozenVersion["response"]>, "name">) => {
    const version = freeze({ ...proposal, operations: { ...operations(proposal), versions } }, proposal.customerLayout, true, {
      id: `${id}-version-${versions.length + 1}`, created, brandKit: travelMunkBrandKit,
    });
    versions.push(withVersionResponse(version, { ...response, name: draft.client }));
  };
  save(deleteTier(leadBilling, "premium"), "2026-11-16T09:00:00.000Z", {
    at: "2026-11-17T09:00:00.000Z", status: "Declined", note: "Could you add an option with upgraded rooms?",
  });
  save(leadBilling, "2026-11-23T09:00:00.000Z", {
    at: "2026-11-24T09:00:00.000Z", status: "Changes requested",
    note: "Please split the payments by family and move the balance to three days before travel.",
  });
  save(accepted, "2026-11-30T09:00:00.000Z", {
    at: "2026-12-01T09:00:00.000Z", status: "Accepted", tierId: "comfort", note: "",
  });
  return { ...draft, operations: { ...operations(draft), versions } };
}
