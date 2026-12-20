import { beforeAll, describe, expect, it } from "vitest";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { sikkimProposal } from "../v4g-ui/demo-proposals";
import {
  dayGaps, dayMarks, endPlace, legsWithoutTransport, nightGroups, nightsLabel, nightsWithoutStay, partyLine, ranges,
  routeStops, sectionIssues, staysByNight, transportLegs,
} from "./j-model";

const service = (id: string, type: string, extra: Partial<Service> = {}): Service => ({
  id, type, title: id, description: "", time: "", price: 0, cost: 0, image: "", layout: "text", internalNote: "", optional: false, ...extra,
});

/** Sikkim demo (Gangtok 2 nights, Pelling 1, Darjeeling 2) with a two-night Gangtok stay on day 1. */
function withGangtokStay(): OperationalProposal {
  const p = sikkimProposal();
  const stay = service("stay-gangtok", "Stay");
  return {
    ...p,
    days: p.days.map((day, index) => index === 0 ? { ...day, services: [stay] } : day),
    l: { ...p.l!, selections: { ...p.l!.selections, [stay.id]: { tierId: "", startDay: 1, endDay: 3, participantIds: [], vehicles: 1, bags: 0, handBags: 0 } } },
  };
}

// Rates read the sample inventory from storage; the node test project has none.
beforeAll(() => {
  const store = new Map<string, string>();
  globalThis.localStorage ??= {
    getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key), clear: () => store.clear(), key: () => null, length: 0,
  } as Storage;
});

describe("V4 · J builder model", () => {
  it("reads where a day ends", () => {
    expect(endPlace("Gangtok → Pelling")).toBe("Pelling");
    expect(endPlace(" Gangtok ")).toBe("Gangtok");
  });

  it("groups nights by place, in the customer page's order", () => {
    const p = sikkimProposal();
    expect(nightGroups(p).map(({ place, from, to }) => `${place} ${nightsLabel(from, to)}`))
      .toEqual(["Gangtok Nights 1–2", "Pelling Night 3", "Darjeeling Nights 4–5"]);
    expect(routeStops(p).map(({ place, nights }) => `${place} ${nights}`)).toEqual(["Gangtok 2", "Pelling 1", "Darjeeling 2", "Bagdogra 0"]);
  });

  it("finds every night a stay covers and the nights still without one", () => {
    const p = withGangtokStay();
    const nights = staysByNight(p);
    expect(nights.map((stays) => stays.map(({ night, nights: count }) => `${night}/${count}`).join())).toEqual(["1/2", "2/2", "", "", ""]);
    expect(nightsWithoutStay(p, p)).toEqual([3, 4, 5]);
    expect(ranges([5, 1, 2, 4])).toEqual([{ from: 1, to: 2 }, { from: 4, to: 5 }]);
  });

  it("lists the moves between places and which have no transport", () => {
    const p = sikkimProposal();
    expect(transportLegs(p).map(({ dayIndex, from, to }) => `Day ${dayIndex + 1} ${from} → ${to}`))
      .toEqual(["Day 3 Gangtok → Pelling", "Day 4 Pelling → Darjeeling", "Day 6 Darjeeling → Bagdogra"]);
    const booked = { ...p, days: p.days.map((day, index) => index === 2 ? { ...day, services: [service("car", "Transfer")] } : day) };
    expect(legsWithoutTransport(booked, booked).map(({ dayIndex }) => dayIndex)).toEqual([3, 5]);
  });

  it("marks each day's stay, transport and plan for the rail", () => {
    const p = withGangtokStay();
    const marks = dayMarks(p, p);
    expect(marks[0]).toEqual({ stay: "done", transport: "none", plan: "done" });
    expect(marks[2]).toEqual({ stay: "missing", transport: "missing", plan: "done" });
    expect(marks.at(-1)?.stay).toBe("none");
  });

  it("says what each section still misses", () => {
    const p = withGangtokStay();
    const issues = sectionIssues(p, p, { title: "Sikkim & Darjeeling", intro: "" });
    expect(issues.stays?.label).toBe("3 nights without a stay");
    expect(issues.transport?.label).toBe("3 moves without transport");
    expect(issues.trip?.label).toBe("Add an intro");
    expect(issues.days).toBeUndefined();
    expect(dayGaps({ ...p.days[1], title: "", description: "", plan: [] })).toEqual(["a title", "an intro or plan"]);
  });

  it("writes the party line staff read in the header", () => {
    expect(partyLine(sikkimProposal(), 2)).toBe("10 travellers · 2 families · 4 rooms");
  });
});

describe("V4 · J day drafts", () => {
  it("keeps stays added elsewhere and the stored place while a day is being edited", async () => {
    const { applyDraft } = await import("./j-model");
    const p = withGangtokStay();
    const stored = p.days[0];
    const activity = service("walk", "Experience");
    const edited = { ...stored, title: "Arrive slowly", location: " ", services: [activity] };
    const merged = applyDraft(stored, edited, new Set());
    expect(merged.title).toBe("Arrive slowly");
    expect(merged.location).toBe("Gangtok");
    expect(merged.services.map(({ id }) => id)).toEqual(["stay-gangtok", "walk"]);
    // An activity the editor removed is dropped; one added elsewhere since it opened is kept.
    const withTwo = { ...stored, services: [...stored.services, activity, service("tea", "Experience")] };
    expect(applyDraft(withTwo, { ...withTwo, services: [] }, new Set(["walk"])).services.map(({ id }) => id)).toEqual(["stay-gangtok", "tea"]);
  });
});
