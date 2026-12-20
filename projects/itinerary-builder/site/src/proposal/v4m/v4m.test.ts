import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlannerDay } from "../direction-model";
import type { Service } from "../model";
import { bVersion, isVariantK, isVariantL, isVariantM } from "../variant";
import { staysByNight } from "../v4j/j-model";
import { lRajasthanProposal } from "../v4l/demo";
import { isMExample, mRajasthanProposal } from "./demo";
import { ratingDots } from "./m-rating.gap";
import { dayPhotos, dayTimeline, filterTimeline, flightPhoto, heroCaption, kindOfService } from "./m-timeline-model";
import { editLabel, entryOf, flightChoiceOf, replaceEntry, replaceFlight } from "./m-edit-model";
import { recordStep, redoStep, undoStep } from "./m-history";
import { flightService } from "../v4l/l-flight-panel";
import { applyLParty, lPartyFromProposal, splitFamilies, unplanRooms } from "../v4l/l-travellers-model";
import { stayRequirement } from "./m-requirement";
import { detailOf, rowControlSelector, viewable } from "./m-detail-model";
import { stayContact } from "./m-stay-contacts";
import { addEntry, replaceDay } from "../v4l/l-day-model";
import { planEntries } from "../v4h/day-plan";
import { commercialSummary, setCommercialManual } from "../v4o/commercial";
import { staffQuoteDraft, staffQuoteIssue, staffQuoteValue } from "../route-first/staff-quote";

beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=x", href: "http://localhost/proposal.html?version=x" });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key) });
});

const service = (id: string, type: string, time = ""): Service => ({
  id, type, title: id, description: "", time, price: 0, cost: 0, image: "", layout: "text", internalNote: "", optional: false,
});
const day = (plan: PlannerDay["plan"], services: Service[] = []) => ({ id: "d1", plan, services });

describe("V4 · M version flag", () => {
  it("M is version x, builds on L, and L stays L", () => {
    expect(isVariantM()).toBe(true);
    expect(isVariantL()).toBe(true);
    expect(isVariantK()).toBe(true);
    expect(bVersion()).toBe("x");
    expect(isVariantM(new URLSearchParams("version=w"))).toBe(false);
    expect(bVersion(new URLSearchParams("version=w"))).toBe("w");
  });
});

describe("V4 · M timeline ordering", () => {
  it("keeps the plan's order, slots loose services in by time, then the stay, the note and the team note", () => {
    const items = dayTimeline({
      day: day([
        { id: "p1", time: "09:00", title: "Fort", description: "" },
        { id: "l-meal", time: "", title: "", description: "", serviceId: "meal" },
        { id: "p2", time: "16:00", title: "Bazaar", description: "" },
        { id: "n", time: "", title: "Wear good shoes", description: "", note: true },
      ], [service("meal", "Meal", "13:00"), service("drive", "Transfer", "11:00"), service("late", "Experience", "19:00"), service("stay", "Stay")]),
      tonight: [{ service: service("stay", "Stay"), checkIn: 0, night: 1, nights: 2 }],
      teamNote: "Driver at gate 2",
    });
    expect(items.map(({ key }) => key)).toEqual(["p1", "drive", "meal", "p2", "late", "stay-stay", "note-n", "team-d1"]);
    expect(items.map(({ kind }) => kind)).toEqual(["place", "transport", "meal", "place", "activity", "stay", "note", "team-note"]);
  });

  it("an untimed flight leads the day; other untimed services follow the plan", () => {
    const items = dayTimeline({ day: day([{ id: "p1", time: "10:00", title: "Fort", description: "" }],
      [service("extra", "Extra"), service("fly", "Flight")]) });
    expect(items.map(({ key }) => key)).toEqual(["fly", "p1", "extra"]);
  });

  it("items without a time follow every timed item, in the order they were added", () => {
    const items = dayTimeline({ day: day([
      { id: "a", time: "09:00", title: "A", description: "" },
      { id: "b", time: "", title: "B", description: "" },
      { id: "c", time: "15:00", title: "C", description: "" },
      { id: "l-tea", time: "", title: "", description: "", serviceId: "tea" },
      { id: "d", time: "", title: "D", description: "" },
    ], [service("lunch", "Meal", "12:30"), service("tea", "Meal"), service("walk", "Experience")]) });
    expect(items.map(({ key }) => key)).toEqual(["a", "lunch", "c", "b", "tea", "d", "walk"]);
  });

  it("a place added without a time lands after the day's timed items (the critic's Amber Fort case)", () => {
    const items = dayTimeline({ day: day([
      { id: "l-fly", time: "", title: "", description: "", serviceId: "fly" },
      { id: "amber", time: "", title: "Amber Fort", description: "" },
      { id: "l-pick", time: "", title: "", description: "", serviceId: "pick" },
      { id: "hawa", time: "16:00", title: "Hawa Mahal", description: "" },
    ], [service("fly", "Flight", "06:10"), service("pick", "Transfer", "11:00")]) });
    expect(items.map(({ key }) => key)).toEqual(["fly", "pick", "hawa", "amber"]);
  });

  it("skips a plan line whose service another option doesn't have, and never lists a stay twice", () => {
    const items = dayTimeline({ day: day([{ id: "x", time: "", title: "", description: "", serviceId: "gone" }], [service("s", "Stay")]) });
    expect(items).toEqual([]);
  });

  it("names the kind of every service type", () => {
    expect(["Stay", "Flight", "Transfer", "Train", "Ferry", "Meal", "Experience", "Extra"].map((type) => kindOfService({ type })))
      .toEqual(["stay", "flight", "transport", "transport", "transport", "meal", "activity", "activity"]);
  });
});

