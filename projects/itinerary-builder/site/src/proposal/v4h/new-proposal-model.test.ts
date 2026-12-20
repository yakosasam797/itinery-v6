import { describe, expect, it } from "vitest";
import { newOperationalProposal } from "../l-model";
import { isOperationalProposal } from "../operations-model";
import { requirementFromProposal, requirementSummary, roomSummary } from "../v4g-ui/requirement";
import {
  buildProposal, daysFromRoute, daysMismatch, familiesToParty, familyNameFor, lengthLabel, partySummary, routeDestination,
  routeDays, routeSummary, splitRooms, validateForm, type FamilyDraft, type NewProposalForm, type RouteDraft,
} from "./new-proposal-model";

const southIndia: RouteDraft = {
  start: "Bengaluru", end: "", endsWhereStarts: true,
  stops: [{ id: "s1", place: "Mysore", nights: 2 }, { id: "s2", place: "Ooty", nights: 2 }, { id: "s3", place: "Kochi", nights: 3 }],
};

function families(): FamilyDraft[] {
  const one: FamilyDraft = {
    id: "f1", name: "Bose family", named: true, adults: 2,
    children: [{ id: "c6", age: 6, bed: "own" }, { id: "c13", age: 13, bed: "own" }], infants: [], rooms: [],
  };
  const two: FamilyDraft = {
    id: "f2", name: "Rao family", named: true, adults: 3,
    children: [{ id: "c15", age: 15, bed: "own" }], infants: [{ id: "i1", age: 1, bed: "shares" }], rooms: [],
  };
  // Family 1: room 1 = 2 adults + child 6 on CNB; room 2 = child 13 … needs an adult, so 13 shares room 1 on an extra bed.
  const a = splitRooms(one, 1);
  a.children = [{ ...a.children[0], bed: "cnb" }, { ...a.children[1], bed: "extra-bed" }];
  // Family 2: room 1 = 2 adults + infant (shares), room 2 = 1 adult + child 15 (own bed).
  const b = splitRooms(two, 2);
  b.rooms = [{ ...b.rooms[0], adults: 2 }, { ...b.rooms[1], adults: 1 }];
  b.children = [{ ...b.children[0], roomId: b.rooms[1].id }];
  b.infants = [{ ...b.infants[0], roomId: b.rooms[0].id }];
  return [a, b];
}

const form = (patch: Partial<NewProposalForm> = {}): NewProposalForm => ({
  title: "South India family loop", customer: "Ananya Bose", email: "", countryCode: "+91", phone: "",
  start: "2027-01-10", days: null, families: families(), route: southIndia, editMode: "Advanced", source: "blank", ...patch,
});

describe("route → days", () => {
  it("makes one day per night plus the departure day, with places and travel titles", () => {
    const days = daysFromRoute(southIndia);
    expect(days.map(({ location }) => location)).toEqual(["Mysore", "Mysore", "Ooty", "Ooty", "Kochi", "Kochi", "Kochi", "Bengaluru"]);
    expect(days.map(({ title }) => title)).toEqual([
      "Bengaluru → Mysore", "Mysore", "Mysore → Ooty", "Ooty", "Ooty → Kochi", "Kochi", "Kochi", "Kochi → Bengaluru",
    ]);
    expect(routeDays(southIndia)).toBe(8);
    expect(lengthLabel(7)).toBe("7 nights · 8 days");
    expect(routeSummary(southIndia)).toBe("Bengaluru → Mysore 2N → Ooty 2N → Kochi 3N → Bengaluru");
    expect(routeDestination(southIndia)).toBe("Mysore → Ooty → Kochi");
  });

  it("handles a single destination with no start or end point", () => {
    const goa: RouteDraft = { start: "", end: "", endsWhereStarts: false, stops: [{ id: "g", place: "Goa", nights: 4 }] };
    expect(daysFromRoute(goa).map(({ location }) => location)).toEqual(["Goa", "Goa", "Goa", "Goa", "Goa"]);
    expect(routeSummary(goa)).toBe("Goa 4N");
  });

  it("keeps a package's day content by position and only changes the place", () => {
    const base = daysFromRoute(southIndia).map((day) => ({ ...day, title: "", description: "Old story" }));
    const days = daysFromRoute({ ...southIndia, stops: [{ id: "x", place: "Coorg", nights: 7 }] }, base);
    expect(days[0].description).toBe("Old story");
    expect(days[0].location).toBe("Coorg");
    expect(days[0].title).toBe("Bengaluru → Coorg");
  });

  it("warns when hand-set days disagree with the route", () => {
    expect(daysMismatch({ days: 5, route: southIndia })).toMatch(/route makes 8 days/);
    expect(daysMismatch({ days: 8, route: southIndia })).toBeUndefined();
    expect(daysMismatch({ days: null, route: southIndia })).toBeUndefined();
  });
});

