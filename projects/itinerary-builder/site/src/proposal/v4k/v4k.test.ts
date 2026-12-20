import { beforeEach, describe, expect, it, vi } from "vitest";
import { gRateCards } from "../v4g";
import type { OperationalProposal } from "../l-types";
import { customerDocument, newOperationalProposal, partyIssues } from "../l-model";
import { customerItinerary } from "../customer/customer-itinerary";
import { readBrandKit } from "../../brand/brand-storage";
import { peopleWords } from "./party-words";
import { sikkimProposal, withGExamples } from "../v4g-ui/demo-proposals";
import { requirementFromProposal } from "../v4g-ui/requirement";
import { staysFor } from "../v4b/customer-tiers";
import { addJHotel, offerRoomTypes, quoteHotel, roomsDraft } from "../v4j/add-hotel";
import { hotelDirectory } from "../v4j/hotel-directory";
import { buildKProposal, validateKForm, type KNewProposalForm } from "./new-proposal-model";
import { roomTypeAt, stayRoomTypeLabel } from "./room-types";
import {
  addFamily, addRoom, applyParty, backToOneGroup, bedsForCard, childBedLines, defaultBed, newParty, partyErrors, partyFromProposal, partySummary,
  moveRoom, partyToModel, partyWords, roomsLine, removeFamily, removeRoom, roomLine, setAdults, setChildAge, setChildren, splitIntoFamilies, type KParty,
} from "./travellers-model";

beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=v", href: "http://localhost/proposal.html?version=v" });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key) });
});

/** Room 1: 2 adults, children 1, 4 and 8. Room 2: 3 adults. */
function party(): KParty {
  return {
    families: [],
    rooms: [
      { id: "r1", adults: ["a1", "a2"], children: [{ id: "c1", age: 1 }, { id: "c4", age: 4 }, { id: "c8", age: 8 }] },
      { id: "r2", adults: ["a3", "a4", "a5"], children: [] },
    ],
  };
}