describe("Route-first place costs", () => {
  const place = { kind: "place" as const, name: "Palace courtyard", subtext: "See the carved arches.", time: "08:30", image: "/courtyard.jpg" };

  it("links new places to Costing and preserves a zero quote without adding a price to the itinerary", () => {
    const proposal = mRajasthanProposal();
    const added = addEntry(proposal.days[0], place, { costablePlace: true });
    const edited = replaceDay(proposal, added.day);
    const row = dayTimeline({ day: added.day }).find(({ key }) => key === added.serviceId);
    expect(row).toMatchObject({ kind: "place", lineId: added.lineId, service: { type: "Place", image: place.image } });
    const { optionId } = commercialSummary(edited);
    const quote = staffQuoteValue({ ...staffQuoteDraft(), amount: 0 })!;
    const priced = { ...edited, ...setCommercialManual(edited, optionId, added.serviceId!, quote) };
    expect(commercialSummary(priced).services.find(({ service }) => service.id === added.serviceId)).toMatchObject({ supplierCost: 0 });
    expect(planEntries(added.day.plan, added.day.services).filter(({ title }) => title === place.name)).toMatchObject([{ price: 0, cost: 0 }]);
  });

  it("promotes a legacy place at first edit without duplicating the line or its photo", () => {
    const proposal = mRajasthanProposal();
    const legacy = addEntry(proposal.days[0], place);
    const promoted = replaceEntry(legacy.day, { lineId: legacy.lineId }, place, { costablePlace: true });
    expect(promoted.lineId).toBe(legacy.lineId);
    expect(promoted.day.plan?.filter(({ id }) => id === legacy.lineId)).toMatchObject([{ serviceId: promoted.serviceId }]);
    expect(entryOf(promoted.day, "place", { lineId: legacy.lineId })).toMatchObject(place);
    expect(planEntries(promoted.day.plan, promoted.day.services).filter(({ title }) => title === place.name)).toHaveLength(1);
    expect(promoted.day.media?.some(({ src }) => src === place.image) ?? false).toBe(false);
  });

  it("keeps a blank quote pending, rejects negative quotes, and records foreign currency and conversion independently", () => {
    const draft = staffQuoteDraft();
    expect(staffQuoteValue(draft)).toBeNull();
    expect(staffQuoteIssue({ ...draft, amount: -5 })).toBe("Enter a supplier cost of zero or more.");
    expect(staffQuoteValue({ ...draft, amount: 12, currency: "EUR", amountInINR: 1152 })).toMatchObject({
      amount: 12, currency: "EUR", amountInINR: 1152, origin: "agency-data",
    });
  });
});

