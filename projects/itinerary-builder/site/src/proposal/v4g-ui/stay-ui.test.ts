import { describe, expect, it } from "vitest";
import { findStays, gRateCards } from "../v4g";
import type { OperationalProposal } from "../l-types";
import { requirementErrors, requirementSummary, roomSummary, toStayRequirement, type StayRequirementDraft } from "./requirement";
import { addGStay, setGStayAlternative, setGStayStatus } from "./stay-actions";
import { priceRows } from "./candidate-card";

const proposal = {
  id: "p", start: "2025-05-12",
  days: ["Gangtok", "Gangtok", "Pelling", "Bagdogra"].map((location, i) => ({ id: "d" + i, location, title: "", description: "", services: [] })),
  l: { travellers: [], rooms: [], selections: {}, budget: 0, preferences: "", coverage: { flights: false, hotels: true, transfers: false } },
} as unknown as OperationalProposal;

const draft: StayRequirementDraft = {
  destination: "Gangtok", dayId: "d0", nights: 2, mealPlan: "CPAI", sameHotel: true,
  families: [{ id: "f1", name: "Bose family", requests: [{ kind: "nearby", roomIds: [], note: "", status: "requested" }] },
    { id: "f2", name: "Pillai family", requests: [] }],
  rooms: [
    { id: "r1", familyId: "f1", label: "Room 1", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 6, bed: "cnb" }] },
    { id: "r2", familyId: "f1", label: "Room 2", occupants: [{ category: "child", age: 14, bed: "own" }, { category: "child", age: 13, bed: "own" }] },
    { id: "r3", familyId: "f2", label: "Room 1", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 16, bed: "extra-bed" }] },
    { id: "r4", familyId: "f2", label: "Room 2", occupants: [{ category: "adult", bed: "own" }, { category: "child", age: 15, bed: "own" }] },
  ],
};

describe("V4 · G stay requirement", () => {
  it("summarises the designer's party", () => {
    expect(requirementSummary(draft)).toBe("10 travellers · 2 families · 4 rooms");
    expect(roomSummary(draft.rooms[0])).toBe("2 adults + 1 child (6, CNB)");
    expect(roomSummary(draft.rooms[2])).toBe("2 adults + 1 traveller 12+ (16, extra bed)");
  });
  it("derives dates from the itinerary and applies family requests to that family's rooms", () => {
    const requirement = toStayRequirement(proposal, draft);
    expect([requirement.checkIn, requirement.checkOut]).toEqual(["2025-05-12", "2025-05-14"]);
    expect(requirement.specialRequests).toEqual([expect.objectContaining({ kind: "nearby", roomIds: ["r1", "r2"] })]);
    expect(requirement.rooms[1].label).toBe("Bose family room 2");
  });
  it("asks for missing ages", () => {
    const missing = { ...draft, rooms: [{ ...draft.rooms[0], occupants: [{ category: "child" as const, bed: "own" as const }] }] };
    expect(requirementErrors(missing)).toContain("Enter every child's age in room 1.");
  });
});

describe("V4 · G selected stay", () => {
  const offer = findStays(toStayRequirement(proposal, draft), gRateCards()).find(({ match }) => match !== "none")!;
  it("finds Gangtok hotels and keeps every breakdown row equal to the resolver's lines", () => {
    expect(offer.hotel.city).toBe("Gangtok");
    for (const assignment of offer.roomAssignments) {
      const lines = assignment.resolution?.lines ?? [];
      const rows = priceRows(lines);
      expect(rows.reduce((sum, row) => sum + (row.amount ?? 0), 0)).toBe(lines.reduce((sum, line) => sum + (line.amount ?? 0), 0));
    }
  });
  it("adds the stay with its allocation and keeps the requirement when the hotel proposes an alternative", () => {
    const { proposal: next, serviceId } = addGStay(proposal, draft, offer, 1, { now: "2026-11-26T10:00:00.000Z" });
    const service = next.days[0].services.find(({ id }) => id === serviceId)!;
    expect(service.customerStay).toMatchObject({ checkIn: "2025-05-12", checkOut: "2025-05-14", rooms: 4 });
    expect(JSON.stringify(service.customerStay)).not.toContain(String(offer.total));
    expect(next.l?.selections[serviceId]).toMatchObject({ startDay: 1, endDay: 3 });
    expect(next.gStays?.[serviceId].status).toBe("awaiting");
    const awaiting = setGStayStatus(next, serviceId, "awaiting", "Emailed the hotel");
    const alt = setGStayAlternative(awaiting, serviceId, { note: "Move one adult into Room 2", roomChanges: [{ requestedRoomId: "r3", note: "2 adults" }] });
    expect(alt.gStays?.[serviceId].status).toBe("alternative");
    expect(alt.gStays?.[serviceId].requirement).toEqual(draft);
    expect(alt.gStays?.[serviceId].history.map(({ status }) => status)).toEqual(["awaiting", "awaiting", "alternative"]);
  });
});
