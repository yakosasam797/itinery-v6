import { beforeEach, describe, expect, it, vi } from "vitest";
import { gRateCards } from "../v4g";
import type { OperationalProposal } from "../l-types";
import { sikkimProposal } from "../v4g-ui/demo-proposals";
import { customerTierDocument, lineAmount, rateState } from "../l-model";
import { tiersOf } from "../v4b/tiers-model";
import { addJHotel, quoteHotel } from "./add-hotel";
import { priceGap } from "./j-model";
import { calculatePaymentPlan, defaultSchedule } from "../v4b/payment-schedule";
import { hotelDirectory, searchHotels, type JHotel } from "./hotel-directory";
import { contactLinks, enquiryText, phoneDigits } from "./enquiry";
import { setJHotelStatus, setJQuotedTotal } from "./hotel-status";
import { addOption, makeDifferentIn, optionMarker, optionVersions, sameInAllOptions } from "./options";
import { stayEnquiry } from "./stay-hotel-controls";

const supply = {
  vendors: [{ id: "v-hills", name: "Hill Stays DMC", code: "V-HILLS", city: "Gangtok", country: "India", regionsServed: ["Sikkim"],
    contactName: "Karma", phone: "+91 98320 11111", email: "karma@hillstays.in", categories: ["Hotel"], roles: ["stay" as const] }],
  suppliers: [{ id: "s-mayfair", kind: "stay" as const, name: "Mayfair Spa Resort", location: "Gangtok", city: "Gangtok", country: "India",
    description: "", inventoryItemIds: [], starRating: 5, roomTypes: [{ id: "deluxe", name: "Deluxe", baseOccupancy: 2, maxOccupancy: 3 }],
    mealPlans: [{ id: "cp", name: "CP" }, { id: "map", name: "MAP" }] }],
  links: [{ id: "l1", vendorId: "v-hills", supplierId: "s-mayfair" }],
};

const hotels = hotelDirectory(gRateCards(), supply as never);
const find = (name: string) => hotels.find((hotel) => hotel.name === name)!;

let p: OperationalProposal;
beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=u", href: "http://localhost/proposal.html?version=u" });
  p = sikkimProposal();
});

const pickAlpine = (overrides: Partial<Parameters<typeof addJHotel>[1]> = {}) => ({
  hotel: find("Alpine Resort"), dayId: p.days[0].id, nights: 2, roomTypeId: "deluxe", roomTypeName: "Deluxe Room",
  mealPlan: "CPAI" as const, optionIds: [], ...overrides,
});

describe("V4 · J hotel search", () => {
  it("finds rate-card hotels and Vendors stays by name, the day's city first", () => {
    expect(hotels).toHaveLength(16);
    expect(searchHotels(hotels, "alpine").map(({ name }) => name)).toEqual(["Alpine Resort"]);
    const gangtokFirst = searchHotels(hotels, "", "Gangtok");
    expect(gangtokFirst.slice(0, 5).every(({ city }) => city === "Gangtok")).toBe(true);
    const mayfair = searchHotels(hotels, "mayfair")[0];
    expect(mayfair.card).toBeUndefined();
    expect(mayfair).toMatchObject({ category: "5★", mealPlans: ["CPAI", "MAPAI"] });
    expect(mayfair.contact).toEqual({ name: "Karma", phones: ["+91 98320 11111"], email: "karma@hillstays.in" });
  });
  it("carries the Udaan reservations contact from the rate card", () => {
    expect(find("Alpine Resort").contact).toMatchObject({ phones: ["(91) 9555 033 033"], email: "reservation@udaanhotels.com" });
    expect(find("Lumino Dwellings").contact.phones).toEqual(["09526528444", "09526528333"]);
  });
});

describe("V4 · J add a rate-card hotel", () => {
  it("prices Alpine Deluxe CPAI for the Sikkim party", () => {
    const offer = quoteHotel(p, pickAlpine())!;
    expect(offer.nights).toBe(2);
    expect(offer.perNight).toBe(16_500);
    expect(offer.total).toBe(33_000);
  });
  it("saves the stay for those nights with the resolved price, Not asked", () => {
    const { proposal, serviceId } = addJHotel(p, pickAlpine(), "2026-11-26T10:00:00.000Z");
    const service = proposal.days[0].services.find(({ id }) => id === serviceId)!;
    expect(service).toMatchObject({ type: "Stay", title: "Alpine Resort" });
    expect(service.customerStay).toEqual({ checkIn: "2025-05-12", checkOut: "2025-05-14", rooms: 4, roomType: "Deluxe Room", mealPlan: "Breakfast" });
    expect(proposal.l!.selections[serviceId]).toMatchObject({ startDay: 1, endDay: 3 });
    expect(proposal.gStays![serviceId].offer.total).toBe(33_000);
    expect(proposal.jHotels![serviceId]).toMatchObject({ status: "not-asked", source: "rate-card", hotelName: "Alpine Resort" });
    expect(lineAmount(proposal, service)).toBe(33_000);
    expect(service).toMatchObject({ price: 33_000, cost: 33_000 });
    // Customers read the room type and meal plan staff picked, never "As quoted".
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key) });
    const customerStay = customerTierDocument(proposal).days.flatMap(({ services }) => services).find(({ id }) => id === serviceId)?.customerStay;
    expect(customerStay).toMatchObject({ roomType: "Deluxe Room", mealPlan: "Breakfast" });
    expect(service.tierIds).toBeUndefined();
    // Two of five nights covered: the option is not priced yet, and the Price tab says why.
    expect(priceGap(proposal, proposal, false)).toMatchObject({ short: "not priced", hint: expect.stringContaining("3 nights open") });
  });
});

