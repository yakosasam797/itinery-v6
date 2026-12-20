/**
 * V4 · E example proposals for the rooms and occupancy engine: "Edge cases" (two families, ten
 * travellers, split hotels on one night, Comfort and Premium) and a one-family trip.
 *
 * The three Comfort hotels exist only on E: `withEdgeSupply` adds their cards to the in-memory
 * supply snapshot and never writes them to storage, so D and earlier versions see the same vendors.
 * The example records are added to the V4 seed on E only and hidden on every other version.
 */
import type { ProposalOptions } from "../../supply/engine/types";
import { fixtureCard, range, vendor } from "../../supply/fixtures/shared";
import { guestRules, roomType } from "../../supply/fixtures/stays";
import type { RateCard, StayPricing, Supplier, SupplyData, Vendor } from "../../supply/types";
import * as base from "../operations-model";
import { inventoryOfferings } from "../l-inventory";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import type { Service } from "../model";
import type { TravelQuery } from "../direction-model";
import { reconcileV4Rates } from "../v4-rate-quotes";
import { defaultSchedule } from "../v4b/payment-schedule";
import { forkService } from "../v4b/tiers-model";
import { isVariantAG, isVariantE } from "../variant";
import { withStandardDemoOption } from "../route-first/demo-option";
import type { StayRoomChoice } from "./rooms-model";
import { twoFamilies, twoFamilyTravellers } from "./example-party";

export const edgeQueryPrefix = "QRY-V4E-";
export const edgeCasesQueryId = "QRY-V4E-EDGE";
export const oneFamilyQueryId = "QRY-V4E-FAMILY";

export function isEdgeExample(p: Pick<OperationalProposal, "queryId">): boolean {
  return !!p.queryId?.startsWith(edgeQueryPrefix);
}

const media = (file: string) => `${import.meta.env?.BASE_URL ?? "/"}proposal-media/${file}`;
const source = { reference: "V4 · E occupancy example hotels", confirmed: false, illustrative: true };

interface HotelRates {
  room: number; single: number; extraAdult: number; withBed: number; withoutBed: number;
}

function hotel(id: string, name: string, location: string, description: string,
  rooms: Array<[id: string, name: string, low: HotelRates, high?: HotelRates]>, high?: [string, string]) {
  const seasons = [
    { id: "low", name: "Low", ranges: [range("2026-04-01", "2027-03-31")] },
    ...(high ? [{ id: "high", name: "Festival week", ranges: [range(high[0], high[1])] }] : []),
  ];
  const matrix = (key: "room" | "single") => Object.fromEntries(rooms.map(([roomId, , low, peak]) =>
    [roomId, { CP: { low: low[key], ...(high && { high: (peak ?? low)[key] }) } }]));
  const pricing: StayPricing = {
    kind: "stay",
    roomTypes: rooms.map(([roomId, roomName]) => roomType(roomId, roomName, 2, 3, 1)),
    mealPlans: [{ id: "CP", name: "Breakfast included" }],
    seasons,
    prices: matrix("room"),
    singleOccupancyPrices: matrix("single"),
    minimumNights: [],
    // Child and extra-adult rates follow the season too, so peak nights carry their own guest rules.
    guestRules: rooms.flatMap(([roomId, , low, peak]) => [
      ...guestRules(roomId, low.extraAdult, low.withBed, low.withoutBed, 2, 0, 0, 1),
      ...(high && peak ? guestRules(roomId, peak.extraAdult, peak.withBed, peak.withoutBed, 2, 0, 0, 1)
        .map((rule) => ({ ...rule, id: rule.id + "-high", seasonId: "high" })) : []),
    ]),
    supplements: [],
  };
  const supplier: Supplier = {
    id, name, location, city: location, country: "Indonesia", description,
    inventoryItemIds: [id], kind: "stay", starRating: 4,
    roomTypes: pricing.roomTypes, mealPlans: pricing.mealPlans,
  };
  return { supplier, pricing };
}

const rates = (room: number, single: number, extraAdult: number, withBed: number, withoutBed: number): HotelRates =>
  ({ room, single, extraAdult, withBed, withoutBed });

const edgeVendor: Vendor = vendor("edge-island-stays", "Island Family Stays", ["stay"], {
  code: "V-ISLANDSTAYS", city: "Denpasar", country: "Indonesia", regionsServed: ["Bali"],
});

