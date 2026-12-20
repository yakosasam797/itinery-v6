import { describe, expect, it } from "vitest";
import type { JHotel } from "../v4j/hotel-directory";
import { hotelRoomTypes } from "./catalogue";

describe("hotel room categories", () => {
  it("uses the selected hotel's catalogue for each property", () => {
    const pink = hotelRoomTypes({ name: "Pink Courtyard Haveli", city: "Jaipur" });
    const amber = hotelRoomTypes({ name: "Amber View Palace", city: "Jaipur" });
    expect(pink).toEqual(["Deluxe Room", "Haveli Suite", "Premium Room"]);
    expect(amber).toEqual(["Palace Deluxe", "Palace Suite"]);
    expect(hotelRoomTypes({ name: "Pink Courtyard Haveli", city: "Jodhpur" })).toEqual([]);
  });

  it("deduplicates inventory labels and leaves manually added properties free to use the hotel's quoted name", () => {
    const property = { name: "Pink Courtyard Haveli", city: "Jaipur" };
    const entry: JHotel = {
      ...property, key: "supplier:registered", category: "Hotel", contact: { phones: [] },
      roomTypes: [{ id: "deluxe", name: "Deluxe Room" }], mealPlans: ["CPAI"],
    };
    expect(hotelRoomTypes(property, undefined, [entry])).toEqual(["Deluxe Room", "Haveli Suite", "Premium Room"]);
    expect(hotelRoomTypes({ ...property, hotelKey: "ls:own:example" }, undefined, [entry])).toEqual([]);
  });
});
