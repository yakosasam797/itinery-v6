import { beforeEach, describe, expect, it, vi } from "vitest";
import { customerDocument } from "../l-model";
import { customerItinerary } from "../customer/customer-itinerary";
import { readBrandKit } from "../../brand/brand-storage";
import { flightService } from "./l-flight-panel";
import type { PlannerDay } from "../direction-model";
import { isVariantK, isVariantL, bVersion } from "../variant";
import { routeDraftFrom } from "../v4h/new-proposal-model";
import { addJHotel } from "../v4j/add-hotel";
import { addInventoryLine, inventoryOfferings, seedInventory } from "../l-inventory";
import { lHotels, library, searchLibrary } from "./library";
import { lRajasthanProposal } from "./demo";
import {
  addEntry, addFlightToDay, blankLDay, lRouteStops, transportOrder, customerNoteOf, hasRegion, editPlace, entryFromLibrary, placeLines, removePlace, replaceDay, setBooking, setCustomerNote, setStaffNote, validateEntry,
} from "./l-day-model";
import { buildLProposal, formDays, lRouteDays, lRouteSummary, validateLForm, type LNewProposalForm } from "./l-new-proposal-model";
import {
  addLFamily, adultCount, applyLParty, childList, joinFamilies, lPartyFromProposal, lPartySummary, moveTraveller, newLParty, planRooms,
  removeLFamily, roomSuggestionWords, setAge, setGroupAdults, setGroupChildren, splitFamilies, suggestRooms, suggestedRoomCount, lPartyWords, travellerCount, unplanRooms, type LParty,
} from "./l-travellers-model";

beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=w", href: "http://localhost/proposal.html?version=w" });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key) });
});

const blank = (day: PlannerDay, noServices = false): PlannerDay => ({ ...day, plan: [], media: [], ...(noServices && { services: [] }) });
const ids = (party: LParty) => [...party.rooms.flatMap(({ adults }) => adults), ...childList(party).map(({ id }) => id)].sort();
/** 4 adults and children aged 4 and 9, rooms not decided. */
function headcount(): LParty {
  let party = newLParty(2);
  party = setGroupAdults(party, 4);
  party = setGroupChildren(party, 2);
  const [first, second] = childList(party);
  return setAge(setAge(party, first.id, 4), second.id, 9);
}

describe("V4 · L version flag", () => {
  it("L is version w, builds on K, and K stays K", () => {
    expect(isVariantL()).toBe(true);
    expect(isVariantK()).toBe(true);
    expect(bVersion()).toBe("w");
    expect(isVariantL(new URLSearchParams("version=v"))).toBe(false);
    expect(isVariantK(new URLSearchParams("version=v"))).toBe(true);
  });
});

describe("draft quote catalogue selections", () => {
  it("keeps the selected supplier and starts with an unpriced, unconfirmed service", () => {
    const draft = lRajasthanProposal();
    const inventory = seedInventory();
    const offering = inventoryOfferings(inventory).find(({ type }) => type === "Transfer")!;
    const serviceId = "new-vendor-transfer";
    const result = addInventoryLine(draft, offering, draft.days[0].id, { inventory, serviceId, quoteOnly: true });

    expect(result.days![0].services.find(({ id }) => id === serviceId)).toMatchObject({
      inventoryItemId: offering.inventoryItemId, vendorName: offering.vendorName, price: 0, cost: 0,
    });
    expect(result.operations?.rates[serviceId]).toBe("Unpriced");
    expect(result.operations?.facts[serviceId].confirmation).toBe("To confirm");
    expect(result.l?.selections[serviceId].manual?.confirmed).toBe(false);
  });
});