describe("V4 · K travellers as rooms", () => {
  it("counts travellers and rooms, and describes each room", () => {
    expect(partySummary(party())).toBe("8 travellers · 2 rooms");
    expect(roomLine(party().rooms[0])).toBe("2 adults · 3 children (1, 4, 8)");
    expect(partySummary(splitIntoFamilies(party(), "Ananya Bose"))).toBe("8 travellers · 2 families · 2 rooms");
  });

  it("flags a child whose age is still needed in the room line", () => {
    const room = { id: "r", adults: ["a1", "a2"], children: [{ id: "c1", age: 9 }, { id: "c2", age: null }, { id: "c3", age: 4 }] };
    expect(roomLine(room)).toBe("2 adults · 3 children (4, 9, age needed)");
    expect(roomLine({ ...room, children: [{ id: "c1", age: null }, { id: "c2", age: null }] })).toBe("2 adults · 2 children (2 ages needed)");
    expect(roomLine(setChildren({ id: "r", adults: ["a1"], children: [] }, 1))).toBe("1 adult · 1 child (age needed)");
  });

  it("changes counts without losing the people already there", () => {
    const room = party().rooms[0];
    expect(setAdults(room, 3).adults.slice(0, 2)).toEqual(["a1", "a2"]);
    expect(setAdults(room, 0).adults).toHaveLength(1);
    const fewer = setChildren(room, 2);
    expect(fewer.children).toEqual([{ id: "c1", age: 1 }, { id: "c4", age: 4 }]);
    const more = setChildren(room, 4);
    expect(more.children[3]).toMatchObject({ age: null });
    expect(setChildAge(more, more.children[3].id, 11).children[3].age).toBe(11);
  });

  it("asks for every child's age", () => {
    const p = party();
    p.rooms[1] = setChildren(p.rooms[1], 1);
    const errors = partyErrors(p);
    expect(Object.keys(errors)).toEqual([`child.${p.rooms[1].children[0].id}`]);
    expect(errors[`child.${p.rooms[1].children[0].id}`]).toBe("Choose the child's age.");
  });

  it("saves rooms as travellers: 0–1 are infants, children carry their age, beds are defaults", () => {
    const { families, travellers, rooms } = partyToModel(party());
    expect(families).toEqual([]);
    expect(travellers.map(({ id, category, age }) => [id, category, age])).toEqual([
      ["a1", "Adult", 30], ["a2", "Adult", 30], ["c1", "Infant", 1], ["c4", "Child", 4], ["c8", "Child", 8],
      ["a3", "Adult", 30], ["a4", "Adult", 30], ["a5", "Adult", 30],
    ]);
    expect(travellers.every(({ familyId }) => familyId === undefined)).toBe(true);
    expect(rooms[0]).toMatchObject({ id: "r1", travellerIds: ["a1", "a2", "c1", "c4", "c8"],
      childBeds: { c4: "Without bed", c8: "With bed" }, beds: { a1: "own", a2: "own", c1: "shares", c4: "cnb", c8: "extra-bed" } });
    expect(rooms[1].beds).toEqual({ a3: "own", a4: "own", a5: "extra-bed" });
    expect(defaultBed("child", 0, null)).toBe("extra-bed");
  });

  it("keeps saved names and needs by id", () => {
    const { travellers } = partyToModel(party(), [{ id: "a1", name: "Ananya", age: 41, category: "Adult", needs: "Vegetarian" }]);
    expect(travellers[0]).toMatchObject({ id: "a1", name: "Ananya", age: 41, needs: "Vegetarian" });
  });

  it("splits into families and back, as G does", () => {
    const split = splitIntoFamilies(party(), "Ananya Bose");
    expect(split.families.map(({ name }) => name)).toEqual(["Bose family", "Family 2"]);
    expect(split.rooms.map(({ familyId }) => familyId)).toEqual([split.families[0].id, split.families[1].id]);
    const model = partyToModel(split);
    expect(model.families).toHaveLength(2);
    expect(model.travellers.filter(({ familyId }) => familyId === split.families[1].id)).toHaveLength(3);
    expect(model.rooms.every(({ familyId }) => !!familyId)).toBe(true);
    // Removing a family moves its rooms to the first family; the last family's removal goes back to plain travellers.
    const three = addFamily(split);
    expect(three.families).toHaveLength(3);
    expect(partySummary(three)).toBe("8 travellers · 3 families · 2 rooms");
    expect(partyErrors(three)[`family.${three.families[2].id}`]).toBe("Add a room to this family, or remove it.");
    const back = removeFamily(removeFamily(three, three.families[2].id), split.families[1].id);
    expect(back.families).toEqual([]);
    expect(partySummary(back)).toBe("8 travellers · 2 rooms");
    expect(backToOneGroup(split).rooms.every(({ familyId }) => familyId === undefined)).toBe(true);
    const named = partyErrors({ ...split, families: [split.families[0], { ...split.families[1], name: " bose family " }] });
    expect(named[`family.${split.families[1].id}`]).toBe("Give each family a different name.");
  });

  it("never changes the headcount on split, and Back to one group restores the same rooms", () => {
    const six: KParty = { families: [], rooms: [
      { id: "r1", adults: ["a1", "a2"], children: [{ id: "c1", age: 4 }] },
      { id: "r2", adults: ["a3", "a4"], children: [{ id: "c2", age: 6 }] },
    ] };
    expect(partySummary(six)).toBe("6 travellers · 2 rooms");
    const split = splitIntoFamilies(six, "Ananya Bose");
    expect(partySummary(split)).toBe("6 travellers · 2 families · 2 rooms");
    expect(partySummary(addFamily(split))).toBe("6 travellers · 3 families · 2 rooms");
    expect(backToOneGroup(split)).toEqual(six);
    expect(backToOneGroup(addFamily(split))).toEqual(six);
    // One room: the second family starts empty.
    const one = splitIntoFamilies(newParty(), "Ananya Bose");
    expect(one.rooms).toHaveLength(1);
    expect(one.rooms[0].familyId).toBe(one.families[0].id);
    // Moving rooms between families keeps every traveller.
    const moved = moveRoom(split, "r2", split.families[0].id);
    expect(moved.rooms.map(({ id, familyId }) => [id, familyId])).toEqual([["r1", split.families[0].id], ["r2", split.families[0].id]]);
    expect(partySummary(moved)).toBe("6 travellers · 2 families · 2 rooms");
    expect(backToOneGroup(moved)).toEqual(six);
  });

  it("adds a room after its family's rooms", () => {
    const split = splitIntoFamilies(party(), "Ananya Bose");
    const next = addRoom(split, split.families[0].id);
    expect(next.rooms.map(({ familyId }) => familyId === split.families[0].id)).toEqual([true, true, false]);
    expect(addRoom(newParty()).rooms).toHaveLength(2);
  });

  it("reads a saved party back as the same rooms", () => {
    const p = applyParty(newOperationalProposal(), splitIntoFamilies(party(), "Ananya Bose"));
    const back = partyFromProposal(p);
    expect(back.families.map(({ name }) => name)).toEqual(["Bose family", "Family 2"]);
    expect(back.rooms.map(({ id, adults, children }) => [id, adults.length, children.map(({ age }) => age)]))
      .toEqual([["r1", 2, [1, 4, 8]], ["r2", 3, []]]);
    expect(back.rooms.map(({ familyId }) => familyId)).toEqual(back.families.map(({ id }) => id));
    expect(p).toMatchObject({ travelers: 8, children: 2, infants: 1, rooms: 2 });
    expect(p.l?.party).toEqual({ adults: 5, children: 2, infants: 1 });
    expect(partyIssues(p, true)).toEqual([]);
  });

  it("is what Add hotel reads: rooms with each guest and their age", () => {
    const p = applyParty(newOperationalProposal(), party());
    const draft = requirementFromProposal(p, p.days[0].id);
    expect(draft.rooms.map(({ id, occupants }) => [id, occupants.map(({ category, age, bed }) => `${category}${age ?? ""}:${bed}`)])).toEqual([
      ["r1", ["adult:own", "adult:own", "infant1:shares", "child4:cnb", "child8:extra-bed"]],
      ["r2", ["adult:own", "adult:own", "adult:extra-bed"]],
    ]);
  });

  it("reads 12 and over as adults everywhere in K (the Sikkim demo's 13–16-year-olds)", () => {
    const p = withGExamples([], true).find(({ queryId }) => queryId === sikkimProposal().queryId)!;
    expect(p.l?.travellers.filter(({ category }) => category === "Child").map(({ age }) => age)).toEqual([6]);
    expect(p).toMatchObject({ travelers: 10, children: 1, infants: 0 });
    expect(p.l?.rooms.find(({ id }) => id === "g-f1-r2")?.childBeds).toEqual({});
    const draft = requirementFromProposal(p, p.days[0].id);
    expect(draft.rooms.find(({ id }) => id === "g-f1-r2")?.occupants.map(({ category }) => category)).toEqual(["adult", "adult"]);
    expect(partyIssues(p, true)).toEqual([]);
    expect(partyFromProposal(p).rooms.map(roomLine)).toEqual(["2 adults · 1 child (6)", "2 adults", "3 adults", "2 adults"]);
    // J keeps its data as it was.
    vi.stubGlobal("location", { search: "?version=u", href: "http://localhost/proposal.html?version=u" });
    expect(withGExamples([], true).find(({ queryId }) => queryId === sikkimProposal().queryId)?.children).toBe(5);
  });

  it("lets the hotel's rate card decide children's beds", () => {
    const rooms = [{ id: "r", familyId: "f", label: "Room 1", occupants: [
      { category: "adult" as const, bed: "own" as const },
      { category: "child" as const, age: 4, bed: "extra-bed" as const },
      { category: "child" as const, age: 9, bed: "cnb" as const },
    ] }];
    const card = { supplements: [
      { id: "cnb", kind: "cnb" as const, label: "CNB 0-5 YRS", appliesTo: "children" as const, bed: "no-bed" as const, amounts: [], ageBand: { minAge: 0, maxAge: 5, asWritten: "0-5" } },
      { id: "eb", kind: "extra-bed" as const, label: "EXTRA BED", appliesTo: "any" as const, bed: "extra-bed" as const, amounts: [] },
    ] };
    expect(bedsForCard(rooms, card)[0].occupants.map(({ bed }) => bed)).toEqual(["own", "cnb", "extra-bed"]);
    expect(bedsForCard(rooms, undefined)).toEqual(rooms);
  });
});

