import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { quoteStay, seedSupply, type RateCard } from "../site/src/supply";
import { customerDocument, quoteFor, readiness } from "../site/src/proposal/l-model";
import type { OperationalProposal } from "../site/src/proposal/l-types";
import { activateV4Rates, v4RateFor } from "../site/src/proposal/v4-rate-quotes";
import { servicesForTier } from "../site/src/proposal/v4b/tiers-model";
import {
  edgeCasesProposal, edgeExampleProposals, oneFamilyProposal, withEdgeExamples, withEdgeSupply,
} from "../site/src/proposal/v4e/edge-cases";
import {
  familyPrices, familyRoomsForStay, guestShares, parallelStays, priceBandOf, roomCostsForStay, roomNightCharges,
  roomNightPrice, roomPrice, type OccupancyRates, type RoomGuest,
} from "../site/src/proposal/v4e";

const now = "2026-11-25T09:00:00.000Z";
const rates: OccupancyRates = { roomRate: 5000, singleRate: 4000, extraAdult: 2000, childWithBed: 1200, childWithoutBed: 600 };
const adult = (id: string): RoomGuest => ({ id, category: "Adult", age: 40 });
const child = (id: string, age: number, bed: RoomGuest["bed"] = "With bed"): RoomGuest => ({ id, category: "Child", age, bed });
const infant = (id: string): RoomGuest => ({ id, category: "Infant", age: 1 });
const kinds = (guests: RoomGuest[], card = rates) => roomNightCharges(card, guests).map(({ kind, amount }) => [kind, amount]);

function supply() {
  return withEdgeSupply(seedSupply());
}

function stayIn(p: OperationalProposal, tierId: string, title: string) {
  return servicesForTier(p, tierId).find((service) => service.title === title)!;
}