describe("V4 · L travellers: headcount first, rooms and families optional", () => {
  it("starts with rooms not decided and counts people", () => {
    const party = headcount();
    expect(party.roomsPlanned).toBe(false);
    expect(adultCount(party)).toBe(4);
    expect(childList(party).map(({ age }) => age)).toEqual([4, 9]);
    expect(lPartySummary(party)).toBe("6 travellers · rooms not decided");
  });

  it("suggests rooms of two adults, children with the first rooms, and never adds or drops anyone", () => {
    const rooms = suggestRooms({ adults: ["a", "b", "c", "d", "e"], children: [{ id: "k1", age: 3 }, { id: "k2", age: 8 }, { id: "k3", age: 10 }] });
    expect(rooms.map((room) => room.adults.length)).toEqual([2, 2, 1]);
    expect(rooms.flatMap((room) => room.children.map(({ id }) => id))).toEqual(["k1", "k2", "k3"]);
    expect(rooms[0].children.length).toBe(2);
  });

  it("plan rooms ↔ not decided is reversible with the same people", () => {
    const party = headcount();
    const planned = planRooms(party);
    expect(planned.roomsPlanned).toBe(true);
    expect(planned.rooms).toHaveLength(2);
    expect(ids(planned)).toEqual(ids(party));
    const back = unplanRooms(planned);
    expect(back.roomsPlanned).toBe(false);
    expect(back.rooms).toHaveLength(1);
    expect(ids(back)).toEqual(ids(party));
    expect(childList(back).map(({ age }) => age)).toEqual([4, 9]);
  });

  it("split into families moves people (half the adults) and one group puts them back", () => {
    const party = headcount();
    const split = splitFamilies(party, "Mehta");
    expect(split.families).toHaveLength(2);
    expect(travellerCount(split)).toBe(6);
    expect(split.rooms.map((room) => room.adults.length)).toEqual([2, 2]);
    expect(ids(split)).toEqual(ids(party));
    const child = childList(split)[0];
    const moved = moveTraveller(split, child.id, split.families[1].id);
    expect(moved.rooms.find((room) => room.familyId === split.families[1].id)!.children.map(({ id }) => id)).toEqual([child.id]);
    const joined = joinFamilies(moved);
    expect(joined.families).toEqual([]);
    expect(ids(joined)).toEqual(ids(party));
  });

  it("families and rooms combine both ways without losing people", () => {
    const split = splitFamilies(headcount(), "Mehta");
    const planned = planRooms(split);
    expect(planned.rooms.every((room) => room.familyId)).toBe(true);
    expect(ids(planned)).toEqual(ids(split));
    const unplanned = unplanRooms(planned);
    expect(unplanned.rooms).toHaveLength(2);
    expect(ids(unplanned)).toEqual(ids(split));
    const added = addLFamily(unplanned);
    expect(added.families).toHaveLength(3);
    const removed = removeLFamily(added, added.families[0].id);
    expect(ids(removed)).toEqual(ids(split));
  });

  it("saves rooms-not-decided on the proposal and reads it back", () => {
    const base = lRajasthanProposal();
    const saved = applyLParty(base, headcount());
    expect(saved.lRoomsPlanned).toBe(false);
    expect(saved.l!.travellers).toHaveLength(6);
    const read = lPartyFromProposal(saved);
    expect(read.roomsPlanned).toBe(false);
    expect(travellerCount(read)).toBe(6);
    // Older proposals (no flag) have planned rooms.
    expect(lPartyFromProposal({ ...saved, lRoomsPlanned: undefined }).roomsPlanned).toBe(true);
  });
});