const hotels = [
  hotel("edge-seminyak-courtyard", "Seminyak Courtyard Hotel", "Seminyak",
    "Quiet courtyard hotel a short walk from the beach, with a family pool and breakfast.",
    [
      ["standard", "Standard", rates(4800, 4000, 1800, 1200, 600), rates(5600, 4700, 2100, 1400, 700)],
      ["deluxe", "Deluxe", rates(5900, 4900, 2200, 1400, 700), rates(6900, 5700, 2500, 1600, 800)],
    ],
    ["2027-02-09", "2027-02-09"]),
  hotel("edge-ubud-garden", "Ubud Garden Hotel", "Ubud",
    "Garden rooms near central Ubud, with breakfast and a shaded pool.",
    [
      ["standard", "Standard", rates(5200, 4300, 1900, 1250, 650)],
      ["deluxe", "Deluxe", rates(6400, 5300, 2300, 1500, 750)],
    ]),
  hotel("edge-ubud-village", "Ubud Village Inn", "Ubud",
    "A small family-run inn in a village lane outside Ubud, with breakfast.",
    [
      ["standard", "Standard", rates(3900, 3200, 1500, 1000, 500)],
      ["deluxe", "Deluxe", rates(4700, 3900, 1700, 1100, 550)],
    ]),
];

const edgeCards: RateCard[] = hotels.map(({ supplier, pricing }, index) => fixtureCard(
  "rc-" + supplier.id, "RC-2026-" + String(450 + index).padStart(4, "0"), edgeVendor.id, supplier.id,
  supplier.name + " · 2026–27", pricing, { from: "2026-04-01", to: "2027-03-31" },
  { markupPercent: 12, source, tax: { mode: "exempt" }, notes: "Illustrative example hotel for the V4 · E rooms engine." },
));

/** The supply with the E example hotels added (in memory only). */
export function withEdgeSupply(supply: SupplyData): SupplyData {
  if (supply.rateCards.some(({ id }) => id === edgeCards[0].id)) return supply;
  return {
    vendors: [...supply.vendors, edgeVendor],
    suppliers: [...supply.suppliers, ...hotels.map(({ supplier }) => supplier)],
    links: [...supply.links, ...hotels.map(({ supplier }) => ({
      id: edgeVendor.id + ":" + supplier.id, vendorId: edgeVendor.id, supplierId: supplier.id,
    }))],
    rateCards: [...supply.rateCards, ...edgeCards],
  };
}

function edgeOffering(id: string, image: string): Service {
  const { supplier } = hotels.find(({ supplier }) => supplier.id === id)!;
  return {
    id, inventoryItemId: id, vendorId: edgeVendor.id, vendorName: edgeVendor.name, type: "Stay",
    title: supplier.name, description: supplier.description, time: "14:00", price: 0, cost: 0,
    image: media(image), photo: media(image), layout: "image-left", internalNote: "", optional: false,
  };
}

function baliOffering(id: string): Service {
  const offering = inventoryOfferings().find(({ inventoryItemId }) => inventoryItemId === id);
  if (!offering) throw new Error(`Example service ${id} is unavailable.`);
  return offering;
}

/** E travellers have no names: the agency records family names only. */
const person = (id: string, category: Traveller["category"], age: number, familyId: string, needs = ""): Traveller =>
  ({ id, name: "", category, age, needs, familyId });

type Plan = Array<[id: string, travellerIds: string[], roomTypeId: string, withoutBed?: string[]]>;

function roomPlan(p: OperationalProposal, plan: Plan): StayRoomChoice[] {
  const children = new Set(p.l!.travellers.filter(({ category }) => category === "Child").map(({ id }) => id));
  return plan.map(([id, travellerIds, roomTypeId, withoutBed = []]) => ({
    id, travellerIds, roomTypeId,
    childBeds: Object.fromEntries(travellerIds.filter((traveller) => children.has(traveller))
      .map((traveller) => [traveller, withoutBed.includes(traveller) ? "Without bed" : "With bed"])),
  }));
}

function addLine(p: OperationalProposal, day: number, offering: Service, nights: number, options?: ProposalOptions,
  extra: Partial<Service> = {}): { proposal: OperationalProposal; id: string } {
  const id = "edge-" + (p.queryId === edgeCasesQueryId ? "e" : "f") + "-" + day + "-" + (offering.inventoryItemId ?? offering.id) +
    (p.days[day - 1].services.filter(({ inventoryItemId }) => inventoryItemId === offering.inventoryItemId).length || "");
  const service = { ...offering, ...extra, id, price: 0, cost: 0 };
  const l = p.l!;
  const ops = p.operations!;
  return {
    id,
    proposal: {
      ...p,
      days: p.days.map((d, index) => index === day - 1 ? { ...d, services: [...d.services, service] } : d),
      l: { ...l, selections: { ...l.selections, [id]: {
        tierId: "", startDay: day, endDay: day + nights, participantIds: l.travellers.map(({ id: traveller }) => traveller),
        vehicles: 1, bags: 0, handBags: 0,
      } } },
      operations: { ...ops, rateQuotes: { ...ops.rateQuotes, ...(options && { [id]: { options } }) } },
    },
  };
}