describe("V4 · K party wording", () => {
  it("uses one formatter: adults · children (ages ascending) · rooms", () => {
    expect(peopleWords(4, [6, 4])).toBe("4 adults · 2 children (4, 6)");
    expect(peopleWords(2, [null, 4])).toBe("2 adults · 2 children (4, age needed)");
    expect(peopleWords(2, [null, 4], { flagMissing: false })).toBe("2 adults · 2 children");
    expect(partyWords(party())).toBe("5 adults · 3 children (1, 4, 8) · 2 rooms");
    expect(partyWords(splitIntoFamilies(party(), "Ananya Bose"))).toBe("5 adults · 3 children (1, 4, 8) · 2 families · 2 rooms");
    expect(roomsLine(party().rooms)).toBe("5 adults · 3 children (1, 4, 8)");
  });

  it("gives the customer the same words, infants counted as children", () => {
    const p = applyParty(newOperationalProposal(), { families: [], rooms: [
      { id: "r1", adults: ["a1", "a2"], children: [{ id: "c6", age: 6 }, { id: "c1", age: 1 }] },
      { id: "r2", adults: ["a3", "a4"], children: [{ id: "c4", age: 4 }] },
    ] });
    const doc = customerDocument(p);
    expect(customerItinerary(doc, readBrandKit(), false, [], "").travellers).toBe("4 adults · 3 children (1, 4, 6)");
    expect(partyWords(partyFromProposal(p))).toBe("4 adults · 3 children (1, 4, 6) · 2 rooms");
  });
});