describe("V4 · L route sets the days", () => {
  const form = (stops: { place: string; nights: number }[], days: number | null = 6): Pick<LNewProposalForm, "route" | "days"> => ({
    days, route: { start: "Bengaluru", end: "", endsWhereStarts: true, stops: stops.map((stop, i) => ({ id: `s${i}`, ...stop })) },
  });

  it("days come from the named stops; without stops, from the day count", () => {
    expect(formDays(form([{ place: "Jaipur", nights: 2 }, { place: "Udaipur", nights: 2 }]), 3)).toBe(5);
    expect(formDays(form([]), 3)).toBe(6);
  });

  it("an empty stop never counts and never prints “… 2N”", () => {
    const route = form([{ place: "Srinagar", nights: 1 }, { place: "", nights: 2 }]).route;
    expect(lRouteDays(route)).toBe(2);
    expect(lRouteSummary(route)).toBe("Bengaluru → Srinagar 1N → Bengaluru");
    expect(lRouteSummary(route)).not.toContain("…");
  });

  it("a multi-city route builds one day per night plus the last day, each in its city", () => {
    const base = lRajasthanProposal();
    const built = buildLProposal(base, {
      title: "Rajasthan", customer: "Mehta", email: "", countryCode: "+91", phone: "", start: "2027-02-06", days: 9, owner: "Anjali Nair",
      party: headcount(), source: "blank", services: ["hotels", "transfers"],
      route: { ...routeDraftFrom(undefined), start: "Bengaluru", endsWhereStarts: true,
        stops: [{ id: "a", place: "Jaipur", nights: 2 }, { id: "b", place: "Jodhpur", nights: 1 }, { id: "c", place: "Udaipur", nights: 2 }] },
    });
    expect(built.days.map(({ location }) => location)).toEqual(["Jaipur", "Jaipur", "Jodhpur", "Udaipur", "Udaipur", "Bengaluru"]);
    expect(built.lServicesNeeded).toEqual(["hotels", "transfers"]);
    expect(built.l!.coverage).toEqual({ flights: false, hotels: true, transfers: true });
    expect(built.lRoomsPlanned).toBe(false);
  });

  it("validation asks for an adult and each child's age, not for rooms", () => {
    const party = setGroupChildren(newLParty(1), 1);
    const errors = validateLForm({ title: "T", customer: "", email: "", countryCode: "+91", phone: "", start: "", days: 3, owner: "A",
      party, source: "blank", services: [], route: routeDraftFrom(undefined) });
    expect(Object.keys(errors).some((key) => key.startsWith("child."))).toBe(true);
    expect(errors.party).toBeUndefined();
  });
});

describe("V4 · L add from the library or by hand → the customer day", () => {
  it("searches one kind with the day's city first", () => {
    const results = searchLibrary(library, "place", "", "Udaipur");
    expect(results[0].location).toBe("Udaipur");
    expect(results.every(({ kind }) => kind === "place")).toBe(true);
    expect(searchLibrary(library, "place", "hawa", "Jaipur")[0].name).toBe("Hawa Mahal");
  });

  it("a place from the library becomes a timed plan line and a photo captioned with its name", () => {
    const p = lRajasthanProposal();
    const day = blank(p.days[2]);
    const { day: next } = addEntry(day, { ...entryFromLibrary(library.find(({ id }) => id === "raj-jagmandir")!), time: "16:00" });
    expect(placeLines(next)).toMatchObject([{ time: "16:00", title: "Jag Mandir" }]);
    expect(next.media).toMatchObject([{ kind: "photo", caption: "Jag Mandir" }]);
    const doc = customerDocument(replaceDay(p, next));
    const customerDay = doc.days.find(({ id }) => id === day.id)!;
    expect(customerDay.plan).toMatchObject([{ time: "16:00", title: "Jag Mandir" }]);
    expect(customerDay.media).toMatchObject([{ caption: "Jag Mandir" }]);
  });

  it("places stay in time order; renaming updates the caption; removing drops the photo", () => {
    const p = lRajasthanProposal();
    let day = blank(p.days[2]);
    day = addEntry(day, { kind: "place", time: "17:00", name: "Lake Pichola", subtext: "", image: "/a.jpg" }).day;
    const early = addEntry(day, { kind: "place", time: "09:30", name: "City Palace", subtext: "", image: "/b.jpg" });
    day = early.day;
    expect(placeLines(day).map(({ title }) => title)).toEqual(["City Palace", "Lake Pichola"]);
    day = editPlace(day, early.lineId, { title: "Udaipur City Palace" });
    expect(day.media!.find(({ src }) => src === "/b.jpg")!.caption).toBe("Udaipur City Palace");
    day = removePlace(day, early.lineId);
    expect(day.media!.map(({ src }) => src)).toEqual(["/a.jpg"]);
  });

  it("a manual add maps exactly the template's fields, and validates them", () => {
    expect(validateEntry({ time: "9", name: "", subtext: "", image: "ftp://x" })).toEqual({
      name: "Enter the name customers will see.", time: "Enter a time like 09:30.",
      image: "Paste a photo link that starts with https:// or choose one from your media.",
    });
    const p = lRajasthanProposal();
    const { day } = addEntry(blank(p.days[4]), { kind: "place", time: "08:00", name: "Fateh Sagar", subtext: "A walk by the lake.", image: "https://example.com/f.jpg" });
    expect(placeLines(day)[0]).toMatchObject({ time: "08:00", title: "Fateh Sagar", description: "A walk by the lake." });
    expect(day.media).toEqual([{ kind: "photo", src: "https://example.com/f.jpg", caption: "Fateh Sagar" }]);
  });

  it("activities, meals, transport and flights become services of their type with a linked line", () => {
    const p = lRajasthanProposal();
    const day = blank(p.days[3], true);
    const activity = addEntry(day, entryFromLibrary(library.find(({ id }) => id === "raj-boat-pichola")!));
    expect(activity.day.services[0]).toMatchObject({ type: "Experience", title: "Sunset boat ride on Lake Pichola", time: "17:00", price: 3600 });
    expect(activity.day.plan).toMatchObject([{ serviceId: activity.serviceId }]);
    expect(addEntry(day, entryFromLibrary(library.find(({ kind }) => kind === "flight")!)).day.services[0].type).toBe("Flight");
    expect(addEntry(day, entryFromLibrary(library.find(({ kind }) => kind === "transport")!)).day.services[0].type).toBe("Transfer");
    expect(addEntry(day, entryFromLibrary(library.find(({ kind }) => kind === "meal")!)).day.services[0].type).toBe("Meal");
  });
});