describe("V4 · M tabs filter the day-grouped timeline", () => {
  const items = dayTimeline({
    day: day([{ id: "p", time: "09:00", title: "Fort", description: "" }, { id: "n", time: "", title: "Note", description: "", note: true }],
      [service("f", "Flight", "06:00"), service("t", "Transfer", "08:00"), service("a", "Experience", "17:00"), service("m", "Meal", "20:00")]),
    tonight: [{ service: service("s", "Stay"), checkIn: 0, night: 1, nights: 1 }], teamNote: "Team",
  });
  it("Day plan shows everything; each tab shows only its kind", () => {
    expect(filterTimeline(items, "itinerary")).toHaveLength(items.length);
    expect(filterTimeline(items, "stay").map(({ kind }) => kind)).toEqual(["stay"]);
    expect(filterTimeline(items, "transport").map(({ key }) => key)).toEqual(["f", "t"]);
    expect(filterTimeline(items, "flights").map(({ key }) => key)).toEqual(["f", "t"]);
    expect(filterTimeline(items, "activities").map(({ key }) => key)).toEqual(["a"]);
    expect(filterTimeline(items, "meals").map(({ key }) => key)).toEqual(["m"]);
    expect(filterTimeline(items, "notes").map(({ kind }) => kind)).toEqual(["note", "team-note"]);
  });
  it("a filter keeps the timeline's order", () => {
    expect(filterTimeline(items, "transport").map(({ time }) => time)).toEqual(["06:00", "08:00"]);
  });
});

describe("V4 · M demo", () => {
  it("is a whole trip: flights in and out, two stays (one booked), meals, a note, M-only", () => {
    const p = mRajasthanProposal();
    expect(isMExample(p)).toBe(true);
    expect(isMExample(lRajasthanProposal())).toBe(false);
    const nights = staysByNight(p);
    expect(nights.every((stays) => stays.length === 1)).toBe(true);
    const timelines = p.days.map((d, n) => dayTimeline({ day: d, tonight: nights[n] ?? [], teamNote: p.lStaffNotes?.[d.id] }));
    expect(timelines[0][0].kind).toBe("flight");
    expect(timelines[0].at(-1)?.kind).toBe("stay");
    expect(timelines[4].map(({ kind }) => kind)).toContain("flight");
    expect(timelines.flat().filter(({ kind }) => kind === "meal")).toHaveLength(2);
    expect(timelines[1].some(({ kind }) => kind === "note")).toBe(true);
    expect(timelines[2].some(({ kind }) => kind === "team-note")).toBe(true);
    const stayIds = nights.map((stays) => stays[0].service.id);
    expect(p.lBookings?.[stayIds[0]]?.booked).toBe(true);
    expect(p.lBookings?.[stayIds[2]]?.booked).toBe(false);
  });
});

describe("V4 · M photos never repeat", () => {
  it("every day leads with its own photo, and no item shows its day's lead photo or another item's", () => {
    const p = mRajasthanProposal();
    const heroes = p.days.map(({ image }) => image);
    expect(new Set(heroes).size).toBe(heroes.length);
    const nights = staysByNight(p);
    p.days.forEach((d, n) => {
      const items = dayTimeline({ day: d, tonight: nights[n] ?? [] });
      const shown = [...dayPhotos(items, d, d.image).values()].filter(Boolean);
      expect(shown).not.toContain(d.image);
      expect(new Set(shown).size).toBe(shown.length);
    });
  });
  it("flights show the aircraft unless they carry a photo; the meals and the boat ride show their own", () => {
    const p = mRajasthanProposal();
    const nights = staysByNight(p);
    const shownOn = (n: number) => dayPhotos(dayTimeline({ day: p.days[n], tonight: nights[n] ?? [] }), p.days[n], p.days[n].image);
    expect(shownOn(0).get("m-flight-in")).toBe(flightPhoto);
    expect(shownOn(4).get("m-flight-out")).toBe(flightPhoto);
    const own = { ...flightService({ dayId: "d1", from: "A", to: "B", departs: "09:00", arrives: "10:00", flight: "X1", booking: { booked: false } }, "f1"), image: "/own.jpg" };
    expect(dayPhotos(dayTimeline({ day: day([], [own]) }), day([])).get("f1")).toBe("/own.jpg");
    const photoOf = (n: number, title: string) => p.days[n].services.find((s) => s.title === title)?.image;
    expect(photoOf(0, "Rooftop dinner facing Hawa Mahal")).toMatch(/services\/rajasthani-thali\.jpg$/);
    expect(photoOf(3, "Lakeside lunch at Ambrai Ghat")).toMatch(/services\/lakeside-lunch\.jpg$/);
    expect(photoOf(3, "Sunset boat ride on Lake Pichola")).toMatch(/services\/pichola-boat\.jpg$/);
  });
  it("a photo already used that day falls back to the kind's icon (no photo)", () => {
    const d = day([
      { id: "p1", time: "09:00", title: "Fort", description: "", image: "fort.jpg" },
      { id: "p2", time: "11:00", title: "Fort again", description: "", image: "fort.jpg" },
      { id: "p3", time: "12:00", title: "Lake", description: "", image: "lake.jpg" },
    ]);
    const photos = dayPhotos(dayTimeline({ day: d }), d, "lake.jpg");
    expect(photos.get("p1")).toBe("fort.jpg");
    expect(photos.get("p2")).toBeUndefined();
    expect(photos.get("p3")).toBeUndefined();
  });
});

