import { describe, expect, it } from "vitest";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { Traveller } from "../l-types";
import { enquiryText } from "../v4j/enquiry";
import { pRajasthanProposal } from "../v4p/demo";
import { bedForRoomGuest, hotelRoomGroups, moveHotelRoomGuests, roomOccupancyLabel } from "./rooming";

const travellers: Traveller[] = [
  { id: "adult", category: "Adult", name: "", age: 36, needs: "", familyId: "maya" },
  { id: "child", category: "Child", name: "", age: 13, needs: "", familyId: "maya" },
  { id: "infant", category: "Infant", name: "", age: 1, needs: "", familyId: "arjun" },
];

describe("hotel-specific room editing", () => {
  it("keeps a 13-year-old in the child cohort and keeps beds when moving guests", () => {
    const p = pRajasthanProposal();
    p.l = { ...p.l!, travellers, families: [
      { id: "maya", name: "Maya’s family", payerTravellerId: "adult" },
      { id: "arjun", name: "Arjun’s family", payerTravellerId: "infant" },
    ] };
    const rooms: StayRoomChoice[] = [
      { id: "standard", roomTypeName: "Standard", travellerIds: ["adult", "child"], childBeds: { child: "Without bed" } },
      { id: "deluxe", roomTypeName: "Deluxe", travellerIds: ["infant"], beds: { infant: "shares" } },
    ];
    expect(hotelRoomGroups(p, rooms).map(({ name }) => name)).toEqual(["Maya’s family", "Arjun’s family"]);
    expect(roomOccupancyLabel(travellers)).toBe("1 adult · 1 child (13) · 1 infant");
    const moved = moveHotelRoomGuests(p, rooms, "deluxe", ["infant", "child"]);
    expect(moved[0].travellerIds).toEqual(["adult"]);
    expect(moved[1].travellerIds).toEqual(["infant", "child"]);
    expect(bedForRoomGuest(moved[1], travellers[1])).toBe("cnb");
    expect(moved[1].beds).toEqual({ infant: "shares", child: "cnb" });
    expect(hotelRoomGroups(p, moved).map(({ name }) => name)).toEqual(["Maya’s family", "Shared rooms"]);
  });

  it("puts the room type and bed scope on the enquiry with no traveller identity", () => {
    const enquiry = enquiryText({
      hotel: "Samode Haveli", checkIn: "2027-02-06", checkOut: "2027-02-09", nights: 3,
      rooms: [
        { occupants: [{ travellerId: "maya-adult", category: "adult", bed: "own", label: "Maya" }] },
        { occupants: [{ travellerId: "arjun-child", category: "child", age: 13, bed: "extra-bed", label: "Arjun" }] },
      ],
      roomTypes: ["Standard", "Deluxe"],
    });
    expect(enquiry).toContain("Room 1 · Standard: 1 adult");
    expect(enquiry).toContain("Room 2 · Deluxe: 1 traveller 12+ (13, extra bed)");
    expect(enquiry).not.toMatch(/Maya|Arjun/);
  });
});