function setStay(p: OperationalProposal, id: string, offering: Service, plan: StayRoomChoice[], tierIds?: string[], tierGroup?: string): OperationalProposal {
  const ops = p.operations!;
  return {
    ...p,
    days: p.days.map((day) => ({ ...day, services: day.services.map((line) => line.id === id
      ? { ...line, ...offering, id, tierIds: tierIds ?? line.tierIds, tierGroup: tierGroup ?? line.tierGroup, price: 0, cost: 0 } : line) })),
    operations: { ...ops, rateQuotes: { ...ops.rateQuotes, [id]: {
      options: { kind: "stay", roomPlan: plan } as ProposalOptions,
    } } },
  };
}

function trip(query: Partial<TravelQuery> & { id: string; client: string; nights: number; travelers: number; start: string },
  title: string, locations: string[], travellers: Traveller[], rooms: AssignedRoom[],
  families: { id: string; name: string; payerTravellerId: string }[]): OperationalProposal {
  const seed = base.newOperationalProposal({
    destination: "Bali, Indonesia", kind: "Trip", budget: 0, note: "", ...query,
  } as TravelQuery);
  const days = seed.days.map((day, index) => ({ ...day, location: locations[index] ?? locations.at(-1)!, title: "", description: "" }));
  const adults = travellers.filter(({ category }) => category === "Adult").length;
  const children = travellers.filter(({ category }) => category === "Child").length;
  const infants = travellers.filter(({ category }) => category === "Infant").length;
  return {
    ...seed,
    id: query.id === edgeCasesQueryId ? "v4e-edge-cases" : "v4e-one-family",
    title,
    editMode: "Advanced",
    queryId: query.id,
    status: "Draft",
    updated: "2026-11-25T09:00:00.000Z",
    children,
    infants,
    rooms: rooms.length,
    travelers: travellers.length,
    cover: media("journey/seminyak-sunset.jpg"),
    days,
    pricing: { marginMode: "overall", marginPercent: 0, serviceMargins: {}, taxPercent: 5 },
    operations: { ...seed.operations!, owner: "Anjali Nair", rateQuotes: {}, ratesReviewed: true },
    l: {
      travellers, rooms, selections: {}, budget: 0, preferences: "",
      coverage: { flights: false, hotels: true, transfers: true },
      families,
      party: { adults, children, infants },
      // Payment is for the whole trip; families are only a price breakdown.
      billing: "lead",
    },
  };
}

const transfer = (vehicles: number): ProposalOptions => ({ kind: "transport", vehicleId: "van", vehicles, bags: 0 });

/**
 * Edge cases: Maya's family (2 adults; children 13, 9 and 4) and Arjun's family (3 adults, a child of 7, an infant).
 * Nights 1–2 in Seminyak together; night 3 in Ubud at two different hotels. Comfort and Premium book different hotels.
 */