beforeEach(() => {
  localStorage.clear();
  vi.setSystemTime(new Date(now));
  window.history.replaceState(null, "", "?version=q");
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("V4 · E room price by occupancy", () => {
  it("covers the base adults with the room rate", () => {
    expect(kinds([adult("a"), adult("b")])).toEqual([["room", 5000]]);
    expect(roomNightPrice(rates, [adult("a"), adult("b")])).toBe(5000);
  });

  it("adds the extra-adult rate for each adult beyond the base", () => {
    expect(kinds([adult("a"), adult("b"), adult("c"), adult("d")])).toEqual([["room", 5000], ["extra-adult", 2000], ["extra-adult", 2000]]);
    expect(roomNightPrice({ ...rates, baseAdults: 3 }, [adult("a"), adult("b"), adult("c")])).toBe(5000);
  });

  it("charges the single rate for one adult, or the room rate when the card has none", () => {
    expect(kinds([adult("a")])).toEqual([["single", 4000]]);
    expect(roomNightPrice({ ...rates, singleRate: undefined }, [adult("a")])).toBe(5000);
  });

  it("charges children with and without a bed", () => {
    expect(kinds([adult("a"), adult("b"), child("c", 8), child("d", 4, "Without bed")]))
      .toEqual([["room", 5000], ["child-with-bed", 1200], ["child-without-bed", 600]]);
    // A child with no saved bed choice prices without a bed.
    expect(kinds([adult("a"), adult("b"), { id: "c", category: "Child", age: 6 }])).toEqual([["room", 5000], ["child-without-bed", 600]]);
  });

  it("keeps infants free and out of occupancy unless the card charges an infant or cot rate", () => {
    expect(kinds([adult("a"), adult("b"), infant("i")])).toEqual([["room", 5000], ["infant", 0]]);
    // An infant never makes a third adult or turns a single into a double.
    expect(kinds([adult("a"), infant("i")])).toEqual([["single", 4000], ["infant", 0]]);
    expect(roomNightPrice({ ...rates, cot: 300 }, [adult("a"), adult("b"), infant("i")])).toBe(5300);
    expect(roomNightPrice({ ...rates, infant: 450, cot: 300 }, [adult("a"), adult("b"), infant("i")])).toBe(5450);
  });

  it.each([
    [1, "infant"], [2, "child"], [11, "child"], [12, "adult"], [13, "adult"],
  ] as const)("prices a traveller aged %i as %s", (age, band) => {
    expect(priceBandOf({ category: "Child", age })).toBe(band);
  });

  it("lets a rate card move the age bands", () => {
    const card = { ...rates, childFromAge: 3, adultFromAge: 10 };
    expect(priceBandOf({ category: "Child", age: 2 }, card)).toBe("infant");
    expect(priceBandOf({ category: "Child", age: 10 }, card)).toBe("adult");
    expect(kinds([adult("a"), adult("b"), child("c", 10)], card)).toEqual([["room", 5000], ["extra-adult", 2000]]);
    expect(priceBandOf({ category: "Adult", age: 0 })).toBe("adult");
  });

  it("prices a 13-year-old as an adult: alone with younger siblings the room is single occupancy", () => {
    expect(kinds([child("isha", 13), child("kabir", 9), child("tara", 4, "Without bed")]))
      .toEqual([["single", 4000], ["child-with-bed", 1200], ["child-without-bed", 600]]);
  });

  it("covers a children's room with the room rate for its first base guests", () => {
    expect(kinds([child("a", 10), child("b", 6)])).toEqual([["room", 5000]]);
    expect(kinds([child("a", 10, "Without bed"), child("b", 6), child("c", 3)]))
      .toEqual([["room", 5000], ["child-without-bed", 600]]);
  });

  it("uses each night's rates and splits shares by charge", () => {
    const price = roomPrice([rates, { ...rates, roomRate: 6000 }], [adult("a"), adult("b"), child("c", 8)]);
    expect(price.nights).toEqual([6200, 7200]);
    expect(price.total).toBe(13400);
    expect(Object.fromEntries(guestShares(price.charges.flat()))).toEqual({ a: 5500, b: 5500, c: 2400 });
    expect(roomPrice([{ ...rates, childWithBed: null }], [adult("a"), child("c", 8)]).total).toBeNull();
  });
});

describe("V4 · E stay engine", () => {
  const card = () => supply().rateCards.find(({ id }) => id === "rc-edge-seminyak-courtyard") as Extract<RateCard, { kind: "stay" }>;

  it("prices each room by its own type and each night by its season, with no occupancy limits", () => {
    const result = quoteStay(card(), {
      kind: "stay", date: "2027-02-08", currency: "INR", nights: 2, rooms: 1, roomTypeId: "standard", mealPlanId: "CP",
      occupancy: "bands", party: { adults: 6, children: [], infants: 0 },
      roomAllocations: [{ adults: 6, children: [], infants: 0, roomTypeId: "deluxe" }],
    });
    expect(result.status).toBe("priced");
    expect(result.blockers).toEqual([]);
    // Deluxe: low 5,900 + 4 × 2,200 extra adults, then Festival week 6,900 + 4 × 2,500.
    expect(result.subtotal).toBe(5900 + 4 * 2200 + 6900 + 4 * 2500);
  });

  it("leaves records without a room plan on the original engine", () => {
    const blocked = quoteStay(card(), {
      kind: "stay", date: "2027-02-08", currency: "INR", nights: 1, rooms: 1, roomTypeId: "standard", mealPlanId: "CP",
      party: { adults: 6, children: [], infants: 0 },
      roomAllocations: [{ adults: 6, children: [], infants: 0 }],
    });
    expect(blocked.status).not.toBe("priced");
    expect(blocked.roomingIssues?.length).toBeGreaterThan(0);
  });
});

describe("V4 · E Edge cases example", () => {
  const edge = () => activateV4Rates(edgeCasesProposal(supply()), supply());

  it("prices every room in Comfort, with the 13-year-old as the children's room adult and the infant free", () => {
    const p = edge();
    const seminyak = stayIn(p, "comfort", "Seminyak Courtyard Hotel");
    const costs = roomCostsForStay(p, seminyak).map(({ roomId, total, charges }) =>
      [roomId, total, charges.map(({ kind, amount }) => `${kind} ${amount}`)]);
    expect(costs).toEqual([
      // Standard: low 4,800 + Festival week 5,600.
      ["edge-c-sem-parents", 10400, ["room 10400"]],
      // Deluxe: Isha (13) single 4,900 + 5,700; Kabir (9) with bed 1,400 + 1,600; Tara (4) without bed 700 + 800.
      ["edge-c-sem-kids", 15100, ["single 10600", "child-with-bed 3000", "child-without-bed 1500"]],
      // Deluxe: 5,900 + 6,900; Vikram extra adult 2,200 + 2,500; Riya with bed 1,400 + 1,600; Ved free.
      ["edge-c-sem-rao", 20500, ["room 12800", "extra-adult 4700", "child-with-bed 3000", "infant 0"]],
    ]);
  });

  it("splits the families between two hotels on night 3, with Vikram in a single room", () => {
    const p = edge();
    const garden = stayIn(p, "comfort", "Ubud Garden Hotel");
    const village = stayIn(p, "comfort", "Ubud Village Inn");
    expect(parallelStays(p, garden).map(({ id }) => id)).toEqual([garden.id, village.id]);
    expect(familyRoomsForStay(p, village).map(({ name, summary, rooms }) => [name, summary, rooms.map(({ hotel }) => hotel)])).toEqual([
      ["Maya's family", "2 rooms · Standard + Deluxe", ["Ubud Garden Hotel", "Ubud Garden Hotel"]],
      ["Arjun's family", "2 rooms · Standard + Deluxe", ["Ubud Village Inn", "Ubud Village Inn"]],
    ]);
    expect(roomCostsForStay(p, village).map(({ roomId, total }) => [roomId, total])).toEqual([
      ["edge-c-inn-vikram", 3200], ["edge-c-inn-rao", 5800],
    ]);
    expect(readiness(p, { tierId: "comfort" })).toEqual([]);
    expect(quoteFor(p, "comfort").complete).toBe(true);
  });

  it("flags a night where a traveller has no room", () => {
    const p = edge();
    const village = stayIn(p, "comfort", "Ubud Village Inn");
    const rate = p.operations!.rateQuotes![village.id];
    const options = rate.options!.kind === "stay" ? rate.options : undefined;
    const pin = rate.pin!;
    const request = pin.request.kind === "stay" ? pin.request : undefined;
    const roomPlan = options!.roomPlan!.slice(1);
    const missing = { ...p, operations: { ...p.operations!, rateQuotes: { ...p.operations!.rateQuotes,
      [village.id]: { ...rate, options: { ...options!, roomPlan }, pin: { ...pin, request: { ...request!, roomPlan } } } } } };
    expect(quoteFor(missing, "comfort").complete).toBe(false);
  });

  it.each([
    ["comfort", 132006, [["maya", 73597], ["arjun", 58409]]],
    ["premium", 166286, [["maya", 94354], ["arjun", 71932]]],
  ] as const)("adds the %s family prices up to the trip total", (tierId, total, families) => {
    const prices = familyPrices(edge(), tierId)!;
    expect(prices.total).toBe(total);
    expect(prices.families.map(({ familyId, total: amount }) => [familyId, amount])).toEqual(families);
    expect(prices.families.reduce((sum, family) => sum + family.total, 0)).toBe(total);
    // Payment is for the whole trip: TCS is on the trip, never on a family's share.
    expect(prices.families.every(({ tcs }) => tcs === 0)).toBe(true);
    expect(prices.tcs).toBe(Math.round(total * 0.02));
  });

  it("splits a transfer by seats used, with the infant riding free", () => {
    const p = edge();
    const breakdown = customerDocument(p, undefined, { variantB: true }).tiers![0].priceBreakdown;
    const transfer = breakdown.parts.find(({ part }) => part === "transfers")!.items[0];
    const seats = p.l!.travellers.filter(({ category }) => category !== "Infant").map(({ id }) => id);
    expect(transfer.rows).toHaveLength(1);
    expect([...transfer.rows[0].travellerIds].sort()).toEqual([...seats].sort());
    expect(transfer.rows[0].amount).toBe(transfer.total);
    const shares = new Map(breakdown.shares.map(({ travellerId, parts }) => [travellerId, parts.transfers ?? 0]));
    expect(shares.get("edge-ved")).toBe(0);
    const part = breakdown.parts.find(({ part: name }) => name === "transfers")!;
    const amounts = seats.map((id) => shares.get(id)!);
    expect(amounts.reduce((sum, amount) => sum + amount, 0)).toBe(part.total);
    // Each transfer is split equally per seat; rounding moves at most a rupee per transfer.
    expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(part.items.length);
  });

  it("charges an activity per person at the card's adult, child and infant rates", () => {
    const p = edge();
    const activity = servicesForTier(p, "comfort").find(({ type }) => type === "Experience")!;
    const lines = v4RateFor(p, activity)!.pin!.result.lines;
    const byCategory = Object.fromEntries(lines.map(({ category, quantity, unitAmount }) => [category, [quantity, unitAmount]]));
    expect(byCategory.adult[0]).toBe(5);
    expect(byCategory.child[0]).toBe(4);
    expect(byCategory.adult[1]).toBeGreaterThan(byCategory.child[1]);
    const breakdown = customerDocument(p, undefined, { variantB: true }).tiers![0].priceBreakdown;
    const shares = new Map(breakdown.shares.map(({ travellerId, parts }) => [travellerId, parts.activities ?? 0]));
    expect(shares.get("edge-maya")).toBe(shares.get("edge-vikram"));
    expect(shares.get("edge-kabir")).toBeLessThan(shares.get("edge-maya")!);
  });

  it("never shows room costs or supplier names to the customer", () => {
    const doc = JSON.stringify(customerDocument(edge(), undefined, { variantB: true }));
    expect(doc).not.toMatch(/Island Family Stays|supplierTotal|roomCost|internalNote/);
  });
});

describe("V4 · E one-family example and seeding", () => {
  it("prices parents in a Standard room and the children in a Deluxe room", () => {
    const p = activateV4Rates(oneFamilyProposal(supply()), supply());
    const stay = servicesForTier(p).find(({ type }) => type === "Stay")!;
    expect(roomCostsForStay(p, stay).map(({ roomId, total }) => [roomId, total])).toEqual([
      // 15–18 Feb is low season all three nights; the kids' room price covers both children.
      ["fam-sem-parents", 3 * 4800], ["fam-sem-kids", 3 * 5900],
    ]);
    expect(familyRoomsForStay(p, stay).map(({ summary }) => summary)).toEqual(["2 rooms · Standard + Deluxe"]);
    const prices = familyPrices(p)!;
    expect(prices.families).toHaveLength(1);
    expect(prices.families[0].total).toBe(prices.total);
    expect(readiness(p)).toEqual([]);
  });

  it("shows the examples on E only", () => {
    const examples = edgeExampleProposals(seedSupply());
    expect(withEdgeExamples([], seedSupply(), true).map(({ title }) => title)).toEqual(examples.map(({ title }) => title));
    expect(withEdgeExamples(examples, seedSupply(), false)).toEqual([]);
  });
});
