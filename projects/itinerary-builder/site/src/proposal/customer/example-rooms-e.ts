import type { PlannerProposal } from "../direction-model";
import type { Traveller } from "../l-types";
import type { Service, ServiceVehicle } from "../model";
import { calculatePaymentPlan, defaultSchedule, type CustomerFamilyView, type CustomerProposalDocument, type CustomerStay, type CustomerTierView } from "../v4b/contracts";
import { describeParty } from "../v4b/families-model";
import { twoFamilies, twoFamilyTravellers } from "../v4e/example-party";
import { travellerLabels } from "../v4e/traveller-labels";
import { roomPrice, type ChargeKind, type OccupancyRates, type RoomGuest } from "../v4e/occupancy";
import { itineraryLogistics } from "./customer-itinerary";
import { customerTermsFor } from "./customer-terms";
import { exampleDaysForTier, examplePriceLine, exampleTierIds, premiumServiceId, withExampleForks } from "./example-option-forks";
import { buildPriceBreakdown, type BreakdownTraveller, type SellingRow, type SellingService } from "./price-breakdown";
import { customerRoom, type RoomInput } from "./stay-rooms-data-e";

// V4 · E only: the four customer template examples become the designer's two-family scenario (10 travellers),
// priced by the E occupancy engine (`v4e/occupancy.ts`): every room's price comes from its guests and the hotel's
// rates, then the price breakdown splits shared costs (cars by seat, tickets by age band) and rounds so the family
// amounts add up exactly to the trip total. Comfort and Premium keep D's different hotels (`example-option-forks.ts`);
// each option's stays have their own room plans, and one night per example the families sleep at different hotels.
// Rates are example selling prices per room per night, not real quotes. Photos: public/proposal-media/credits.md.

const media = import.meta.env.BASE_URL + "proposal-media/";

type Rates = Required<Pick<OccupancyRates, "roomRate" | "singleRate" | "extraAdult" | "childWithBed" | "childWithoutBed">>;
const rates = (roomRate: number, singleRate: number, extraAdult: number, childWithBed: number, childWithoutBed: number): Rates =>
  ({ roomRate, singleRate, extraAdult, childWithBed, childWithoutBed });

type Key = "maya" | "rohan" | "isha" | "kabir" | "tara" | "arjun" | "neha" | "vikram" | "riya" | "ved";
interface PlannedRoom {
  type: string;
  guests: Key[];
  withoutBed?: Key[];
  /** Trip nights (night n starts on day n). Absent means every night of the stay. */
  nights?: number[];
}
interface StayPlan {
  /** Example selling rates per room type, per night. */
  rates: Record<string, Rates>;
  rooms: PlannedRoom[];
}
interface SplitStay {
  title: string;
  photo: string;
  description: string;
  plan: StayPlan;
  roomType?: string;
}
interface Scenario {
  /** Plans by the stay's id in each option (Premium uses `premiumServiceId`). */
  plans: Record<string, StayPlan>;
  /** The one night the families sleep at different hotels: a parallel stay on that day. */
  split: { id: string; day: string; checkIn: string; checkOut: string; comfort: SplitStay; premium: SplitStay };
  inclusions: string;
}

const parents = (type: string): PlannedRoom => ({ type, guests: ["maya", "rohan"] });
const kids = (type: string): PlannedRoom => ({ type, guests: ["isha", "kabir", "tara"], withoutBed: ["tara"] });
const raoFive = (type: string, nights?: number[]): PlannedRoom => ({ type, guests: ["arjun", "neha", "vikram", "riya", "ved"], nights });
const raoFour = (type: string, nights?: number[]): PlannedRoom => ({ type, guests: ["arjun", "neha", "riya", "ved"], nights });
const vikram = (type: string, nights?: number[]): PlannedRoom => ({ type, guests: ["vikram"], nights });