describe("V4 · L staff-only facts never reach the customer document", () => {
  it("Booked yes / no, confirmation numbers and team notes stay out; the customer note shows", () => {
    let p = lRajasthanProposal();
    const hotel = lHotels[0];
    const added = addJHotel(applyLParty(p, planRooms(lPartyFromProposal(p))), {
      hotel, dayId: p.days[0].id, nights: 2, roomTypeName: "Deluxe Room", mealPlan: "CPAI", optionIds: [],
    });
    p = setBooking(added.proposal, added.serviceId, { booked: true, confirmation: "RJ-48213" });
    expect(p.lBookings![added.serviceId]).toEqual({ booked: true, confirmation: "RJ-48213" });
    expect(p.jHotels![added.serviceId].status).toBe("confirmed");
    p = setStaffNote(p, p.days[0].id, "Driver waits at gate 2 — SECRET-TEAM-NOTE");
    p = replaceDay(p, setCustomerNote(p.days[0], "Temples ask for covered shoulders."));
    expect(customerNoteOf(p.days[0])).toBe("Temples ask for covered shoulders.");
    const text = JSON.stringify(customerDocument(p));
    expect(text).not.toContain("RJ-48213");
    expect(text).not.toContain("SECRET-TEAM-NOTE");
    expect(text).not.toContain("lBookings");
    expect(text).not.toContain("Booked by staff");
    expect(text).toContain("Temples ask for covered shoulders.");
  });

  it("No = needs booking: back to Not asked", () => {
    const p = lRajasthanProposal();
    const added = addJHotel(p, { hotel: lHotels[2], dayId: p.days[2].id, nights: 2, roomTypeName: "", mealPlan: "CPAI", optionIds: [] });
    const booked = setBooking(added.proposal, added.serviceId, { booked: true });
    const notBooked = setBooking(booked, added.serviceId, { booked: false, confirmation: "ignored" });
    expect(notBooked.lBookings![added.serviceId]).toEqual({ booked: false });
    expect(notBooked.jHotels![added.serviceId].status).toBe("not-asked");
  });
});