describe("V4 · M lead photo caption", () => {
  const photos = [{ src: "/ghat.jpg", label: "Gangaur Ghat, Udaipur" }, { src: "/lake.jpg", label: "Udaipur City Palace from Lake Pichola" }];
  it("uses the customer page's caption, without repeating the place named above it", () => {
    expect(heroCaption("/ghat.jpg", "Udaipur", photos, "Rajasthan")).toBe("Gangaur Ghat");
    expect(heroCaption("/lake.jpg", "Udaipur", photos, "Rajasthan")).toBe("Udaipur City Palace from Lake Pichola");
  });
  it("falls back to the region's area for a photo without a caption", () => {
    expect(heroCaption("/other.jpg", "Udaipur", photos, "Rajasthan")).toBe("Rajasthan");
    expect(heroCaption(undefined, "Udaipur", photos)).toBeUndefined();
  });
});

describe("V4 · M rating dots", () => {
  it("rounds to the nearest half", () => {
    expect(ratingDots(4.6)).toEqual([1, 1, 1, 1, 0.5]);
    expect(ratingDots(4.8)).toEqual([1, 1, 1, 1, 1]);
    expect(ratingDots(3.2)).toEqual([1, 1, 1, 0, 0]);
    expect(ratingDots(0)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("V4 · M edit an item in place (designer 2026-11-28)", () => {
  const plan = (d: { plan?: { id: string }[] }) => (d.plan ?? []).map(({ id }) => id);
  const base = (): PlannerDay => ({
    ...mRajasthanProposal().days[1],
    plan: [
      { id: "a", time: "09:00", title: "Amber Fort", description: "Ramparts", image: "/img/amber.jpg" },
      { id: "b", time: "", title: "", description: "", serviceId: "lunch" },
      { id: "c", time: "15:30", title: "Jal Mahal", description: "" },
      { id: "n", time: "", title: "Comfortable shoes", description: "", note: true },
    ],
    services: [{ ...service("lunch", "Meal", "13:00"), title: "Lunch", price: 900, cost: 900, vendorName: "Cafe" }],
    media: [{ kind: "photo", src: "/img/amber.jpg", caption: "Amber Fort" }],
  });

  it("starts from what the row shows", () => {
    expect(entryOf(base(), "place", { lineId: "a" })).toMatchObject({ kind: "place", time: "09:00", name: "Amber Fort", subtext: "Ramparts", image: "/img/amber.jpg" });
    expect(entryOf(base(), "meal", { serviceId: "lunch" })).toMatchObject({ kind: "meal", time: "13:00", name: "Lunch", price: 900, vendor: "Cafe" });
  });

  it("replaces a place in place: same line id, new name, line and photo, the old photo dropped", () => {
    const { day: next, lineId } = replaceEntry(base(), { lineId: "a" }, { kind: "place", time: "09:00", name: "Nahargarh", subtext: "Sunset fort", image: "/img/nahar.jpg" });
    expect(lineId).toBe("a");
    expect(next.plan?.find(({ id }) => id === "a")).toMatchObject({ title: "Nahargarh", description: "Sunset fort", image: "/img/nahar.jpg" });
    const srcs = (next.media ?? []).map(({ src }) => src);
    expect(srcs).toContain("/img/nahar.jpg");
    expect(srcs).not.toContain("/img/amber.jpg");
  });

  it("re-sorts by the new time; an item whose time is cleared goes after the timed ones; the note stays last", () => {
    expect(plan(replaceEntry(base(), { lineId: "a" }, { kind: "place", time: "16:00", name: "Amber Fort", subtext: "", image: "/img/amber.jpg" }).day)).toEqual(["b", "c", "a", "n"]);
    expect(plan(replaceEntry(base(), { lineId: "a" }, { kind: "place", time: "", name: "Amber Fort", subtext: "", image: "/img/amber.jpg" }).day)).toEqual(["b", "c", "a", "n"]);
    expect(plan(replaceEntry(base(), { serviceId: "lunch" }, { kind: "meal", time: "08:00", name: "Lunch", subtext: "" }).day)).toEqual(["b", "a", "c", "n"]);
  });

  it("keeps a service's id and price on a hand edit, and takes the library item's on a swap", () => {
    const hand = replaceEntry(base(), { serviceId: "lunch" }, { kind: "meal", time: "13:30", name: "Thali lunch", subtext: "Veg", vendor: "Cafe" });
    const meal = hand.day.services.find(({ id }) => id === "lunch")!;
    expect(hand.serviceId).toBe("lunch");
    expect(meal).toMatchObject({ title: "Thali lunch", time: "13:30", price: 900, vendorName: "Cafe" });
    const swap = replaceEntry(base(), { serviceId: "lunch" }, { kind: "meal", time: "13:00", name: "1135 AD", subtext: "Inside Amber", price: 2400, vendor: "1135 AD", libraryId: "raj-1135" });
    expect(swap.day.services.find(({ id }) => id === "lunch")).toMatchObject({ title: "1135 AD", price: 2400, inventoryItemId: "raj-1135", vendorName: "1135 AD" });
    expect(swap.day.services).toHaveLength(1);
  });

  it("reads a flight back into its form and saves it on another day with the same id", () => {
    const p = mRajasthanProposal();
    const flight = p.days[4].services.find(({ id }) => id === "m-flight-out")!;
    const choice = flightChoiceOf(flight, p.days[4].id, p.lBookings?.[flight.id]);
    expect(choice).toMatchObject({ from: "Udaipur", to: "Bengaluru", departs: "14:05", arrives: "16:25", flight: "IndiGo 6E 6173", booking: { booked: false } });
    const next = replaceFlight(p, flight.id, { ...choice, dayId: p.days[3].id, departs: "20:10", booking: { booked: true, confirmation: "QX7" } }, flightService);
    expect(next.days[4].services.some(({ id }) => id === flight.id)).toBe(false);
    expect(next.days[4].plan?.some(({ serviceId }) => serviceId === flight.id)).toBe(false);
    const moved = next.days[3].services.find(({ id }) => id === flight.id)!;
    expect(moved).toMatchObject({ time: "20:10", title: "Udaipur → Bengaluru" });
    expect(next.days[3].plan?.filter(({ serviceId }) => serviceId === flight.id)).toHaveLength(1);
    expect(next.lBookings?.[flight.id]).toEqual({ booked: true, confirmation: "QX7" });
  });

  it("labels Edit by kind", () => {
    expect([editLabel.place, editLabel.activity, editLabel.meal, editLabel.stay, editLabel.flight, editLabel.transport, editLabel.note])
      .toEqual(["Edit place", "Edit activity", "Edit meal", "Edit stay", "Edit flight", "Edit transfer", "Edit note"]);
  });
});

describe("V4 · M undo / redo (designer 2026-11-28)", () => {
  it("undoes and redoes edits in order, and a new edit clears redo", () => {
    const a = mRajasthanProposal();
    const b = { ...a, title: "B" };
    const c = { ...a, title: "C" };
    let stacks = recordStep({ past: [], future: [] }, a); // a → b
    stacks = recordStep(stacks, b); // b → c
    const u1 = undoStep(stacks, c);
    expect(u1.restore?.title).toBe("B");
    const u2 = undoStep(u1.stacks, b);
    expect(u2.restore).toBe(a);
    expect(undoStep(u2.stacks, a).restore).toBeUndefined();
    const r1 = redoStep(u2.stacks, a);
    expect(r1.restore?.title).toBe("B");
    expect(recordStep(r1.stacks, b).future).toEqual([]);
  });
});

describe("V4 · M stay requirement (designer 2026-11-28)", () => {
  const value = (lines: ReturnType<typeof stayRequirement>, label: string) => lines.find((line) => line.label === label);
  it("reads the stay's dates, place, travellers, rooms, meal plan and services from the proposal", () => {
    const p = mRajasthanProposal();
    const lines = stayRequirement(p, { dayId: p.days[0].id, nights: 2, mealPlan: "CPAI", roomTypeName: " Deluxe Room " });
    expect(lines.map(({ label }) => label)).toEqual(["Dates", "Location", "Travellers", "Rooms", "Room type", "Meal plan", "Services"]);
    expect(value(lines, "Dates")?.value).toBe("Sat 6 Feb → Mon 8 Feb · 2 nights");
    expect(value(lines, "Location")?.value).toBe("Jaipur, Rajasthan, India");
    expect(value(lines, "Travellers")?.value).toBe("3 adults · 1 child (7)");
    expect(value(lines, "Rooms")?.value).toBe("2 rooms");
    expect(value(lines, "Rooms")?.more).toHaveLength(2);
    expect(value(lines, "Room type")?.value).toBe("Deluxe Room");
    expect(value(lines, "Meal plan")?.value).toBe("Breakfast");
    expect(value(lines, "Services")?.value).toBe("Hotels, Transfers, Activities");
  });
  it("says rooms are not decided and suggests a count; lists families when the party is split; adds preferences", () => {
    const base = mRajasthanProposal();
    const party = splitFamilies(unplanRooms(lPartyFromProposal(base)), "Mehta");
    const applied = applyLParty(base, party);
    const p = { ...applied, l: { ...applied.l!, preferences: "Ground-floor room for Grandpa" } };
    const lines = stayRequirement(p, { dayId: p.days[2].id, nights: 1 });
    expect(value(lines, "Rooms")?.value).toBe("Not decided · suggested 2 rooms");
    expect(value(lines, "Families")?.more).toHaveLength(2);
    expect(value(lines, "Meal plan")).toBeUndefined();
    expect(value(lines, "Preferences")?.value).toBe("Ground-floor room for Grandpa");
    expect(value(lines, "Dates")?.value).toContain("1 night");
  });
  it("gives listed hotels a contact and hand-added ones none", () => {
    expect(stayContact({ key: "ls:ghatside", reviews: 1, custom: false }).phones).toHaveLength(1);
    expect(stayContact({ key: "ls:unknown", reviews: 860 }).phones[0]).toMatch(/0860$/);
    expect(stayContact({ key: "ls:own:x", reviews: 0, custom: true }).phones).toEqual([]);
  });
});

describe("V4 · M detail view routing (designer 2026-11-28)", () => {
  const p = mRajasthanProposal();
  const allServices = p.days.flatMap((d, n) => d.services.map((s) => ({ s, d, n })));
  it("opens stays, places, activities, meals, flights and transfers; never notes", () => {
    expect(["place", "activity", "stay", "meal", "flight", "transport"].every((kind) => viewable(kind as never))).toBe(true);
    expect(viewable("note")).toBe(false);
    expect(viewable("team-note")).toBe(false);
    expect(detailOf(p, { kind: "note", target: {}, dayId: p.days[0].id })).toBeUndefined();
  });
  it("shows a stay with its check-in day, nights, booking and hotel for Contact and Requirement", () => {
    const { s, d } = allServices.find(({ s }) => s.type === "Stay")!;
    const detail = detailOf(p, { kind: "stay", target: { serviceId: s.id }, dayId: d.id })!;
    expect(detail.title).toBe("Pink Courtyard Haveli");
    expect(detail.dayLine).toBe("Day 1 · Sat 6 Feb · Jaipur");
    expect(detail.booking).toEqual({ booked: true, confirmation: "RJ-48213" });
    expect(detail.stay).toMatchObject({ dayId: p.days[0].id, nights: 2, roomTypeName: "Deluxe Room", serviceId: s.id });
    expect(detail.stay?.stay.key).toBe("ls:pink-courtyard");
    expect(detail.photo).toBeTruthy();
  });
  it("shows a place with its line, time and location, and a flight with its route and times", () => {
    const line = p.days[0].plan!.find(({ title }) => title === "Hawa Mahal")!;
    const place = detailOf(p, { kind: "place", target: { lineId: line.id }, dayId: p.days[0].id, photo: "x.jpg" })!;
    expect(place.photo).toBe("x.jpg");
    expect(place.facts.find(({ label }) => label === "Location")?.value).toBe("Jaipur, Rajasthan, India");
    const flight = detailOf(p, { kind: "flight", target: { serviceId: "m-flight-in" }, dayId: p.days[0].id })!;
    expect(flight.facts.map(({ label, value }) => `${label} ${value}`)).toEqual(["From Bengaluru", "To Jaipur", "Departs 06:10", "Lands 08:50", "Flight IndiGo 6E 2131"]);
    expect(flight.booking?.booked).toBe(true);
  });
  it("finds nothing for a row that is gone, and ignores clicks on the row's own controls", () => {
    expect(detailOf(p, { kind: "meal", target: { serviceId: "missing" }, dayId: p.days[0].id })).toBeUndefined();
    expect(rowControlSelector).toContain("button");
    expect(rowControlSelector).toContain(".mt-more");
    expect(rowControlSelector).toContain(".mt-staff");
  });
});