const bali: Scenario = {
  inclusions: "Five nights with daily breakfast, in rooms for both families. Private airport and inter-hotel transfers in two cars. The Tanah Lot visit and guided rice-terrace walk are included.",
  plans: {
    "coast-stay": { // Seminyak Family Resort, March
      rates: { Standard: rates(7200, 6200, 2600, 1900, 900), Deluxe: rates(8800, 7600, 3000, 2200, 1000) },
      rooms: [parents("Standard"), kids("Deluxe"), raoFour("Deluxe"), vikram("Standard")] },
    "ubud-stay": { // Ubud Nature Retreat: Arjun's family joins from night 4
      rates: { Standard: rates(7800, 6600, 2800, 2000, 950), Deluxe: rates(9400, 8000, 3200, 2400, 1100),
        "Garden pool suite": rates(14500, 12800, 4200, 3000, 1400) },
      rooms: [parents("Standard"), kids("Deluxe"), raoFive("Garden pool suite", [4, 5])] },
    [premiumServiceId("coast-stay")]: { // Seminyak Beachfront Resort
      rates: { Deluxe: rates(13500, 11800, 4200, 3200, 1500), "Ocean-view suite": rates(19800, 17500, 5600, 4000, 1900) },
      rooms: [parents("Deluxe"), kids("Ocean-view suite"), raoFive("Ocean-view suite")] },
    [premiumServiceId("ubud-stay")]: { // Ubud Valley Pool Villas: Arjun's family joins from night 4
      rates: { Deluxe: rates(15200, 13200, 4600, 3400, 1600), "One-bedroom pool villa": rates(24500, 21800, 6200, 4400, 2100) },
      rooms: [parents("Deluxe"), kids("One-bedroom pool villa"), raoFour("One-bedroom pool villa", [4, 5]), vikram("Deluxe", [4, 5])] },
  },
  split: {
    id: "ubud-split", day: "transfer", checkIn: "2027-03-16", checkOut: "2027-03-17",
    comfort: { title: "Ubud Garden Hotel", photo: media + "journey/bali-pool.jpg",
      description: "Arjun's family's first night in Ubud, in garden rooms near the centre, before joining Maya's family.",
      plan: { rates: { Standard: rates(6400, 5400, 2400, 1700, 800), Deluxe: rates(7600, 6400, 2700, 1900, 900) },
        rooms: [raoFour("Deluxe"), vikram("Standard")] } },
    premium: { title: "Ubud Garden Hotel", photo: media + "journey/bali-pool.jpg",
      description: "Arjun's family's first night in Ubud, in the hotel's family suite, before joining Maya's family.",
      plan: { rates: { "Family suite": rates(11800, 10200, 3600, 2600, 1200) }, rooms: [raoFive("Family suite")] } },
  },
};

const rajasthan: Scenario = {
  inclusions: "Eight nights with breakfast, in rooms for both families. Two private air-conditioned cars and drivers, including airport transfers. Guides and admission for the listed fort, palace and temple visits.",
  plans: {
    "jaipur-stay": { // Samode Haveli, February
      rates: { Standard: rates(9500, 8200, 3200, 2400, 1200), Deluxe: rates(12000, 10400, 3800, 2800, 1400) },
      rooms: [parents("Standard"), kids("Deluxe"), raoFive("Deluxe")] },
    "pushkar-stay": { // Clarks Safari Pushkar: Maya's family only
      rates: { Standard: rates(6800, 5800, 2400, 1800, 900), Deluxe: rates(8200, 7000, 2800, 2000, 1000) },
      rooms: [parents("Standard"), kids("Deluxe")] },
    "jodhpur-stay": { // Singhvi's Haveli
      rates: { Standard: rates(7400, 6300, 2600, 1900, 950), Deluxe: rates(9000, 7700, 3000, 2200, 1100),
        "Heritage suite": rates(13500, 11600, 3900, 2800, 1400) },
      rooms: [parents("Standard"), kids("Deluxe"), raoFour("Heritage suite"), vikram("Standard")] },
    "udaipur-stay": { // Amet Haveli
      rates: { Standard: rates(10500, 9000, 3400, 2500, 1250), Deluxe: rates(13000, 11200, 4000, 3000, 1500) },
      rooms: [parents("Standard"), kids("Deluxe"), raoFive("Deluxe")] },
    [premiumServiceId("jaipur-stay")]: { // Rambagh Palace
      rates: { Deluxe: rates(36000, 32000, 8500, 6000, 2800), "Palace room": rates(46000, 41000, 10500, 7500, 3500) },
      rooms: [parents("Deluxe"), kids("Palace room"), raoFive("Palace room")] },
    [premiumServiceId("pushkar-stay")]: { // Pushkar Palace: Maya's family only
      rates: { Deluxe: rates(11500, 9900, 3400, 2500, 1200), "Lake-view suite": rates(17500, 15200, 4600, 3300, 1600) },
      rooms: [parents("Deluxe"), kids("Lake-view suite")] },
    [premiumServiceId("jodhpur-stay")]: { // Umaid Bhawan Palace
      rates: { Deluxe: rates(34000, 30000, 8500, 6000, 2800), "Palace room": rates(44000, 39000, 10000, 7000, 3300) },
      rooms: [parents("Deluxe"), kids("Palace room"), raoFour("Palace room"), vikram("Deluxe")] },
    [premiumServiceId("udaipur-stay")]: { // Taj Lake Palace
      rates: { Deluxe: rates(40000, 35500, 9500, 6800, 3200), "Luxury lake-view room": rates(52000, 46000, 11500, 8200, 3800) },
      rooms: [parents("Deluxe"), kids("Luxury lake-view room"), raoFive("Luxury lake-view room")] },
  },
  split: {
    id: "pushkar-split", day: "pushkar", checkIn: "2027-02-09", checkOut: "2027-02-10",
    comfort: { title: "Pushkar Ghat Haveli", photo: media + "rajasthan/pushkar.jpg",
      description: "A small haveli on the ghats for Arjun's family's night in Pushkar, a short walk from Maya's family.",
      plan: { rates: { Standard: rates(5600, 4800, 2000, 1500, 750), Deluxe: rates(6900, 5900, 2400, 1700, 850) },
        rooms: [raoFour("Deluxe"), vikram("Standard")] } },
    premium: { title: "Pushkar Ghat Haveli", photo: media + "rajasthan/pushkar.jpg",
      description: "A small haveli on the ghats for Arjun's family's night in Pushkar, in its lake-view rooms.",
      plan: { rates: { Deluxe: rates(6900, 5900, 2400, 1700, 850), "Lake-view room": rates(9800, 8400, 3000, 2200, 1100) },
        rooms: [raoFour("Lake-view room"), vikram("Deluxe")] } },
  },
};