describe("families and rooms → proposal model", () => {
  it("names the first family after the customer", () => {
    expect(familyNameFor("Rahul Mehta")).toBe("Mehta family");
    expect(familyNameFor("")).toBe("Family 1");
    expect(familyNameFor("Rahul Mehta", 1)).toBe("Family 2");
  });

  it("writes nameless travellers, families and rooms with each guest's bed", () => {
    const party = familiesToParty(families());
    expect(party.families).toEqual([{ id: "f1", name: "Bose family" }, { id: "f2", name: "Rao family" }]);
    expect(party.travellers).toHaveLength(9);
    expect(party.travellers.every(({ name }) => name === "")).toBe(true);
    expect(party.rooms).toHaveLength(3);
    const [bose, rao1, rao2] = party.rooms;
    expect(bose.travellerIds).toEqual(["f1-adult-1", "f1-adult-2", "c6", "c13"]);
    expect(bose.beds).toMatchObject({ c6: "cnb", c13: "extra-bed" });
    expect(bose.childBeds).toEqual({ c6: "Without bed", c13: "With bed" });
    expect(rao1.travellerIds).toEqual(["f2-adult-1", "f2-adult-2", "i1"]);
    expect(rao2.travellerIds).toEqual(["f2-adult-3", "c15"]);
    expect(partySummary(families())).toBe("9 travellers · 2 families · 3 rooms");
  });

  it("gives an unsplit family one room", () => {
    const party = familiesToParty([{ id: "f", name: "Shah family", named: false, adults: 2, children: [], infants: [], rooms: [] }]);
    expect(party.rooms).toHaveLength(1);
    expect(party.rooms[0].travellerIds).toHaveLength(2);
  });

  it("builds a valid proposal that Find a stay reads with the same families, rooms and beds", () => {
    const p = buildProposal(newOperationalProposal(), form());
    expect(isOperationalProposal(p)).toBe(true);
    expect(p.travelers).toBe(9);
    expect(p.children).toBe(3);
    expect(p.infants).toBe(1);
    expect(p.rooms).toBe(3);
    expect(p.days).toHaveLength(8);
    expect(p.destination).toBe("Mysore → Ooty → Kochi");
    expect(p.route?.endCity).toBe("Bengaluru");
    const ooty = p.days[2];
    const requirement = requirementFromProposal(p, ooty.id);
    expect(requirement.destination).toBe("Ooty");
    expect(requirement.nights).toBe(2);
    expect(requirement.families.map(({ name }) => name)).toEqual(["Bose family", "Rao family"]);
    expect(requirementSummary(requirement)).toBe("9 travellers · 2 families · 3 rooms");
    expect(roomSummary(requirement.rooms[0])).toBe("2 adults + 1 child (6, CNB) + 1 traveller 12+ (13, extra bed)");
    expect(requirementFromProposal(p, p.days[4].id).nights).toBe(3);
  });

  it("keeps the customer's contact staff-side", () => {
    const p = buildProposal(newOperationalProposal(), form({ email: "ananya@example.com", phone: "98450 12345" }));
    expect(p.l?.customerContact).toEqual({ email: "ananya@example.com", phone: "+91 98450 12345" });
  });
});

describe("validation", () => {
  it("passes the South India example", () => {
    expect(validateForm(form())).toEqual({});
  });

  it("requires a title, an adult, children's ages and a place and nights per stop", () => {
    const fams = families();
    fams[0].adults = 0;
    fams[0].rooms = [];
    fams[1].adults = 0;
    fams[1].rooms = [];
    fams[1].children = [{ id: "c", age: null, bed: "own" }];
    fams[1].infants = [{ id: "i", age: 3, bed: "shares" }];
    const errors = validateForm(form({
      title: " ", families: fams,
      route: { ...southIndia, stops: [{ id: "a", place: "", nights: 0 }] },
    }));
    expect(errors.title).toBe("Enter a title.");
    expect(errors.party).toBe("Add at least one adult.");
    expect(errors["family.f2.child.c"]).toBe("Enter the child's age.");
    expect(errors["family.f2.infant.i"]).toBe("Infants are 0 or 1.");
    expect(errors["stop.a.place"]).toBe("Enter a city or place.");
    expect(errors["stop.a.nights"]).toBe("At least 1 night.");
  });

  it("checks rooms: every adult placed and an adult in each room", () => {
    const fams = families();
    fams[1].rooms = [{ ...fams[1].rooms[0], adults: 3 }, { ...fams[1].rooms[1], adults: 0 }];
    const errors = validateForm(form({ families: fams }));
    expect(errors["family.f2.rooms"]).toBeUndefined();
    expect(errors[`family.f2.room.${fams[1].rooms[1].id}`]).toBe("Room 2 needs an adult.");
    fams[1].rooms[0].adults = 1;
    expect(validateForm(form({ families: fams }))["family.f2.rooms"]).toBe("Place all 3 adults in rooms (1 placed).");
  });

  it("does not need start or end points, and checks the start source", () => {
    expect(validateForm(form({ route: { start: "", end: "", endsWhereStarts: false, stops: [{ id: "g", place: "Goa", nights: 4 }] } }))).toEqual({});
    expect(validateForm(form({ source: "package" })).source).toBe("Choose a package.");
  });
});