export function edgeCasesProposal(supply: SupplyData): OperationalProposal {
  const travellers = twoFamilyTravellers();
  const rooms: AssignedRoom[] = [
    { id: "edge-room-parents", travellerIds: ["edge-maya", "edge-rohan"], childBeds: {}, familyId: "maya" },
    { id: "edge-room-kids", travellerIds: ["edge-isha", "edge-kabir", "edge-tara"],
      childBeds: { "edge-isha": "With bed" as const, "edge-kabir": "With bed" as const, "edge-tara": "Without bed" as const }, familyId: "maya" },
    { id: "edge-room-rao", travellerIds: ["edge-arjun", "edge-neha", "edge-vikram", "edge-riya", "edge-ved"],
      childBeds: { "edge-riya": "With bed" as const }, familyId: "arjun" },
  ];
  let p = trip({ id: edgeCasesQueryId, client: "Maya's and Arjun's families", nights: 3, travelers: 10, start: "2027-02-08" },
    "Edge cases — rooms, families and split hotels", ["Seminyak", "Seminyak", "Ubud", "Bali airport"], travellers, rooms,
    twoFamilies.map((family) => ({ ...family })));
  p = {
    ...p,
    intro: "Two families, one island: two nights by the sea in Seminyak together, then a night in Ubud.",
    inclusions: "Three nights with breakfast, private transfers and the Uluwatu sunset outing.",
    exclusions: "Flights, visas, meals outside the plan, travel insurance and personal expenses.",
    terms: "Confirm with Anjali to check availability and receive the deposit and cancellation terms.",
    days: p.days.map((day, index) => ({
      ...day,
      title: ["Arrive in Seminyak", "Uluwatu sunset", "On to Ubud", "Fly home"][index],
      description: [
        "Private transfer from the airport and check-in. Free evening by the pool.",
        "A slow morning, then the Uluwatu cliff temple and the Kecak dance at sunset.",
        "Private transfer to Ubud. The two families stay at different hotels tonight.",
        "Breakfast and a private transfer to the airport.",
      ][index],
      image: media(["journey/seminyak-sunset.jpg", "uluwatu-cliff.jpg", "ubud-rice-terraces.jpg", "journey/bali-pool.jpg"][index]),
    })),
    tiers: [
      { id: "comfort", name: "Comfort", note: "Relaxed hotels close to the beach and the village", schedule: structuredClone(defaultSchedule) },
      { id: "premium", name: "Premium", note: "Resort rooms with pool views and a valley retreat", schedule: structuredClone(defaultSchedule) },
    ],
    recommendedTierId: "comfort",
  };
  const plans = {
    seminyak: roomPlan(p, [
      ["edge-c-sem-parents", ["edge-maya", "edge-rohan"], "standard"],
      ["edge-c-sem-kids", ["edge-isha", "edge-kabir", "edge-tara"], "deluxe", ["edge-tara"]],
      ["edge-c-sem-rao", ["edge-arjun", "edge-neha", "edge-vikram", "edge-riya", "edge-ved"], "deluxe"],
    ]),
    garden: roomPlan(p, [
      ["edge-c-ubud-parents", ["edge-maya", "edge-rohan"], "standard"],
      ["edge-c-ubud-kids", ["edge-isha", "edge-kabir", "edge-tara"], "deluxe", ["edge-tara"]],
    ]),
    village: roomPlan(p, [
      ["edge-c-inn-vikram", ["edge-vikram"], "standard"],
      ["edge-c-inn-rao", ["edge-arjun", "edge-neha", "edge-riya", "edge-ved"], "deluxe"],
    ]),
    resort: roomPlan(p, [
      ["edge-p-sem-parents", ["edge-maya", "edge-rohan"], "deluxe"],
      ["edge-p-sem-kids", ["edge-isha", "edge-kabir", "edge-tara"], "premium", ["edge-tara"]],
      ["edge-p-sem-rao", ["edge-arjun", "edge-neha", "edge-vikram", "edge-riya", "edge-ved"], "premium"],
    ]),
    valley: roomPlan(p, [
      ["edge-p-ubud-parents", ["edge-maya", "edge-rohan"], "deluxe"],
      ["edge-p-ubud-kids", ["edge-isha", "edge-kabir", "edge-tara"], "premium", ["edge-tara"]],
    ]),
    nature: roomPlan(p, [
      ["edge-p-ubud-vikram", ["edge-vikram"], "deluxe"],
      ["edge-p-ubud-rao", ["edge-arjun", "edge-neha", "edge-riya", "edge-ved"], "premium"],
    ]),
  };
  const stay = (plan: StayRoomChoice[]): ProposalOptions => ({ kind: "stay", roomPlan: plan });
  let added = addLine(p, 1, baliOffering("bali-airport-seminyak"), 0, transfer(2));
  added = addLine(added.proposal, 1, edgeOffering("edge-seminyak-courtyard", "stay.jpg"), 2, stay(plans.seminyak));
  const seminyak = added.id;
  added = addLine(added.proposal, 2, baliOffering("culture-uluwatu"), 0);
  added = addLine(added.proposal, 3, baliOffering("bali-interhotel"), 0, transfer(2));
  added = addLine(added.proposal, 3, edgeOffering("edge-ubud-garden", "ubud-retreat.jpg"), 1, stay(plans.garden));
  const garden = added.id;
  added = addLine(added.proposal, 3, edgeOffering("edge-ubud-village", "ubud-rice-terraces.jpg"), 1, stay(plans.village));
  const village = added.id;
  added = addLine(added.proposal, 4, baliOffering("bali-departure"), 0, transfer(2));
  p = added.proposal;
  for (const [id, to, plan] of [
    [seminyak, "sem-resort", plans.resort],
    [garden, "valley-retreat", plans.valley],
    [village, "ubud-nature", plans.nature],
  ] as const) {
    const fork = forkService(p, id, "premium");
    p = setStay(fork.proposal, fork.service.id, baliOffering(to), plan, fork.service.tierIds, fork.service.tierGroup);
  }
  return reviewed(reconcileV4Rates(p, supply, p.updated));
}