const people = twoFamilyTravellers();
const idOf = (key: Key) => "edge-" + key;
const byId = new Map(people.map((person) => [person.id, person]));
const families: CustomerFamilyView[] = twoFamilies.map(({ id, name }) =>
  ({ id, name, people: describeParty(people.filter(({ familyId }) => familyId === id)) }));
const byTraveller = new Map(people.map(({ id, familyId }) => [id, familyId ?? twoFamilies[0].id]));
const adultBand = people.filter(({ category, age }) => category === "Adult" || (category === "Child" && age >= 12)).map(({ id }) => id);
const childBand = people.filter(({ category, age }) => category === "Child" && age < 12).map(({ id }) => id);
const seated = people.filter(({ category }) => category !== "Infant").map(({ id }) => id);
/** Travellers have no names (the agency records family names only): "Adult 1", "Child · 9", "Infant · 1". */
const labels = travellerLabels(people);
/** "a child, age 9" for a charge line. */
const guestPhrase = (id: string) => {
  const person = byId.get(id);
  return person?.category === "Infant" ? "the infant" : person?.category === "Child" ? `a child, age ${person.age}` : labels.get(id) ?? "a guest";
};
/** Cars per transfer for nine seated travellers (and a baby seat). */
const cars = 2;

const scenarioOf = (proposal: PlannerProposal) => proposal.destination.startsWith("Bali") ? bali : rajasthan;

const travellers: BreakdownTraveller[] = people.map((person) => ({
  id: person.id, name: labels.get(person.id) ?? "", kind: person.category === "Adult" ? "adult" : person.category === "Child" ? "child" : "infant",
  ...(person.category !== "Adult" && { age: person.age }),
  ...(person.category === "Child" && { bed: person.id === idOf("tara") ? "no-bed" as const : "extra-bed" as const }),
}));

function roomInput(room: PlannedRoom): RoomInput & { familyId: string } {
  const ids = room.guests.map(idOf);
  return {
    travellerIds: ids, type: room.type, familyId: byTraveller.get(ids[0])!,
    childBeds: Object.fromEntries(ids.filter((id) => byId.get(id)?.category === "Child")
      .map((id) => [id, room.withoutBed?.map(idOf).includes(id) ? "Without bed" as const : "With bed" as const])),
  };
}

/** Room requests from the Travel Munk example, keyed by the service in each option. */
export function exampleRajasthanRoomPlans() {
  return Object.fromEntries(Object.entries({
    ...rajasthan.plans,
    [rajasthan.split.id]: rajasthan.split.comfort.plan,
    [premiumServiceId(rajasthan.split.id)]: rajasthan.split.premium.plan,
  }).map(([id, plan]) => [id, plan.rooms.map(roomInput)]));
}

