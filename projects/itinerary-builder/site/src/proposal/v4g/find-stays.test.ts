import { describe, expect, it } from "vitest";
import {
  findStays, freezeStay, gRateCards, resolveOffer, withAlternative,
  type RateCardG, type RequestedRoom, type StayRequirement,
} from ".";

const cards = gRateCards();
const card = (slug: string): RateCardG => cards.find(({ id }) => id === `g-${slug}`)!;
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The designer's test: two families, four rooms, same hotel, rooms nearby. */
const designerRooms: RequestedRoom[] = [
  { id: "f1r1", familyId: "f1", label: "Family 1 · Room 1", occupants: [
    { category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 6, bed: "cnb" }] },
  { id: "f1r2", familyId: "f1", label: "Family 1 · Room 2", occupants: [
    { category: "child", age: 13, bed: "own" }, { category: "child", age: 14, bed: "own" }] },
  { id: "f2r1", familyId: "f2", label: "Family 2 · Room 1", occupants: [
    { category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 13, bed: "extra-bed" }] },
  { id: "f2r2", familyId: "f2", label: "Family 2 · Room 2", occupants: [
    { category: "adult", bed: "own" }, { category: "child", age: 13, bed: "own" }] },
];

function requirement(checkIn: string, mealPlan: string, overrides: Partial<StayRequirement> = {}): StayRequirement {
  return {
    destination: "", checkIn, checkOut: nextDay(checkIn), mealPlan, sameHotel: true,
    rooms: designerRooms,
    specialRequests: [{ kind: "nearby", roomIds: designerRooms.map(({ id }) => id), note: "Rooms near each other", status: "requested" }],
    ...overrides,
  };
}

type Expect = [match: "full" | "potential" | "none", total?: number, estimate?: boolean];
/** card slug -> sample night per season -> meal plan -> expected class and one-night total. */
const designerTable: Record<string, Record<string, Record<"CPAI" | "MAPAI", Expect>>> = {
  "woodberry-gangtok": { "2025-05-10": { CPAI: ["potential", 21000], MAPAI: ["potential", 28000] }, "2025-08-10": { CPAI: ["potential", 13000], MAPAI: ["potential", 20000] } },
  "alpine-gangtok": { "2025-05-10": { CPAI: ["potential", 16500], MAPAI: ["potential", 23500] }, "2025-08-10": { CPAI: ["potential", 12500], MAPAI: ["potential", 19500] } },
  "keepsa-gangtok": { "2025-05-10": { CPAI: ["potential", 22500], MAPAI: ["potential", 29500] }, "2025-08-10": { CPAI: ["potential", 14500], MAPAI: ["potential", 21500] } },
  "pride-sikkim-gangtok": { "2025-05-10": { CPAI: ["potential", 17500], MAPAI: ["potential", 24500] }, "2025-08-10": { CPAI: ["potential", 11500], MAPAI: ["potential", 18500] } },
  "himalayan-suites-darjeeling": { "2025-05-10": { CPAI: ["potential", 31500], MAPAI: ["potential", 38500] }, "2025-08-10": { CPAI: ["potential", 17000], MAPAI: ["potential", 24000] } },
  "nirvana-darjeeling": { "2025-05-10": { CPAI: ["potential", 26500], MAPAI: ["potential", 33500] }, "2025-08-10": { CPAI: ["potential", 16500], MAPAI: ["potential", 23500] } },
  "maitree-darjeeling": { "2025-05-10": { CPAI: ["potential", 26500], MAPAI: ["potential", 33500] }, "2025-08-10": { CPAI: ["potential", 14500], MAPAI: ["potential", 21500] } },
  "dekeling-darjeeling": { "2025-05-10": { CPAI: ["potential", 22500], MAPAI: ["potential", 29500] }, "2025-08-10": { CPAI: ["potential", 13500], MAPAI: ["potential", 20500] } },
  "khang-chen-pelling": { "2025-05-10": { CPAI: ["potential", 22500], MAPAI: ["potential", 29500] }, "2025-08-10": { CPAI: ["potential", 12500], MAPAI: ["potential", 19500] } },
  "olive-pelling": { "2025-05-10": { CPAI: ["potential", 20500], MAPAI: ["potential", 27500] }, "2025-08-10": { CPAI: ["potential", 12500], MAPAI: ["potential", 19500] } },
  "tashi-gakhil-lachung": { "2025-05-10": { CPAI: ["none"], MAPAI: ["potential", 30000] }, "2025-08-10": { CPAI: ["none"], MAPAI: ["potential", 20000] } },
  "wayanad-village": { "2022-07-10": { CPAI: ["potential", 21700], MAPAI: ["potential", 26500] }, "2022-05-10": { CPAI: ["potential", 23700], MAPAI: ["potential", 28500] } },
  "blossom": { "2022-07-10": { CPAI: ["potential", 21800], MAPAI: ["potential", 24700] }, "2022-05-10": { CPAI: ["none"], MAPAI: ["potential", 29700] } },
  "emerald-inn-munnar": { "2022-07-10": { CPAI: ["potential", 5600, true], MAPAI: ["potential", 8350, true] }, "2022-11-10": { CPAI: ["potential", 7200, true], MAPAI: ["potential", 10050, true] } },
  "lumino-dwellings-munnar": { "2022-07-10": { CPAI: ["potential", 5200, true], MAPAI: ["potential", 7900, true] }, "2022-11-10": { CPAI: ["potential", 6000, true], MAPAI: ["potential", 10000, true] } },
};