describe("V4 · L round 2: region-first day, simple stays", () => {
  it("picking a region sets the place, its title and intro; the same place keeps what staff wrote", async () => {
    const { applyRegion, regionByName } = await import("./regions");
    const day = { location: "Udaipur", title: "Through the Aravalli hills", description: "Old text" };
    const srinagar = regionByName("srinagar")!;
    expect(applyRegion(day, srinagar)).toEqual({ location: "Srinagar", title: srinagar.title, description: srinagar.intro, image: srinagar.image });
    const edited = { location: "Srinagar", title: "Our own title", description: "Our intro", image: srinagar.image };
    expect(applyRegion(edited, srinagar)).toEqual(edited);
    expect(applyRegion({ location: "Srinagar", title: "", description: "" }, srinagar).title).toBe(srinagar.title);
  });

  it("weather for the new regions shows on L only; K keeps its table", async () => {
    const { weatherFor } = await import("../../weather/weather-normals");
    const l = weatherFor("Srinagar", "2027-01-10");
    expect(l).toMatchObject({ condition: "snow", lowC: -2 });
    vi.stubGlobal("location", { search: "?version=v", href: "http://localhost/proposal.html?version=v" });
    expect(weatherFor("Srinagar", "2027-01-10")).toBeUndefined();
    expect(weatherFor("Jaipur", "2027-01-10")).toMatchObject({ highC: 23 });
  });

  it("hotel search: the day's city first, star and city filters", async () => {
    const { lStays, searchStays } = await import("./stays");
    expect(searchStays(lStays, "", "Udaipur", { stars: [], where: "region" })[0].city).toBe("Udaipur");
    expect(searchStays(lStays, "", "Jaipur", { stars: [5], where: "city" }).map(({ name }) => name)).toEqual(["Amber View Palace"]);
    expect(searchStays(lStays, "houseboat", "", { stars: [], where: "region" })[0].city).toBe("Srinagar");
  });

  it("a simple stay is priced on request with no rate card, and rooms not decided are saved as suggested", async () => {
    const { lStays, stayHotel } = await import("./stays");
    const p = lRajasthanProposal();
    const party = lPartyFromProposal(p);
    const base = applyLParty(p, planRooms(party));
    const { proposal, serviceId } = addJHotel(base, { hotel: stayHotel(lStays[0]), dayId: p.days[0].id, nights: 2, roomTypeName: "", mealPlan: "CPAI", optionIds: [], quotedTotal: null });
    expect(proposal.jHotels![serviceId]).toMatchObject({ source: "on-request", status: "not-asked" });
    expect(proposal.gStays?.[serviceId]).toBeUndefined();
    expect(proposal.l!.rooms.length).toBe(planRooms(party).rooms.length);
  });
});

describe("V4 · L focus return", () => {
  it("goes back to the opener while it is on the page, else to the first fallback still there", async () => {
    const { returnTarget } = await import("./l-focus");
    const opener = { id: "choice", isConnected: true };
    const addToDay = { id: "add-to-day", isConnected: true };
    const findHotel = { id: "find-hotel", isConnected: true };
    expect(returnTarget(opener, [addToDay, findHotel])?.id).toBe("choice");
    expect(returnTarget({ ...opener, isConnected: false }, [addToDay, findHotel])?.id).toBe("add-to-day");
    expect(returnTarget(null, [null, { ...addToDay, isConnected: false }, findHotel])?.id).toBe("find-hotel");
    expect(returnTarget(undefined, [])).toBeUndefined();
  });
});

describe("V4 · L demo search source", () => {
  it("fails only the first attempt, and only for the source the URL names", async () => {
    const { demoFails, demoLatency } = await import("./l-search-source");
    expect(demoFails("places", 0, "?version=w")).toBe(false);
    expect(demoFails("places", 0, "?version=w&fail=places")).toBe(true);
    expect(demoFails("places", 1, "?version=w&fail=places")).toBe(false);
    expect(demoFails("hotels", 0, "?fail=places")).toBe(false);
    expect(demoFails("hotels", 0, "?fail=all")).toBe(true);
    expect(demoLatency("?latency=slow")).toBeGreaterThan(demoLatency(""));
  });
});

describe("V4 · L hotel search scope and library photos", () => {
  it("keeps a Jaipur day to Rajasthan unless the filter says everywhere, and counts the rest", async () => {
    const { lStays, searchStays, staysElsewhere } = await import("./stays");
    const rajasthan = searchStays(lStays, "", "Jaipur", { stars: [], where: "region" });
    expect(rajasthan[0].city).toBe("Jaipur");
    expect(rajasthan.map(({ city }) => city)).not.toContain("Gangtok");
    expect(rajasthan.map(({ city }) => city)).not.toContain("Munnar");
    expect(new Set(rajasthan.map(({ city }) => city))).toEqual(new Set(["Jaipur", "Udaipur", "Jodhpur", "Pushkar"]));
    expect(staysElsewhere(lStays, "", "Jaipur", { stars: [], where: "region" })).toBe(lStays.length - rajasthan.length);
    expect(searchStays(lStays, "", "Jaipur", { stars: [], where: "all" }).length).toBe(lStays.length);
    expect(staysElsewhere(lStays, "gangtok", "Jaipur", { stars: [], where: "region" })).toBe(1);
    expect(lStays.every(({ image }) => !!image)).toBe(true);
  });
  it("gives each Jaipur place its own photo", () => {
    const jaipur = library.filter(({ kind, location }) => kind === "place" && location === "Jaipur");
    expect(new Set(jaipur.map(({ image }) => image)).size).toBe(jaipur.length);
    expect(library.find(({ id }) => id === "raj-bapu-bazaar")!.image).toMatch(/jaipur-bazaar/);
  });
});