const guestOf = (id: string, room: RoomInput): RoomGuest => {
  const person = byId.get(id)!;
  return { id, category: person.category, age: person.age, ...(person.category === "Child" && { bed: room.childBeds?.[id] }) };
};

const nightWord = (count: number) => count + (count === 1 ? " night" : " nights");
function chargeText(kind: ChargeKind, label: string, nights: number, ids: string[], roomGuests: number) {
  const who = guestPhrase(ids[0]);
  if (kind === "room") return `${label} · ${nightWord(nights)}, shared by ${ids.length}${ids.every((id) => byId.get(id)?.category === "Adult") ? " adults" : " guests"}`;
  if (kind === "single") return `${label} · ${nightWord(nights)}${roomGuests === 1 ? ", one guest" : ""}`;
  if (kind === "infant") return "The infant shares the bed, no charge";
  if (kind === "child-without-bed") return `Stay for ${who}, without bed`;
  return `Extra bed for ${who}`;
}

/** Room prices for one stay from the occupancy engine, as price rows that name who each charge belongs to. */
export function stayRows(plan: StayPlan, startDay: number, nights: number, firstRoom = 1): SellingRow[] {
  const stayNights = Array.from({ length: nights }, (_, i) => startDay + i);
  return plan.rooms.flatMap((room, index) => {
    const input = roomInput(room);
    const sheet = plan.rates[room.type];
    if (!sheet) throw new Error(`Example rate missing for ${room.type}.`);
    const booked = stayNights.filter((night) => !room.nights || room.nights.includes(night));
    const price = roomPrice(booked.map(() => sheet), input.travellerIds.map((id) => guestOf(id, input)));
    const totals = new Map<string, { kind: ChargeKind; ids: string[]; value: number }>();
    for (const night of price.charges) for (const charge of night) {
      const key = charge.kind + ":" + charge.travellerIds.join(",");
      const seen = totals.get(key) ?? { kind: charge.kind, ids: charge.travellerIds, value: 0 };
      seen.value += charge.amount ?? 0;
      totals.set(key, seen);
    }
    const label = `Room ${firstRoom + index} · ${room.type}`;
    return [...totals.values()].map(({ kind, ids, value }) => ({ text: chargeText(kind, label, booked.length, ids, input.travellerIds.length), value, travellerIds: ids }));
  });
}

const fleet = (vehicle: ServiceVehicle): ServiceVehicle => {
  const type = vehicle.type === "Premium SUV" ? "Premium SUVs" : "MPVs";
  return { type: `${cars} ${type}`, seats: 6 * cars, bags: 4 * cars, ac: true };
};

/** The stay's room types, simplest first: "Standard + Deluxe". */
const roomTypes = (plan: StayPlan) => [...new Set(plan.rooms.map(({ type }) => type))]
  .sort((a, b) => (plan.rates[a].roomRate ?? 0) - (plan.rates[b].roomRate ?? 0));

function splitService(scenario: Scenario, premium: boolean): Service {
  const split = premium ? scenario.split.premium : scenario.split.comfort;
  const types = roomTypes(split.plan);
  return {
    id: premium ? premiumServiceId(scenario.split.id) : scenario.split.id, type: "Stay", title: split.title, description: split.description,
    time: "14:00", cost: 0, price: 0, image: split.photo, photo: split.photo, layout: "text", optional: false, internalNote: "",
    tierIds: [premium ? exampleTierIds.premium : exampleTierIds.comfort], tierGroup: scenario.split.id,
    customerStay: { checkIn: scenario.split.checkIn, checkOut: scenario.split.checkOut, rooms: split.plan.rooms.length,
      roomType: types.join(" + "), mealPlan: "Breakfast included" },
  };
}

/** The example's days with the split-night stay added on its day, in both options. */
function withSplitStay(proposal: PlannerProposal, scenario: Scenario): PlannerProposal {
  return { ...proposal, days: proposal.days.map((day) => day.id !== scenario.split.day ? day
    : { ...day, services: [...day.services, splitService(scenario, false), splitService(scenario, true)] }) };
}