describe("designer test requirement against every hotel", () => {
  for (const [slug, dates] of Object.entries(designerTable)) {
    for (const [date, meals] of Object.entries(dates)) {
      for (const [meal, [match, total, estimate = false]] of Object.entries(meals)) {
        it(`${slug} ${date} ${meal} → ${match}${total ? ` ₹${total}` : ""}`, () => {
          const offer = resolveOffer(requirement(date, meal), card(slug));
          expect(offer.match).toBe(match);
          expect(offer.total).toBe(total);
          if (match !== "none") expect(offer.totalIsEstimate).toBe(estimate);
          // Special requests are reported for confirmation and never priced.
          expect(offer.specialRequestStatus).toEqual([expect.objectContaining({ status: "requested", note: "Needs hotel confirmation. Not priced." })]);
          if (match !== "none") {
            // Family 1 Room 2 has two minors and no adult: every sheet is silent, so it is never "full".
            expect(offer.roomAssignments[1].resolution?.match).toBe("potential");
          }
        });
      }
    }
  }
  it("covers all 15 hotels", () => expect(Object.keys(designerTable)).toHaveLength(15));
});

describe("Wayanad worked example (CPAI, normal dates)", () => {
  const offer = resolveOffer(requirement("2022-07-10", "CPAI"), card("wayanad-village"));

  it("reproduces 5,700 + 5,000 + 6,000 + 5,000 = ₹21,700 per night in Silver Cottages", () => {
    expect(offer.roomAssignments.map(({ roomTypeId }) => roomTypeId)).toEqual(["silver", "silver", "silver", "silver"]);
    expect(offer.roomAssignments.map(({ resolution }) => resolution?.total)).toEqual([5700, 5000, 6000, 5000]);
    expect(offer.total).toBe(21700);
    expect(offer.perNight).toBe(21700);
    const [room1, , room3] = offer.roomAssignments.map(({ resolution }) => resolution!.lines.map(({ label, amount }) => [label, amount]));
    expect(room1).toEqual([["Silver Cottage · Single / Double · CPAI", 5000], ["Extra Child (6 - 11 years)", 700]]);
    expect(room3).toEqual([["Silver Cottage · Single / Double · CPAI", 5000], ["Extra Adult (12 year plus)", 1000]]);
  });

  it("marks Family 1 Room 2 potential for minors-alone confirmation", () => {
    const room2 = offer.roomAssignments[1].resolution!;
    expect(room2.match).toBe("potential");
    expect(room2.needsConfirmation.join(" ")).toMatch(/no adult in the room/);
    expect(offer.match).toBe("potential");
  });

  it("prices the 12+ travellers as adults without changing their traveller type", () => {
    expect(designerRooms[1].occupants.every(({ category }) => category === "child")).toBe(true);
    expect(offer.roomAssignments[1].resolution!.lines).toHaveLength(1);
  });

  it("asks the hotel to confirm the extra bed that comes with Extra Adult", () => {
    expect(offer.roomAssignments[2].resolution!.needsConfirmation.join(" ")).toMatch(/does not say an extra bed is provided/);
  });
});