describe("V4 · L split with one planned room", () => {
  it("splits that room's people so Family 2 never starts empty, and joining puts them back", () => {
    // Two adults a room: 2 adults and a child plan into one room.
    const one = planRooms(setGroupChildren(setGroupAdults(newLParty(2), 2), 1));
    expect(one.rooms).toHaveLength(1);
    const split = splitFamilies(one, "Mehta");
    expect(split.families).toHaveLength(2);
    expect(split.rooms.map((room) => [room.familyId, room.adults.length, room.children.length]))
      .toEqual([[split.families[0].id, 1, 1], [split.families[1].id, 1, 0]]);
    expect(ids(split)).toEqual(ids(one));
    expect(ids(joinFamilies(split))).toEqual(ids(one));
  });
  it("with one adult there is no one to split: everyone stays in Family 1", () => {
    const solo = planRooms(newLParty(1));
    const split = splitFamilies(solo, "Mehta");
    expect(split.rooms.every((room) => room.familyId === split.families[0].id)).toBe(true);
    expect(ids(split)).toEqual(ids(solo));
  });
});

describe("V4 · L search marks what is already on the day", () => {
  it("knows a day's places and services by name, not its customer note", async () => {
    const { namesOnDay, isOnDay } = await import("./library");
    const day1 = lRajasthanProposal().days[0];
    const names = namesOnDay(day1);
    expect(isOnDay(names, { name: "Hawa Mahal" })).toBe(true);
    expect(isOnDay(names, { name: "bapu bazaar " })).toBe(true);
    expect(isOnDay(names, { name: "Jaipur airport pickup" })).toBe(true);
    expect(isOnDay(names, { name: "Amber Fort" })).toBe(false);
  });
});

describe("V4 · L fix pass 2: a day starts with its region", () => {
  it("Add day makes a blank day: no city, no title, no weather, nothing planned", () => {
    const day = blankLDay();
    expect(day.location).toBe("");
    expect(day.title).toBe("");
    expect(day.weatherOverride).toBeUndefined();
    expect(day.services).toEqual([]);
    expect(day.plan ?? []).toEqual([]);
    expect(hasRegion(day)).toBe(false);
    expect(blankLDay().id).not.toBe(day.id);
  });
  it("a day has a region only once a place is set (spaces don't count)", () => {
    expect(hasRegion({ location: "   " })).toBe(false);
    expect(hasRegion({ location: "Jaipur" })).toBe(true);
  });
});

describe("V4 · L fix pass 2: one rooms rule everywhere", () => {
  const party = (adults: number, ages: number[]) => {
    let next = setGroupChildren(setGroupAdults(newLParty(1), adults), ages.length);
    childList(next).forEach((child, i) => { next = setAge(next, child.id, ages[i]); });
    return next;
  };
  it("suggests ⌈adults ÷ 2⌉ rooms: 3 adults and a child get 2 rooms, the child with an adult", () => {
    const planned = planRooms(party(3, [7]));
    expect(planned.rooms.map((room) => room.adults.length)).toEqual([2, 1]);
    expect(planned.rooms.every((room) => room.adults.length > 0)).toBe(true);
    expect(childList(planned).map(({ age }) => age)).toEqual([7]);
    expect(roomSuggestionWords(party(3, [7]))).toBe("Suggested: 2 rooms (2 adults a room)");
  });
  it("never suggests a room without an adult, even with many children", () => {
    expect(suggestedRoomCount(1, 8)).toBe(1);
    expect(suggestedRoomCount(4, 0)).toBe(2);
    expect(suggestedRoomCount(2, 14)).toBe(2);
    expect(planRooms(party(2, [1, 2, 3, 4, 5, 6, 7, 8])).rooms.every((room) => room.adults.length)).toBe(true);
  });
  it("Plan rooms, Add hotel and the Stay line use the same count", () => {
    const people = party(5, [4, 9]);
    expect(planRooms(people).rooms).toHaveLength(3);
    expect(roomSuggestionWords(people)).toBe("Suggested: 3 rooms (2 adults a room)");
  });
  it("rooms not decided shows no room in the words, and survives the saved proposal", () => {
    const p = applyLParty(lRajasthanProposal(), party(3, [7]));
    expect(p.lRoomsPlanned).toBe(false);
    const back = lPartyFromProposal(p);
    expect(back.roomsPlanned).toBe(false);
    expect(lPartyWords(back)).toBe("3 adults · 1 child (7) · rooms not decided");
    expect(lPartyWords(back)).not.toMatch(/\d+ room/);
  });
});