/** V4 · E: the example proposal as two families, priced room by room. */
export function withExampleRoomsE(proposal: PlannerProposal): CustomerProposalDocument {
  const base = proposal.priceBreakdown;
  if (!base) return proposal;
  const scenario = scenarioOf(proposal);
  const forked = withSplitStay(withExampleForks(proposal), scenario);
  // Payment is for the whole trip; each family's share is only a price breakdown.
  const billing = "lead";
  const tiers = [false, true].flatMap((premium): CustomerTierView[] => {
    const tierId = premium ? exampleTierIds.premium : exampleTierIds.comfort;
    const planOf = (id: string) => scenario.plans[id] ?? (id === scenario.split.id ? scenario.split.comfort.plan
      : id === premiumServiceId(scenario.split.id) ? scenario.split.premium.plan : undefined);
    const days = exampleDaysForTier(forked, tierId).map((day) => ({ ...day, services: day.services.map((service) => {
      const plan = planOf(service.id);
      if (service.customerStay && plan) {
        const types = roomTypes(plan);
        return { ...service, customerStay: { ...service.customerStay, rooms: plan.rooms.length, roomType: types.join(" + ") } };
      }
      return service.vehicle ? { ...service, vehicle: fleet(service.vehicle) } : service;
    }) }));
    const logistics = itineraryLogistics({ ...proposal, days });
    // Rooms are numbered across the hotels that share the same nights.
    const firstRooms = new Map<string, number>();
    for (const stay of logistics.stays) {
      const before = logistics.stays.filter((other) => other !== stay && other.startDay === stay.startDay
        && logistics.stays.indexOf(other) < logistics.stays.indexOf(stay));
      firstRooms.set(stay.id, 1 + before.reduce((sum, other) => sum + (planOf(other.id)?.rooms.length ?? 0), 0));
    }
    const stays: CustomerStay[] = logistics.stays.map((stay) => {
      const plan = planOf(stay.id);
      if (!plan) return stay;
      const rooms = plan.rooms.map(roomInput);
      const all = Array.from({ length: stay.nights }, (_, i) => stay.startDay + i);
      const nightsOf = (familyId: string) => {
        const own = plan.rooms.filter((room) => byTraveller.get(idOf(room.guests[0])) === familyId);
        const nights = all.filter((night) => own.some((room) => !room.nights || room.nights.includes(night)));
        return nights.length < all.length ? nights : undefined;
      };
      const roomsByFamily = families.flatMap(({ id, name }) => {
        const own = rooms.filter((room) => room.familyId === id)
          .flatMap((room) => customerRoom(room, people as Traveller[], stay.roomType, (text) => text) ?? []);
        const nights = nightsOf(id);
        return own.length ? [{ familyId: id, name, rooms: own, ...(nights && { nights }) }] : [];
      });
      const familyRooms = families.flatMap(({ id, name }) => {
        const own = rooms.filter((room) => room.familyId === id);
        if (!own.length) return [];
        // E shows rooms by count (`roomsByFamily`), so no traveller is named for an extra bed.
        return [{ familyId: id, name, rooms: own.length, extraBeds: [], roomTypes: own.map(({ type }) => type ?? "") }];
      });
      return { ...stay, rooms: rooms.length, familyRooms, roomsByFamily };
    });
    const staysById = new Map(stays.map((stay) => [stay.id, stay]));
    const lines: SellingService[] = base.parts.flatMap(({ items }) => items.map((source): SellingService => {
      const line = examplePriceLine(source.serviceId, tierId);
      const stay = staysById.get(line.serviceId);
      const plan = planOf(line.serviceId);
      const title = line.title ?? source.title;
      if (stay && plan) {
        const rows = stayRows(plan, stay.startDay, stay.nights, firstRooms.get(stay.id));
        return { ...source, serviceId: stay.id, title, rows, total: rows.reduce((sum, { value }) => sum + value, 0),
          detail: [stay.roomType, stay.mealPlan, nightWord(stay.nights), `${plan.rooms.length} rooms`].filter(Boolean).join(" · ") };
      }
      if (source.part === "transfers") {
        // Two cars for the group: the price splits by seat, and the infant rides free.
        const total = (source.total + line.upgrade) * cars;
        return { ...source, serviceId: line.serviceId, title, total, rows: [{ text: `${cars} private cars, shared by seat`, value: total, travellerIds: seated }] };
      }
      if (source.part === "activities") {
        // The example's two-adult price is two full-price tickets; children pay half, infants go free.
        const full = Math.round((source.total + line.upgrade) / 2);
        const child = Math.round(full / 2);
        const rows = [{ text: "Full-price tickets", value: full * adultBand.length, travellerIds: adultBand },
          { text: "Child tickets", value: child * childBand.length, travellerIds: childBand }];
        return { ...source, serviceId: line.serviceId, title, rows, total: rows.reduce((sum, { value }) => sum + value, 0) };
      }
      const total = source.total + line.upgrade;
      return { ...source, serviceId: line.serviceId, title, total, rows: [{ text: source.rows[0]?.text ?? "", value: total, travellerIds: seated }] };
    }));
    // The split stay is not on the example's price list: add its rooms as its own stay line.
    const split = stays.find(({ id }) => id === scenario.split.id || id === premiumServiceId(scenario.split.id));
    const splitPlan = split && planOf(split.id);
    if (split && splitPlan) {
      const rows = stayRows(splitPlan, split.startDay, split.nights, firstRooms.get(split.id));
      const later = lines.findIndex(({ part, serviceId }) => part === "stays" && (staysById.get(serviceId)?.startDay ?? 0) > split.startDay);
      const lastStay = lines.map(({ part }) => part).lastIndexOf("stays");
      lines.splice(later >= 0 ? later : lastStay + 1, 0, { serviceId: split.id, part: "stays", title: split.title,
        when: `Days ${split.startDay}–${split.endDay}`, total: rows.reduce((sum, { value }) => sum + value, 0), rows,
        detail: [split.roomType, split.mealPlan, nightWord(split.nights), `${splitPlan.rooms.length} rooms`].join(" · ") });
    }
    const itinerary = lines.reduce((sum, { total }) => sum + total, 0);
    const taxPercent = base.taxes[0]?.ratePercent ?? 0;
    const tax = Math.round(itinerary * taxPercent / 100);
    const quote = { itinerary, tax, total: itinerary + tax };
    const priceBreakdown = buildPriceBreakdown({ travellers, services: lines, optional: base.optional, tripBeforeTax: itinerary,
      taxTotal: tax, total: quote.total, taxPercent, tcsPercent: base.tcs?.ratePercent, includedTaxNote: base.includedTaxNote,
      familyAllocation: { families, byTraveller, billing } });
    if (!priceBreakdown?.familyShares) return [];
    // One payer for the whole trip; the family shares above are only a price breakdown.
    const payers = [{ familyId: "all", name: "Your trip", total: priceBreakdown.total, tcs: priceBreakdown.tcs?.amount ?? 0 }];
    const { billing: mode, payers: planned } = calculatePaymentPlan(defaultSchedule, payers, billing, proposal.start);
    const transport = logistics.transport.map((move) => move.type !== "Transfer" ? move
      : { ...move, detail: move.vehicle?.type.includes("SUV") ? `${cars} private premium cars` : `${cars} private cars` });
    const differsFrom = !premium ? [] : [
      ...stays.filter(({ tierGroup }) => tierGroup).map(({ location, title }) => `${location}: ${title}`),
      ...transport.some(({ tierGroup }) => tierGroup) ? ["Transfers: private premium SUVs"] : []];
    const payments = { billing: mode, payers: planned };
    return [{ ...logistics, days, stays, transport, id: tierId, recommended: !premium,
      name: premium ? "Premium" : "Comfort",
      note: premium ? "Palace and resort stays with premium SUVs" : "A relaxed trip",
      priceBreakdown, quote, payments, customerTerms: customerTermsFor(
        { inclusions: scenario.inclusions, exclusions: proposal.exclusions, terms: proposal.terms }, stays, payments),
      differsFrom: [...new Set(differsFrom)] }];
  });
  const recommended = tiers.find(({ recommended }) => recommended) ?? tiers[0];
  const children = people.filter(({ category }) => category === "Child");
  return {
    ...proposal, tiers, families, billing, leadName: families[0].name,
    client: "Maya's and Arjun's families",
    travelers: people.length, children: children.length, childAges: children.map(({ age }) => age),
    infants: people.filter(({ category }) => category === "Infant").length,
    rooms: recommended?.stays[0]?.rooms ?? proposal.rooms,
    inclusions: scenario.inclusions,
    ...(recommended && { customerQuote: recommended.quote, quotedPrice: recommended.quote.total, priceBreakdown: recommended.priceBreakdown }),
  };
}