describe("rules from the sheets", () => {
  it("Emerald: age 6 falls between 'below 6' and 'above 6', so it warns instead of guessing", () => {
    const offer = resolveOffer(requirement("2022-07-10", "CPAI", { rooms: [designerRooms[0]] }), card("emerald-inn-munnar"));
    expect(offer.warnings).toContain("Pricing rule does not clearly cover age 6 — confirm with hotel");
    expect(offer.match).toBe("potential");
    expect(offer.totalIsEstimate).toBe(true);
    expect(offer.total).toBe(1400);
    const childLine = offer.roomAssignments[0].resolution!.lines.find(({ occupantIndex }) => occupantIndex === 2);
    expect(childLine?.amount).toBeNull();
  });

  it("Emerald: a 7-year-old without bed prices at Rs. 200 on CPAI, and has no printed MAP rate", () => {
    const room: RequestedRoom = { ...designerRooms[0], occupants: [designerRooms[0].occupants[0], designerRooms[0].occupants[1], { category: "child", age: 7, bed: "cnb" }] };
    const cp = resolveOffer(requirement("2022-07-10", "CPAI", { rooms: [room] }), card("emerald-inn-munnar"));
    expect([cp.match, cp.total]).toEqual(["full", 1600]);
    const map = resolveOffer(requirement("2022-07-10", "MAPAI", { rooms: [room] }), card("emerald-inn-munnar"));
    expect([map.match, map.total, map.totalIsEstimate]).toEqual(["potential", 1900, true]);
  });

  it("Woodberry: Standard is blocked when a room needs an extra bed; Premium, Family and Luxury stay eligible", () => {
    const offer = resolveOffer(requirement("2025-05-10", "CPAI", { rooms: [designerRooms[2]] }), card("woodberry-gangtok"));
    const [assignment] = offer.roomAssignments;
    expect(assignment.ineligible.map(({ roomTypeId }) => roomTypeId)).toEqual(["standard"]);
    expect(assignment.ineligible[0].blockers[0]).toMatch(/EXTRA MATTRESS 12 YRS\+: N\/A for Standard Room/);
    expect([assignment.roomTypeId, ...assignment.alternatives.map(({ roomTypeId }) => roomTypeId)])
      .toEqual(["premium", "family", "luxury-view-balcony"]);
    expect([assignment.resolution!.total, ...assignment.alternatives.map(({ total }) => total)]).toEqual([6500, 7000, 8500]);
    expect(offer.match).toBe("full");
  });

  it("Woodberry: staff can switch a room to another eligible type", () => {
    const offer = resolveOffer(requirement("2025-05-10", "CPAI", { rooms: [designerRooms[2]] }), card("woodberry-gangtok"), { f2r1: "family" });
    expect([offer.roomAssignments[0].roomTypeId, offer.total]).toEqual(["family", 7000]);
  });

  it("Pride Sikkim: a family of four in one room fits only the 4-PAX Family Suite", () => {
    const family: RequestedRoom = { id: "fam", label: "Family", occupants: [
      { category: "adult", bed: "own" }, { category: "adult", bed: "own" },
      { category: "child", age: 13, bed: "own" }, { category: "child", age: 15, bed: "own" }] };
    const offer = resolveOffer(requirement("2025-05-10", "CPAI", { rooms: [family] }), card("pride-sikkim-gangtok"));
    expect(offer.match).toBe("full");
    expect(offer.roomAssignments[0].roomTypeId).toBe("family-suite");
    expect(offer.total).toBe(14000);
    expect(offer.roomAssignments[0].alternatives).toEqual([]);
    expect(offer.roomAssignments[0].ineligible[0].blockers[0]).toMatch(/4 guests need a regular bed; .* is priced Double \(2 included\)/);
    const low = resolveOffer(requirement("2025-08-10", "MAPAI", { rooms: [family] }), card("pride-sikkim-gangtok"));
    expect(low.total).toBe(12000);
  });

  it("splits a stay that crosses two seasons night by night", () => {
    const couple: RequestedRoom = { id: "c", label: "Couple", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }] };
    const offer = resolveOffer({ ...requirement("2025-06-29", "CPAI", { rooms: [couple] }), checkOut: "2025-07-02" }, card("woodberry-gangtok"));
    expect(offer.nights).toBe(3);
    expect(offer.seasonNights).toEqual([
      { seasonId: "season", seasonName: "Season", nights: ["2025-06-29", "2025-06-30"] },
      { seasonId: "low", seasonName: "Low season", nights: ["2025-07-01"] },
    ]);
    expect(offer.roomAssignments[0].resolution!.lines.map(({ amount }) => amount)).toEqual([4500, 4500, 2500]);
    expect(offer.total).toBe(11500);
    expect(offer.match).toBe("full");
  });

  it("an unknown meal plan matches no hotel", () => {
    const offers = findStays(requirement("2025-05-10", "BB"), cards);
    expect(offers).toHaveLength(15);
    expect(offers.every(({ match }) => match === "none")).toBe(true);
    expect(offers[0].blockers[0]).toMatch(/Meal plan BB is not offered/);
    expect(findStays(requirement("2025-05-10", "BB"), cards, { includeNone: false })).toEqual([]);
  });

  it("filters by destination and sorts best first", () => {
    const gangtok = findStays(requirement("2025-05-10", "CPAI", { destination: "gangtok" }), cards);
    expect(gangtok.map(({ hotel }) => hotel.name)).toEqual([
      "Alpine Resort", "Pride Sikkim Hotel & Spa", "Woodberry Hotel & Spa", "Keepsa Hotel & Spa",
    ]);
    expect(findStays(requirement("2025-05-10", "CPAI", { destination: "Sikkim" }), cards)).toHaveLength(7);
  });

  it("rejects stay dates outside the card's validity", () => {
    const offer = resolveOffer(requirement("2026-12-10", "CPAI"), card("woodberry-gangtok"));
    expect(offer.match).toBe("none");
    expect(offer.blockers[0]).toMatch(/outside the card's validity/);
  });

  it("Wayanad: 21–31 December has no printed rate, so the total is an estimate", () => {
    const couple: RequestedRoom = { id: "c", label: "Couple", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }] };
    const offer = resolveOffer({ ...requirement("2022-12-20", "CPAI", { rooms: [couple] }), checkOut: "2022-12-22" }, card("wayanad-village"));
    expect(offer.match).toBe("potential");
    expect(offer.total).toBe(5000);
    expect(offer.totalIsEstimate).toBe(true);
    expect(offer.needsConfirmation.join(" ")).toMatch(/No rate printed for 2022-12-21 to 2022-12-31/);
  });

  it("Khang-Chen: the printed 55000 is used as written and raised for confirmation", () => {
    const couple: RequestedRoom = { id: "c", label: "Couple", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }] };
    const offer = resolveOffer(requirement("2025-08-10", "APAI", { rooms: [couple] }), card("khang-chen-pelling"), { c: "premium" });
    expect(offer.total).toBe(55000);
    expect(offer.match).toBe("potential");
    expect(offer.needsConfirmation.join(" ")).toMatch(/probably a typo for 5500/);
  });

  it("sameHotel: one room that fits nowhere blocks the hotel; without it the hotel offers what it can", () => {
    const five: RequestedRoom = { id: "five", label: "Five adults", occupants: Array.from({ length: 5 }, () => ({ category: "adult" as const, bed: "own" as const })) };
    const rooms = [designerRooms[0], five];
    const together = resolveOffer(requirement("2025-05-10", "CPAI", { rooms }), card("pride-sikkim-gangtok"));
    expect(together.match).toBe("none");
    expect(together.blockers[0]).toMatch(/^Five adults: no room type fits/);
    const apart = resolveOffer(requirement("2025-05-10", "CPAI", { rooms, sameHotel: false }), card("pride-sikkim-gangtok"));
    expect(apart.match).toBe("full");
    expect(apart.uncoveredRoomIds).toEqual(["five"]);
    expect(apart.total).toBe(4500);
  });

  it("keeps a hotel's proposed alternative beside the requirement, never merged into it", () => {
    const req = requirement("2025-05-10", "CPAI");
    const before = structuredClone(req);
    const offer = withAlternative(resolveOffer(req, card("woodberry-gangtok")), {
      note: "Adjoining rooms unavailable; offers rooms on the same floor",
      roomChanges: [{ requestedRoomId: "f1r2", roomTypeId: "premium", note: "Upgrade at no cost" }],
    });
    expect(offer.alternative?.roomChanges[0].roomTypeId).toBe("premium");
    expect(offer.roomAssignments[1].roomTypeId).toBe("standard");
    expect(req).toEqual(before);
  });
});