describe("V4 · K New proposal", () => {
  const form = (patch: Partial<KNewProposalForm> = {}): KNewProposalForm => ({
    title: "Sikkim with the Boses", customer: "Ananya Bose", email: "", countryCode: "+91", phone: "", start: "2027-03-02", days: 5,
    party: party(), owner: "Anjali Nair", route: { start: "", end: "", endsWhereStarts: false, stops: [] }, source: "blank", ...patch,
  });

  it("checks the title and every child's age", () => {
    const p = party();
    p.rooms[0].children[0].age = null;
    expect(validateKForm(form({ title: "", party: p }))).toEqual({ title: "Enter a title.", "child.c1": "Choose the child's age." });
    expect(validateKForm(form())).toEqual({});
  });

  it("creates an Advanced proposal with the assignee and the rooms", () => {
    const p = buildKProposal(newOperationalProposal(), form());
    expect(p.editMode).toBe("Advanced");
    expect(p.operations?.owner).toBe("Anjali Nair");
    expect(p).toMatchObject({ title: "Sikkim with the Boses", client: "Ananya Bose", travelers: 8, rooms: 2 });
    expect(p.l?.families).toEqual([]);
    expect(p.days).toHaveLength(5);
    expect(buildKProposal(newOperationalProposal(), form({ owner: "" })).operations?.owner).toBe("Vimal Joseph");
  });
});

describe("V4 · K customer room types", () => {
  const hotels = hotelDirectory(gRateCards(), { vendors: [], suppliers: [], links: [] } as never);
  const woodberry = hotels.find(({ name }) => name === "Woodberry Hotel & Spa")!;

  it("names each room's own type and joins them only on the stay", () => {
    const p: OperationalProposal = sikkimProposal();
    const pick = { hotel: woodberry, dayId: p.days[0].id, nights: 2, roomTypeName: "", mealPlan: "CPAI" as const, optionIds: [] };
    // Pick the cheapest room type for every room: rooms it doesn't fit fall back to another type.
    const types = woodberry.card!.roomTypes;
    const split = types.map(({ id }) => quoteHotel(p, { ...pick, roomTypeId: id })!).find((offer) => offerRoomTypes(offer).length > 1);
    expect(split, "a Woodberry room type that splits the Sikkim rooms").toBeDefined();
    const roomTypeId = split!.roomAssignments[0].roomTypeId!;
    const { proposal, serviceId } = addJHotel(p, { ...pick, roomTypeId });
    const label = stayRoomTypeLabel(proposal, serviceId)!;
    expect(label).toContain(" + ");
    const stay = staysFor(proposal).find(({ id }) => id === serviceId)!;
    expect(stay.roomType).toBe(label);
    const lines = stay.roomsByFamily!.flatMap(({ rooms }) => rooms.map(({ type }) => type));
    const own = roomsDraft(proposal, pick).rooms.map(({ id }) => roomTypeAt(proposal, serviceId, id));
    expect(lines.sort()).toEqual(own.map(String).sort());
    expect(lines.every((type) => !type.includes(" + ") && !type.includes(", "))).toBe(true);
    expect(new Set(lines).size).toBeGreaterThan(1);
  });

  it("shows each child's bed from the rate card and prices the party's rooms in Add hotel", () => {
    const p = applyParty(newOperationalProposal(), party());
    const alpine = hotels.find(({ card }) => card?.supplements.some(({ kind }) => kind === "cnb"))!;
    const draft = roomsDraft(p, { hotel: alpine, dayId: p.days[0].id, nights: 2, mealPlan: "CPAI" });
    const lines = childBedLines(draft.rooms, true);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Child 1 · shares a bed (rate card)");
    expect(lines.every((line) => /^Child \d+ · (own bed|extra bed|no bed|shares a bed) \(rate card\)$/.test(line))).toBe(true);
    expect(childBedLines(draft.rooms, false)[0]).toContain("(default)");
    expect(draft.rooms[1].occupants.map(({ bed }) => bed)).toEqual(["own", "own", "extra-bed"]);
    // A day's older saved requirement never hides the party in K.
    const withSaved = { ...p, stayRequirements: [{ ...requirementFromProposal(p, p.days[0].id), rooms: [] }] };
    expect(roomsDraft(withSaved, { hotel: alpine, dayId: p.days[0].id, nights: 2, mealPlan: "CPAI" }).rooms).toHaveLength(2);
  });

  it("leaves V4 · J's stays as they were", () => {
    vi.stubGlobal("location", { search: "?version=u", href: "http://localhost/proposal.html?version=u" });
    const p: OperationalProposal = sikkimProposal();
    const pick = { hotel: woodberry, dayId: p.days[0].id, nights: 2, roomTypeName: "", mealPlan: "CPAI" as const, optionIds: [] };
    const { proposal, serviceId } = addJHotel(p, pick);
    const stay = staysFor(proposal).find(({ id }) => id === serviceId)!;
    expect(stay.roomType).toBe(proposal.days[0].services.find(({ id }) => id === serviceId)!.customerStay!.roomType);
  });
});