describe("V4 · L fix pass 2: flights reach the customer day", () => {
  const withFlight = (departs: string) => {
    const p = lRajasthanProposal();
    const service = flightService({ dayId: p.days[0].id, from: "Bengaluru", to: "Jaipur", departs, arrives: "10:35",
      flight: "IndiGo 6E 2131", booking: { booked: true, confirmation: "PNR-SECRET" } }, "fl-1");
    return { p: replaceDay(p, addFlightToDay(p.days[0], service)), service };
  };
  it("the flight is a timed line on its day, before the day's later places", () => {
    const { p } = withFlight("08:05");
    const plan = p.days[0].plan!;
    expect(plan[0]).toMatchObject({ serviceId: "fl-1" });
    const doc = customerDocument(p);
    const trip = customerItinerary(doc, readBrandKit(), false, [], "", "heritage", undefined, { tier: doc.tiers![0] } as never);
    const day = trip.days[0].services.map(({ type, title, time, description }) => [type, title, time, description]);
    expect(day[0]).toEqual(["Flight", "Bengaluru → Jaipur", "08:05", "IndiGo 6E 2131 · Lands 10:35"]);
    expect(day.some(([type]) => type === "Transfer")).toBe(false);
  });
  it("Getting around lists the flight before the airport pickup, and never the PNR", () => {
    const { p } = withFlight("08:05");
    const doc = customerDocument(p);
    const moves = doc.tiers![0].transport.filter(({ day }) => day === 1).map(({ type }) => type);
    expect(moves).toEqual(["Flight", "Transfer"]);
    expect(JSON.stringify(doc)).not.toContain("PNR-SECRET");
  });
  it("staff transport sorts by time; an untimed flight comes before the day's transfers", () => {
    const sorted = (list: { time: string; type: string }[]) => [...list].sort(transportOrder).map(({ type, time }) => `${type}${time}`);
    expect(sorted([{ type: "Transfer", time: "11:00" }, { type: "Flight", time: "08:05" }])).toEqual(["Flight08:05", "Transfer11:00"]);
    expect(sorted([{ type: "Transfer", time: "11:00" }, { type: "Flight", time: "" }])).toEqual(["Flight", "Transfer11:00"]);
    expect(sorted([{ type: "Flight", time: "18:30" }, { type: "Transfer", time: "11:00" }])).toEqual(["Transfer11:00", "Flight18:30"]);
  });
});

describe("V4 · L fix pass 3: the route counts only days with a region", () => {
  const words = (p: Pick<import("../l-types").OperationalProposal, "days">) => lRouteStops(p).map(({ place, nights }) => `${place} ${nights}N`).join(" → ");
  it("a blank day added at the end adds no night", () => {
    const p = lRajasthanProposal();
    const before = words(p);
    expect(words({ days: [...p.days, blankLDay()] })).toBe(before);
  });
  it("picking the new day's region extends the route", () => {
    const p = lRajasthanProposal();
    const last = p.days.at(-1)!.location;
    const fresh = { ...blankLDay(), location: last };
    const stops = lRouteStops({ days: [...p.days, fresh] });
    expect(stops.at(-1)!.nights).toBe(lRouteStops(p).at(-1)!.nights + 1);
  });
  it("a blank day in the middle keeps the nights around it", () => {
    const day = (location: string) => ({ ...blankLDay(), location });
    expect(words({ days: [day("Jaipur"), day("Jaipur"), blankLDay(), day("Udaipur"), day("Udaipur")] })).toBe("Jaipur 2N → Udaipur 1N");
  });
});
