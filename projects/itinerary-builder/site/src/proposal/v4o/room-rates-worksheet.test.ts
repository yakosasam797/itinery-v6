import { describe, expect, it } from "vitest";
import { matchRoomRates, type RoomRateContext } from "./room-rates-worksheet";
import { matchQuotedRooms } from "./room-rate-coverage";
import type { StaySupplierCharge } from "../v4q/supplier-stay-charges";

const rooms: RoomRateContext[] = ["01", "02"].map((number) => ({
  id: number, number: `Room ${number}`, label: `Room ${number} · Standard`, roomType: "Standard",
  travellers: "2 adults", minorsOnly: false,
}));
const quote = (label: string, rate: number, quantity = 1): StaySupplierCharge => ({ label, rate, quantity, basis: "night" });

describe("room worksheet quote matching", () => {
  it("aligns identical room types by their full room number and includes expressly free rates", () => {
    const free = quote(" Room 01 · Standard ", 0);
    const perStay = { ...quote("Room 02 · Standard", 7400), basis: "stay" as const };
    expect([...matchRoomRates(rooms, [perStay, free])]).toEqual([["01", free], ["02", perStay]]);
  });

  it("leaves duplicate, grouped, custom and supplemental charges outside the room cells", () => {
    const lines = [
      quote("Room 01 · Standard", 5900),
      quote("Room 01 · Standard", 6000, 2),
      quote("Standard", 7400),
      { ...quote("Room 02 · Standard", 350), kind: "guest-supplement" as const },
    ];
    expect(matchRoomRates(rooms, lines).size).toBe(0);
  });

  it("recognizes a legacy grouped rate only when its quantity covers the entire room type", () => {
    const grouped = quote("Standard", 5900, 2);
    expect([...matchQuotedRooms(rooms, [grouped]).keys()]).toEqual(["01", "02"]);
    expect(matchQuotedRooms(rooms, [{ ...grouped, quantity: 1 }]).size).toBe(0);
    expect([...matchQuotedRooms(rooms, [grouped, quote(rooms[0].label, 7400)]).keys()]).toEqual(["01"]);
  });
});
