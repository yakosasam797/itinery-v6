import { describe, expect, it } from "vitest";
import type { PlannerDay } from "../direction-model";
import type { Service } from "../model";
import { dayDraftFrom, dayFromDraft, nightRanges, normaliseTime, parsePlanText, planEntries, publicPlan } from "./day-plan";

const ids = () => { let n = 0; return () => `p${++n}`; };
const service = (id: string, type: string, title: string, time = ""): Service => ({
  id, type, title, time, description: `${title} description`, price: 0, cost: 0, image: "", layout: "text", internalNote: "", optional: false,
});
const day = (patch: Partial<PlannerDay> = {}): PlannerDay => ({ id: "d1", title: "First light", location: "Jaipur", description: "", services: [], ...patch });

describe("V4 · H day plan", () => {
  it("splits the live builder's free text into an intro and timed plan lines", () => {
    const parsed = parsePlanText("Arrive and settle in.\n\n16:00\nHawa Mahal and Bapu Bazaar\nSee the Palace of Winds from the street,\nthen browse the textile shops.\n7.30 pm — Dinner at Chokhi Dhani", ids());
    expect(parsed.parsed).toBe(true);
    expect(parsed.intro).toBe("Arrive and settle in.");
    expect(parsed.items).toEqual([
      { id: "p1", time: "16:00", title: "Hawa Mahal and Bapu Bazaar", description: "See the Palace of Winds from the street, then browse the textile shops." },
      { id: "p2", time: "19:30", title: "Dinner at Chokhi Dhani", description: "" },
    ]);
  });

  it("keeps text it cannot parse untouched as the intro", () => {
    const text = "A day trip to the glacial lake at 12,400 ft.";
    expect(parsePlanText(text)).toEqual({ intro: text, items: [], parsed: false });
    expect(normaliseTime("25", "00")).toBe("");
    expect(normaliseTime("12", "15", "am")).toBe("00:15");
  });

  it("opens a day with its activities as plan lines and saves back to the template fields", () => {
    const tour = service("s1", "Experience", "Amber Fort tour", "09:00");
    const stay = service("s2", "Stay", "Samode Haveli");
    const draft = dayDraftFrom(day({ description: "16:00 Bazaar walk", image: "https://img.example/a.jpg",
      media: [{ kind: "photo", src: "https://img.example/b.jpg" }], services: [tour, stay] }), ids());
    expect(draft.migrated).toBe(true);
    expect(draft.plan.map(({ title, serviceId }) => serviceId ?? title)).toEqual(["Bazaar walk", "s1"]);
    expect(draft.photos.map(({ src }) => src)).toEqual(["https://img.example/a.jpg", "https://img.example/b.jpg"]);

    const saved = dayFromDraft(day({ services: [tour, stay] }), { ...draft, intro: "Pink City", photos: [...draft.photos].reverse() });
    expect(saved.description).toBe("Pink City");
    expect(saved.image).toBe("https://img.example/b.jpg");
    expect(saved.media).toEqual([{ kind: "photo", src: "https://img.example/a.jpg" }]);
    expect(saved.plan).toEqual([
      { id: "p1", time: "16:00", title: "Bazaar walk", description: "" },
      { id: "p2", time: "", title: "", description: "", serviceId: "s1" },
    ]);
  });

  it("orders the customer plan by the lines and never drops an unlisted service", () => {
    const tour = service("s1", "Experience", "Amber Fort tour", "09:00");
    const meal = service("s3", "Meal", "Thali lunch", "13:00");
    const entries = planEntries([
      { id: "a", time: "16:00", title: "Bazaar walk", description: "Textiles" },
      { id: "b", time: "", title: "", description: "", serviceId: "s1" },
      { id: "c", time: "", title: " ", description: "" },
    ], [tour, meal]);
    expect(entries.map(({ title, type }) => `${type}:${title}`)).toEqual(["Highlight:Bazaar walk", "Experience:Amber Fort tour", "Meal:Thali lunch"]);
    expect(entries[0]).toMatchObject({ price: 0, optional: false, time: "16:00" });
    expect(planEntries(undefined, [meal])).toEqual([meal]);
  });

  it("publishes only clean plan fields", () => {
    expect(publicPlan([{ id: "a", time: "9:00", title: "Call Ramesh at Supplier Co", description: "x", internal: "cost 400" }], (t) => t.replace("Supplier Co", "")))
      .toEqual([{ id: "a", time: "", title: "Call Ramesh at ", description: "x" }]);
    expect(publicPlan("nope")).toBeUndefined();
  });

  it("groups nights without a stay", () => {
    expect(nightRanges([3, 1, 2, 5]).map(({ label }) => label)).toEqual(["Nights 1–3 have no stay", "Night 5 has no stay"]);
  });
});
