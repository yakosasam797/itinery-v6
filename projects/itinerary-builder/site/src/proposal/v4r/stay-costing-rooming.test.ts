import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { servicesForTier } from "../v4b/tiers-model";
import { roomPlanOf } from "../v4e/rooms-model";
import { enquiryText } from "../v4j/enquiry";
import { addOption } from "../v4j/options";
import { stayRequirement } from "../v4m/m-requirement";
import { commercialSummary, reconcileCommercialOptions, setCommercialManual } from "../v4o/commercial";
import { detailedSellingContext } from "../v4p/detailed";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { rRajasthanProposal } from "./demo";
import { describeRoomOccupants, minorsOnlyRoom, requestedTripRooms, stayRoomLabels } from "./rooming";
import { costingStayCoverageIssues, costingStayRooming, updateCostingStayRooms } from "./stay-costing-rooming-model";

beforeEach(() => vi.stubGlobal("location", { search: "?version=ac" }));
afterEach(() => vi.unstubAllGlobals());

describe("R Costing room assignments", () => {
  it("keeps a copied tier usable and invalidates only the changed stay in that tier", () => {
    const demo = rRajasthanProposal();
    const original = { ...demo, ...setCommercialManual(demo, "comfort", "jaipur-stay", { supplier: "Samode Haveli", amount: 92_232, currency: "INR" }) };
    const copy = addOption(original, { name: "Comfort family rooms", from: "comfort" });
    const option = copy.tiers!.at(-1)!.id;
    const stay = servicesForTier(copy, option).find(({ id }) => id === "jaipur-stay")!;
    const initial = roomPlanOf(copy, stay)!;
    const before = commercialSummary(copy, option);
    expect(before.services.find(({ service }) => service.id === stay.id)?.supplierCost).toBe(92_232);
    expect(before.price).toBeNull();

    const next = updateCostingStayRooms(copy, option, stay.id, initial.map((room, index) => index === 1
      ? { ...room, roomTypeName: "Family suite", beds: { ...room.beds, "edge-kabir": "extra-bed" } }
      : room));
    const updated = reconcileCommercialOptions(next.proposal);
    expect(next.serviceId).not.toBe(stay.id);
    expect(servicesForTier(updated, option).map(({ id }) => id)).toEqual(
      servicesForTier(copy, option).map(({ id }) => id === stay.id ? next.serviceId : id),
    );
    expect(servicesForTier(updated, "comfort")).toEqual(expect.arrayContaining([expect.objectContaining({ id: stay.id })]));
    expect(servicesForTier(updated, "premium")).toEqual(servicesForTier(original, "premium"));
    expect(roomPlanOf(updated, stay)).toEqual(initial);
    expect(roomPlanOf(updated, { id: next.serviceId })).toMatchObject([
      { roomTypeName: "Standard", childBeds: { "edge-tara": "Without bed" } },
      { roomTypeName: "Family suite", beds: { "edge-isha": "own", "edge-kabir": "extra-bed" } },
      initial[2],
      initial[3],
    ]);
    const after = commercialSummary(updated, option);
    expect(after.missing).toBe(before.missing + 1);
    expect(after.services.find(({ service }) => service.id === next.serviceId)?.supplierCost).toBeNull();
    expect(commercialSummary(updated, "comfort").services.find(({ service }) => service.id === stay.id)?.supplierCost).toBe(92_232);
    expect(commercialSummary(updated, "premium").supplierTotal).toBe(commercialSummary(original, "premium").supplierTotal);
  });

  it("leaves parallel stays intact and rejects a traveller already booked into the other hotel", () => {
    const demo = rRajasthanProposal();
    const proposal = { ...demo, ...setCommercialManual(demo, "comfort", "pushkar-split", { supplier: "Pushkar Ghat Haveli", amount: 9_648, currency: "INR" }) };
    const comfort = servicesForTier(proposal, "comfort");
    const mayaHotel = comfort.find(({ id }) => id === "pushkar-stay")!;
    const arjunHotel = comfort.find(({ id }) => id === "pushkar-split")!;
    const { unavailable, rooms } = costingStayRooming(proposal, mayaHotel, "comfort");
    expect(unavailable).toEqual(new Set(roomPlanOf(proposal, arjunHotel)!.flatMap(({ travellerIds }) => travellerIds)));
    expect(new Set(rooms.flatMap(({ travellerIds }) => travellerIds)).size + unavailable.size).toBe(10);

    const conflicting = [{ ...rooms[0], travellerIds: [...rooms[0].travellerIds, "edge-ved"] }, ...rooms.slice(1)];
    expect(() => updateCostingStayRooms(proposal, "comfort", mayaHotel.id, conflicting)).toThrow(/other hotel/i);
    const next = updateCostingStayRooms(proposal, "comfort", mayaHotel.id, [{ ...rooms[0], roomTypeName: "Corner suite" }, ...rooms.slice(1)]);
    expect(next.serviceId).toBe(mayaHotel.id);
    expect(roomPlanOf(next.proposal, arjunHotel)).toEqual(roomPlanOf(proposal, arjunHotel));
    expect(roomPlanOf(next.proposal, mayaHotel)?.[0].roomTypeName).toBe("Corner suite");
    expect(commercialSummary(next.proposal, "comfort").services.find(({ service }) => service.id === arjunHotel.id)?.supplierCost).toBe(9648);
  });

  it("validates hotel coverage by guest and night within each tier", () => {
    const proposal = rRajasthanProposal();
    expect(costingStayCoverageIssues(proposal, "comfort")).toEqual([]);
    expect(costingStayCoverageIssues(proposal, "premium")).toEqual([]);
    const stayId = "pushkar-stay";
    const ops = proposal.operations!;
    const rate = ops.rateQuotes![stayId];
    const options = rate.options!.kind === "stay" ? rate.options : undefined;
    const rooms = roomPlanOf(proposal, { id: stayId })!;
    const changed = {
      ...proposal,
      operations: {
        ...ops,
        rateQuotes: { ...ops.rateQuotes, [stayId]: { ...rate, options: { ...options, kind: "stay" as const,
          roomPlan: [{ ...rooms[0], travellerIds: [...rooms[0].travellerIds.filter((id) => id !== "edge-tara"), "edge-ved"] },
            rooms[1]] } } },
      },
    };
    expect(costingStayCoverageIssues(changed, "comfort")).toEqual([
      "Night of 9 Feb · 1 traveller needs a room.",
      "Night of 9 Feb · 1 traveller is assigned to more than one room.",
    ]);
    expect(costingStayCoverageIssues(changed, "premium")).toEqual([]);
    const firstNightOnly = { ...proposal, days: proposal.days.map((day, index) => index === 0 ? day : { ...day, services: [] }) };
    expect(costingStayCoverageIssues(firstNightOnly, "comfort")).toHaveLength(5);
    expect(costingStayCoverageIssues({ ...firstNightOnly, lServicesNeeded: ["transfers"] }, "comfort")).toEqual([]);
  });

  it("retains the requested room numbers and confirms minors-only rooms with the hotel", () => {
    const proposal = rRajasthanProposal();
    expect(requestedTripRooms(proposal)).toHaveLength(4);
    const hotels = servicesForTier(proposal, "comfort").filter(({ id }) => id === "pushkar-stay" || id === "pushkar-split");
    const rooming = hotels.map((hotel) => {
      const allocated = roomPlanOf(proposal, hotel)!;
      return { labels: stayRoomLabels(proposal, allocated), rooms: stayInquiryRooms(proposal, allocated) };
    });
    expect(rooming.map(({ labels }) => [...labels.values()])).toEqual([["Room 01", "Room 02"], ["Room 03", "Room 04"]]);
    const selling = detailedSellingContext(proposal, "comfort");
    expect(selling.services.find(({ id }) => id === "pushkar-split")?.rooms.map(({ label }) => label)).toEqual([
      expect.stringMatching(/^Room 03 · /), expect.stringMatching(/^Room 04 · /),
    ]);
    expect(rooming.map(({ rooms }) => rooms.map(({ occupants }) => describeRoomOccupants(occupants)))).toEqual([
      ["2 adults · 1 child age 4 without bed", "2 children ages 13 and 14 with their own beds"],
      ["2 adults", "1 adult · 1 child age 7 with extra bed · 1 infant age 1 sharing a bed"],
    ]);
    expect(rooming.map(({ rooms }) => rooms.map(({ occupants }) => minorsOnlyRoom(occupants)))).toEqual([[false, true], [false, false]]);

    const day = proposal.days.find(({ services }) => services.some(({ id }) => id === hotels[0].id))!;
    const lines = stayRequirement(proposal, { dayId: day.id, nights: 1,
      rooms: rooming[0].rooms, roomLabels: rooming[0].labels, compactRooms: true, stayOnly: true,
    });
    expect(lines).toContainEqual({ label: "Trip room request", value: "4 rooms" });
    expect(lines).toContainEqual({ label: "Travellers", value: "5 travellers" });
    expect(lines).toContainEqual({ label: "Rooms at this hotel", value: "2 rooms", more: [
      expect.stringMatching(/^Room 01.*child age 4 without bed/),
      expect.stringMatching(/^Room 02.*ages 13 and 14 with their own beds.*guardian arrangements/),
    ] });
    const enquiry = enquiryText({ hotel: hotels[1].title, checkIn: "2027-02-09", checkOut: "2027-02-10", nights: 1,
      rooms: rooming[1].rooms, roomNumbers: [...rooming[1].labels.values()],
    });
    expect(enquiry).toContain("Rooms: 2 rooms");
    expect(enquiry).toContain("Room 04: 1 adult · 1 child age 7 with extra bed · 1 infant age 1 sharing a bed");
    expect(enquiry).not.toMatch(/Room 01|Room 02|Maya|Arjun/);
  });

  it("prices the new rooms instead of legacy room allocations", () => {
    const proposal = rRajasthanProposal();
    const stay = servicesForTier(proposal, "comfort").find(({ id }) => id === "jaipur-stay")!;
    const rooms = roomPlanOf(proposal, stay)!;
    const rate = proposal.operations!.rateQuotes![stay.id];
    if (rate.options?.kind !== "stay") throw new Error("Expected stay rate options.");
    proposal.operations!.rateQuotes![stay.id] = { ...rate, cardLinkId: "approved-hotel-card", options: {
      ...rate.options, roomIds: [rooms[0].id], roomTypesById: { [rooms[0].id]: "standard" },
      roomAllocations: [{ id: "legacy", adults: 2, children: [], infants: 0 }],
    } };
    const { proposal: updated } = updateCostingStayRooms(proposal, "comfort", stay.id, [
      { ...rooms[0], roomTypeName: "Family suite" }, ...rooms.slice(1),
    ]);
    const recompute = updated.operations!.rateQuotes![stay.id];
    expect(recompute).toMatchObject({ cardLinkId: "approved-hotel-card", options: { kind: "stay" } });
    expect(recompute.options).not.toHaveProperty("roomAllocations");
    expect(recompute.options).not.toHaveProperty("roomIds");
    expect(recompute.options).not.toHaveProperty("roomTypesById");
    expect(roomPlanOf(updated, stay)?.[0].roomTypeName).toBe("Family suite");
  });
});
