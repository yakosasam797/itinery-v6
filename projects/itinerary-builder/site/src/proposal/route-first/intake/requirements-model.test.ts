import { afterEach, describe, expect, it, vi } from "vitest";
import { servicesForTier, tiersOf } from "../../v4b/tiers-model";
import { roomPlanOf } from "../../v4e/rooms-model";
import { commercialSummary } from "../../v4o/commercial";
import { costingStayCoverageIssues } from "../../v4r/stay-costing-rooming-model";
import { withAcrossRajasthanFamilyTrip } from "../across-rajasthan-example";
import { setProposalFamilies } from "./intake-model";
import { applyTripRequirements, tripRequirementsDraft } from "./requirements-model";

function sample() {
  vi.stubGlobal("location", { search: "?version=ah&journeyLayout=editable-worksheet" });
  return withAcrossRajasthanFamilyTrip([])[0];
}

describe("V5 trip requirements", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps priced room and traveller identities when a family or the lead contact is renamed", () => {
    const original = sample();
    const initial = tripRequirementsDraft(original);
    const request = setProposalFamilies({ ...initial.request, phone: "" }, initial.request.families!.map((family, index) =>
      index === 0 ? { ...family, name: "Mehta family" } : family));
    const saved = applyTripRequirements(original, initial, { ...initial, request });
    expect(saved.l?.families?.[0]).toMatchObject({ id: "maya", name: "Mehta family" });
    expect(saved.l?.customerContact?.phone).toBe("");
    expect(saved.l?.travellers).toBe(original.l?.travellers);
    expect(saved.l?.rooms).toBe(original.l?.rooms);
    expect(saved.days).toBe(original.days);
    expect(saved.operations?.rateQuotes).toBe(original.operations?.rateQuotes);
    expect(commercialSummary(saved, tiersOf(saved)[0].id).sellingTotal).toBe(commercialSummary(original, tiersOf(original)[0].id).sellingTotal);
  });

  it("moves a child's saved identity and flags hotel rooms that need review after a family change", () => {
    const original = sample();
    const initial = tripRequirementsDraft(original);
    const [maya, arjun] = initial.request.families!;
    const request = setProposalFamilies(initial.request, [
      { ...maya, childAges: maya.childAges.filter((age) => age !== "4"), childrenWithoutBed: "0" },
      { ...arjun, childAges: [...arjun.childAges, "4"], childrenWithoutBed: "1" },
    ]);
    const saved = applyTripRequirements(original, initial, { ...initial, request });
    const oldChild = original.l!.travellers.find(({ age }) => age === 4)!;
    const newChild = saved.l!.travellers.find(({ id }) => id === oldChild.id)!;
    expect(newChild).toEqual({ ...oldChild, familyId: arjun.id });
    expect(saved.l?.rooms.find(({ travellerIds }) => travellerIds.includes(newChild.id))?.beds?.[newChild.id]).toBe("cnb");
    const option = tiersOf(saved)[0];
    const stay = servicesForTier(saved, option.id).find(({ id }) => id === "jaipur-stay")!;
    expect(roomPlanOf(saved, stay)).toEqual(roomPlanOf(original, stay));
    expect(costingStayCoverageIssues(saved, option.id)).toContain(`${stay.title} · Review Room assignments. Keep the travellers in each room in the same family.`);
  });

  it("removes a departed traveller from the relevant stay rooms and service participants", () => {
    const original = sample();
    const initial = tripRequirementsDraft(original);
    const [maya, arjun] = initial.request.families!;
    const request = setProposalFamilies(initial.request, [
      { ...maya, childAges: maya.childAges.filter((age) => age !== "4"), childrenWithoutBed: "0" },
      arjun,
    ]);
    const saved = applyTripRequirements(original, initial, { ...initial, request });
    const child = original.l!.travellers.find(({ age }) => age === 4)!;
    expect(saved.l?.travellers.some(({ id }) => id === child.id)).toBe(false);
    expect(saved.childAges).not.toContain(4);
    expect(saved.days.map(({ id }) => id)).toEqual(original.days.map(({ id }) => id));
    const stay = saved.days.flatMap(({ services }) => services).find(({ id }) => id === "jaipur-stay")!;
    expect(roomPlanOf(saved, stay)?.flatMap(({ travellerIds }) => travellerIds)).not.toContain(child.id);
    expect(Object.values(saved.l!.selections).flatMap(({ participantIds }) => participantIds)).not.toContain(child.id);
  });

  it("moves the selected child when siblings share an age", () => {
    const original = sample();
    original.l!.travellers = original.l!.travellers.map((person) => person.id === "edge-isha" ? { ...person, age: 4 } : person);
    const initial = tripRequirementsDraft(original);
    const [maya, arjun] = initial.request.families!;
    const selected = maya.childIds!.indexOf("edge-tara");
    const request = setProposalFamilies(initial.request, [
      { ...maya, childAges: maya.childAges.filter((_, index) => index !== selected),
        childIds: maya.childIds!.filter((_, index) => index !== selected), childrenWithoutBed: "0" },
      { ...arjun, childAges: [...arjun.childAges, "4"], childIds: [...arjun.childIds!, "edge-tara"], childrenWithoutBed: "1" },
    ]);
    const saved = applyTripRequirements(original, initial, { ...initial, request });
    expect(saved.l!.travellers.find(({ id }) => id === "edge-tara")?.familyId).toBe(arjun.id);
    expect(saved.l!.travellers.find(({ id }) => id === "edge-isha")?.familyId).toBe(maya.id);
  });

  it("preserves the requested headcount on contact edits to a legacy draft without traveller records", () => {
    const original = sample();
    const legacy = { ...original, l: undefined, travelers: 4, children: 1, infants: 1, childAges: [8], rooms: 2 };
    const initial = tripRequirementsDraft(legacy);
    const expected = { adults: "2", children: "1", infants: "1", childAges: ["8"], rooms: "2" };
    expect(initial.request).toMatchObject(expected);
    const saved = applyTripRequirements(legacy, initial, { ...initial, request: { ...initial.request, email: "mehta@example.test" } });
    expect(tripRequirementsDraft(saved).request).toMatchObject({ ...expected, email: "mehta@example.test" });
  });
});
