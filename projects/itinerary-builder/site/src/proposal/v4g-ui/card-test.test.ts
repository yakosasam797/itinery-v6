import { describe, expect, it } from "vitest";
import { gRateCards, resolveOffer, type RateCardG } from "../v4g";
import { datesReport, exampleDraft, testErrors, testRequirement } from "./card-test";
import { seasonTotals } from "./candidate-card";
import { requirementSummary } from "./requirement";

const card = (slug: string): RateCardG => gRateCards().find(({ id }) => id === `g-${slug}`)!;

describe("V4 · G Test this rate card", () => {
  it("starts from the designer's party, two nights early in the first season, CPAI where offered", () => {
    const wayanad = card("wayanad-village");
    const draft = exampleDraft(wayanad);
    expect(requirementSummary(draft)).toBe("10 travellers · 2 families · 4 rooms");
    expect([draft.checkIn, draft.checkOut, draft.mealPlan]).toEqual(["2022-04-10", "2022-04-12", "CPAI"]);
    expect(datesReport(wayanad, draft.checkIn!, draft.checkOut!).summary).toBe("2 nights · Normal tariff");
    expect(testErrors(draft)).toEqual([]);
    // Tashi Gakhil prints only MAPAI and APAI.
    expect(exampleDraft(card("tashi-gakhil-lachung")).mealPlan).toBe("MAPAI");
  });

  it("Wayanad example, CPAI on normal dates: Silver Cottage at 5,700 + 5,000 + 6,000 + 5,000 = ₹21,700 per night", () => {
    const wayanad = card("wayanad-village");
    const offer = resolveOffer(testRequirement(wayanad, exampleDraft(wayanad)), wayanad);
    expect(offer.roomAssignments.map(({ resolution }) => resolution?.roomTypeName)).toEqual(Array(4).fill("Silver Cottage"));
    expect(offer.roomAssignments.map(({ resolution }) => resolution!.total! / offer.nights)).toEqual([5700, 5000, 6000, 5000]);
    expect(offer.perNight).toBe(21700);
    expect(offer.total).toBe(43400);
    expect(offer.match).toBe("potential");
    // The season split adds up to the total, from the resolver's own lines.
    expect(seasonTotals(offer)).toEqual([{ key: "normal", label: "Normal tariff", nights: 2, amount: 43400, unpriced: 0 }]);
  });

  it("splits the total by season when the dates cross seasons", () => {
    const wayanad = card("wayanad-village");
    const draft = { ...exampleDraft(wayanad), checkIn: "2022-04-30", checkOut: "2022-05-02" };
    expect(datesReport(wayanad, draft.checkIn, draft.checkOut).summary).toBe("1 Normal tariff + 1 Peak dates");
    const offer = resolveOffer(testRequirement(wayanad, draft), wayanad);
    const rows = seasonTotals(offer);
    expect(rows.map(({ label, nights }) => [label, nights])).toEqual([["Normal tariff", 1], ["Peak dates", 1]]);
    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBe(offer.total);
  });

  it("warns on unpriced dates and dates outside the card", () => {
    const wayanad = card("wayanad-village");
    const christmas = datesReport(wayanad, "2022-12-22", "2022-12-24");
    expect(christmas.unpriced).toHaveLength(1);
    expect(datesReport(wayanad, "2023-04-01", "2023-04-03").outside).toBe(2);
    expect(testErrors({ ...exampleDraft(wayanad), checkOut: undefined })).toContain("Pick a check-out date.");
  });

  it("Woodberry: Standard is blocked for the extra-bed room, so a pin to Standard falls back with the reason", () => {
    const woodberry = card("woodberry-gangtok");
    const draft = exampleDraft(woodberry);
    const offer = resolveOffer(testRequirement(woodberry, draft), woodberry, { f2r1: "standard" });
    const room = offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === "f2r1")!;
    expect(room.roomTypeId).not.toBe("standard");
    const standard = room.ineligible.find(({ roomTypeId }) => roomTypeId === "standard")!;
    expect(standard.match).toBe("none");
    expect(standard.blockers.join(" ")).toMatch(/N\/A for Standard Room; this room needs an extra bed/);
    // The other rooms keep Standard, which fits them.
    expect(offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === "f1r1")!.roomTypeId).toBe("standard");
  });
});