describe("V4 · J price on request", () => {
  const mayfair = () => find("Mayfair Spa Resort");
  it("adds a hotel with no rate card unpriced, then prices it from the hotel's quote", () => {
    const { proposal, serviceId } = addJHotel(p, { hotel: mayfair(), dayId: p.days[0].id, nights: 2, roomTypeName: "Deluxe",
      mealPlan: "CPAI", optionIds: [], note: "Ask for valley view" });
    const service = proposal.days[0].services.find(({ id }) => id === serviceId)!;
    expect(proposal.gStays?.[serviceId]).toBeUndefined();
    expect(proposal.jHotels![serviceId]).toMatchObject({ source: "on-request", note: "Ask for valley view", status: "not-asked" });
    expect(service.customerStay).toMatchObject({ roomType: "Deluxe", rooms: 4, mealPlan: "Breakfast" });
    expect(rateState(proposal, service)).toBe("Unpriced");
    const quoted = setJQuotedTotal(proposal, serviceId, 41_000);
    expect(lineAmount(quoted, service)).toBe(41_000);
    expect(rateState(quoted, service)).toBe("Priced");
  });
  it("keeps the quote the staff typed while adding", () => {
    const { proposal, serviceId } = addJHotel(p, { hotel: mayfair(), dayId: p.days[0].id, nights: 1, roomTypeName: "",
      mealPlan: "MAPAI", optionIds: [], quotedTotal: 20_000 });
    expect(proposal.jHotels![serviceId].quotedTotal).toBe(20_000);
    expect(proposal.days[0].services.at(-1)!.customerStay!.roomType).toBe("");
  });
  it("adds a rate-card hotel on request when staff choose it (e.g. the card can't price the rooms)", () => {
    const pick = pickAlpine({ onRequest: true, quotedTotal: 52_000 });
    expect(quoteHotel(p, pick)).toBeUndefined();
    const { proposal, serviceId } = addJHotel(p, pick);
    expect(proposal.gStays?.[serviceId]).toBeUndefined();
    expect(proposal.jHotels![serviceId]).toMatchObject({ source: "on-request", quotedTotal: 52_000, status: "not-asked" });
    const service = proposal.days[0].services.find(({ id }) => id === serviceId)!;
    expect(service.customerStay!.roomType).toBe("Deluxe Room");
    expect(lineAmount(proposal, service)).toBe(52_000);
  });
});

describe("V4 · J hotel status", () => {
  it("goes Not asked → Asked hotel → Alternative offered → Confirmed with dates, notes and history", () => {
    let { proposal, serviceId } = addJHotel(p, pickAlpine(), "2026-11-26T10:00:00.000Z");
    proposal = setJHotelStatus(proposal, serviceId, "asked", { note: "WhatsApp sent", now: "2026-11-26T11:00:00.000Z" });
    proposal = setJHotelStatus(proposal, serviceId, "alternative", { note: "Only 3 Deluxe free", on: "2026-11-27", now: "2026-11-27T09:00:00.000Z" });
    proposal = setJHotelStatus(proposal, serviceId, "confirmed", { now: "2026-11-28T09:00:00.000Z" });
    const record = proposal.jHotels![serviceId];
    expect(record.status).toBe("confirmed");
    expect(record.history.map(({ status, on }) => [status, on])).toEqual([
      ["not-asked", "2026-11-26"], ["asked", "2026-11-26"], ["alternative", "2026-11-27"], ["confirmed", "2026-11-28"]]);
    expect(record.history[1].note).toBe("WhatsApp sent");
    // G's stay page agrees.
    expect(proposal.gStays![serviceId].status).toBe("confirmed");
  });
});

describe("V4 · J enquiry", () => {
  it("prefills WhatsApp and email with hotel, dates, rooms and meal plan, and no customer details", () => {
    const { proposal, serviceId } = addJHotel(p, pickAlpine());
    const service = proposal.days[0].services.find(({ id }) => id === serviceId)!;
    const enquiry = stayEnquiry(proposal, service)!;
    const text = enquiryText(enquiry);
    expect(text).toContain("Hello Alpine Resort reservations");
    expect(text).toContain("Check-in: Mon, 12 May 2025");
    expect(text).toContain("(2 nights)");
    expect(text).toContain("Rooms: 4 rooms, Deluxe Room");
    expect(text).toContain("Room 1: 2 adults + 1 child (6, CNB)");
    expect(text).toContain("Meal plan: Breakfast (CPAI)");
    expect(text).not.toMatch(/Bose|Pillai|₹/);
    const links = contactLinks(find("Alpine Resort").contact, text, "Availability");
    expect(links.whatsapp).toBe(`https://wa.me/919555033033?text=${encodeURIComponent(text)}`);
    expect(links.call).toBe("tel:+919555033033");
    expect(links.email).toMatch(/^mailto:reservation@udaanhotels\.com\?subject=Availability&body=/);
  });
  it("normalises Indian numbers", () => {
    expect(phoneDigits("09526528444")).toBe("919526528444");
    expect(phoneDigits("+91 98320 11111")).toBe("919832011111");
    expect(phoneDigits("9555033033")).toBe("919555033033");
  });
});