/** Example rates are reviewed at seeding, so the records open ready to share. */
const reviewed = (p: OperationalProposal): OperationalProposal =>
  p.operations ? { ...p, operations: { ...p.operations, ratesReviewed: true } } : p;

/** One family: 2 adults and 2 children; the parents in a Standard room and the children in a Deluxe room. */
export function oneFamilyProposal(supply: SupplyData): OperationalProposal {
  const travellers = [
    person("fam-anita", "Adult", 40, "menon"),
    person("fam-dev", "Adult", 42, "menon"),
    person("fam-meera", "Child", 10, "menon"),
    person("fam-kiran", "Child", 6, "menon"),
  ];
  const rooms: AssignedRoom[] = [
    { id: "fam-room-parents", travellerIds: ["fam-anita", "fam-dev"], childBeds: {} },
    { id: "fam-room-kids", travellerIds: ["fam-meera", "fam-kiran"], childBeds: { "fam-meera": "With bed" as const, "fam-kiran": "With bed" as const } },
  ];
  let p = trip({ id: oneFamilyQueryId, client: "Menon family", nights: 3, travelers: 4, start: "2027-02-15" },
    "One family — parents and children in their own rooms", ["Seminyak", "Seminyak", "Seminyak", "Bali airport"], travellers, rooms, [
      { id: "menon", name: "Menon family", payerTravellerId: "fam-anita" },
    ]);
  p = {
    ...p,
    intro: "Three easy nights in Seminyak, with the children in their own room next to yours.",
    inclusions: "Three nights with breakfast and a private airport transfer.",
    exclusions: "Flights, visas, meals outside the plan and personal expenses.",
    terms: "Confirm with Anjali to check availability.",
    l: { ...p.l!, coverage: { flights: false, hotels: true, transfers: false } },
    days: p.days.map((day, index) => ({
      ...day,
      title: ["Arrive in Seminyak", "Beach day", "Free day", "Fly home"][index],
      description: ["Private airport transfer and check-in.", "Free day at the beach.", "Free day.", "Check-out."][index],
    })),
  };
  let added = addLine(p, 1, baliOffering("bali-airport-seminyak"), 0, transfer(1));
  added = addLine(added.proposal, 1, edgeOffering("edge-seminyak-courtyard", "stay.jpg"), 3, {
    kind: "stay",
    roomPlan: [
      { id: "fam-sem-parents", travellerIds: ["fam-anita", "fam-dev"], roomTypeId: "standard", childBeds: {} },
      { id: "fam-sem-kids", travellerIds: ["fam-meera", "fam-kiran"], roomTypeId: "deluxe",
        childBeds: { "fam-meera": "With bed", "fam-kiran": "With bed" } },
    ],
  });
  p = added.proposal;
  return reviewed(reconcileV4Rates(p, supply, p.updated));
}

/** The E example records, built against the E supply. */
export function edgeExampleProposals(supply: SupplyData): OperationalProposal[] {
  const edge = withEdgeSupply(supply);
  return [edgeCasesProposal(edge), oneFamilyProposal(edge)];
}

/** The supply a proposal page prices against: E adds its example hotels. */
export function proposalSupply(supply: SupplyData, e = isVariantE()): SupplyData {
  return e ? withEdgeSupply(supply) : supply;
}

/** E shows its example records next to the stored ones; every other version hides them. */
export function withEdgeExamples(records: OperationalProposal[], supply: SupplyData | undefined, e = isVariantE()): OperationalProposal[] {
  if (!e) return records.some(isEdgeExample) ? records.filter((record) => !isEdgeExample(record)) : records;
  if (!supply) return records;
  const missing = edgeExampleProposals(supply)
    .filter((example) => !records.some(({ queryId }) => queryId === example.queryId))
    .map((example) => isVariantAG() ? withStandardDemoOption(example) : example);
  return missing.length ? [...records, ...missing] : records;
}