describe("freeze on acceptance", () => {
  it("keeps the accepted stay snapshot when the rate card is edited later", () => {
    const editable = structuredClone(card("wayanad-village"));
    const req = requirement("2022-07-10", "CPAI");
    const accepted = resolveOffer(req, editable);
    const frozen = freezeStay(accepted, req, editable, "2026-11-26T10:00:00Z");

    // The supplier sends a new rate; staff edit the card.
    editable.roomTypes[0].rates.CPAI!.normal.amount = 6000;
    editable.revision += 1;
    // Re-pricing now picks the cheaper Gold Cottage (5,800): 6,500 + 5,800 + 6,800 + 5,800.
    expect(resolveOffer(req, editable).total).toBe(24900);

    expect(frozen.total).toBe(21700);
    expect(frozen.cardRevision).toBe(1);
    expect(frozen.rooms.map(({ roomTypeId, total }) => [roomTypeId, total])).toEqual([
      ["silver", 5700], ["silver", 5000], ["silver", 6000], ["silver", 5000],
    ]);
    expect(frozen.rooms[0].lines[0].amount).toBe(5000);
    expect(Object.isFrozen(frozen.rooms[0].lines[0])).toBe(true);
    expect(() => { (frozen.rooms[0].lines[0] as { amount: number | null }).amount = 1; }).toThrow();
  });

  it("refuses to freeze an offer that does not fit", () => {
    const req = requirement("2025-05-10", "CPAI");
    expect(() => freezeStay(resolveOffer(req, card("tashi-gakhil-lachung")), req, card("tashi-gakhil-lachung"), "2026-11-26")).toThrow();
  });
});