describe("V4 · J options", () => {
  const withAlpine = () => addJHotel(p, pickAlpine());
  it("adds an option as a copy of another: every service is in both", () => {
    const { proposal, serviceId } = withAlpine();
    const next = addOption(proposal, { name: "Premium", from: tiersOf(proposal)[0].id, note: "Upgraded hotels" });
    const [comfort, premium] = tiersOf(next);
    expect(premium).toMatchObject({ name: "Premium", note: "Upgraded hotels" });
    const stay = next.days[0].services.find(({ id }) => id === serviceId)!;
    expect(!stay.tierIds || (stay.tierIds.includes(comfort.id) && stay.tierIds.includes(premium.id))).toBe(true);
  });
  it("adds a blank option with nothing in it", () => {
    const { proposal, serviceId } = withAlpine();
    const next = addOption(proposal, { name: "Budget", from: "blank" });
    const [first, budget] = tiersOf(next);
    expect(next.days[0].services.find(({ id }) => id === serviceId)!.tierIds).toEqual([first.id]);
    expect(next.days.flatMap(({ services }) => services).some(({ tierIds }) => !tierIds || tierIds.includes(budget.id))).toBe(false);
  });
  it("makes the Day 1 hotel different in Premium, then merges it back", () => {
    const { proposal, serviceId } = withAlpine();
    const options = addOption(proposal, { name: "Premium", from: tiersOf(proposal)[0].id });
    const premium = tiersOf(options)[1];
    const forked = makeDifferentIn(options, serviceId, premium.id);
    expect(forked.service.tierIds).toEqual([premium.id]);
    // The copy keeps its hotel records until a new hotel replaces it.
    expect(forked.proposal.gStays![forked.service.id].offer.total).toBe(33_000);
    const woodberry = addJHotel(forked.proposal, { hotel: find("Woodberry Hotel & Spa"), dayId: p.days[0].id, nights: 2,
      roomTypeName: "", mealPlan: "CPAI", optionIds: [], replaceId: forked.service.id });
    const copy = woodberry.proposal.days[0].services.find(({ id }) => id === forked.service.id)!;
    expect(copy).toMatchObject({ title: "Woodberry Hotel & Spa", tierIds: [premium.id], tierGroup: serviceId });
    const original = woodberry.proposal.days[0].services.find(({ id }) => id === serviceId)!;
    expect(optionVersions(woodberry.proposal, original).map(({ tier, service }) => [tier.name, service.title]))
      .toEqual([["Standard", "Alpine Resort"], ["Premium", "Woodberry Hotel & Spa"]]);
    expect(optionMarker(woodberry.proposal, original)).toBe("Standard · Alpine Resort  ·  Premium · Woodberry Hotel & Spa");
    const merged = sameInAllOptions(woodberry.proposal, serviceId);
    const stays = merged.days[0].services.filter(({ type }) => type === "Stay");
    expect(stays.map(({ title, tierIds }) => [title, tierIds])).toEqual([["Alpine Resort", undefined]]);
    expect(merged.gStays![forked.service.id]).toBeUndefined();
    expect(merged.jHotels![forked.service.id]).toBeUndefined();
  });
  it("adds a hotel to one option only", () => {
    const options = addOption(p, { name: "Premium", from: tiersOf(p)[0].id });
    const premium = tiersOf(options)[1];
    const { proposal, serviceId } = addJHotel(options, { ...pickAlpine(), optionIds: [premium.id] });
    expect(proposal.days[0].services.find(({ id }) => id === serviceId)!.tierIds).toEqual([premium.id]);
  });
});

export type { JHotel };

describe("V4 · J payment schedule on a trip whose dates have passed", () => {
  it("warns once for the schedule instead of marking every Due field", () => {
    const plan = calculatePaymentPlan(defaultSchedule, [], "lead", "2025-05-12", { today: "2026-11-27T10:00:00.000Z" });
    expect(plan.issues.filter(({ severity }) => severity === "error")).toEqual([]);
    expect(plan.issues).toEqual([expect.objectContaining({ severity: "warning", code: "trip-started" })]);
    const future = calculatePaymentPlan(defaultSchedule, [], "lead", "2027-05-12", { today: "2026-11-27T10:00:00.000Z" });
    expect(future.issues.some(({ code }) => code === "trip-started")).toBe(false);
  });
});
