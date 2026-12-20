import { EVENT_KINDS, EVENT_KIND_IDS, eventState, groupAgenda, resolveRange, summarizeEvents } from "./events";
import type { CalendarEvent } from "./events";

const TODAY = "2026-09-27";
const ev = (e: Partial<CalendarEvent> & Pick<CalendarEvent, "id" | "kind" | "start">): CalendarEvent => ({ title: e.id, ...e });

describe("EVENT_KINDS", () => {
  it("covers every kind with an icon, tone and labels", () => {
    for (const kind of EVENT_KIND_IDS) {
      expect(EVENT_KINDS[kind].icon).toBeTruthy();
      expect(EVENT_KINDS[kind].pluralLabel).toBeTruthy();
    }
  });
});

describe("eventState", () => {
  it("derives overdue, settled, tentative and cancelled", () => {
    expect(eventState(ev({ id: "p", kind: "payment", start: "2026-09-20", status: { domain: "payment", key: "due" } }), TODAY)).toBe("overdue");
    expect(eventState(ev({ id: "p", kind: "payment", start: "2026-09-20", status: { domain: "payment", key: "paid" } }), TODAY)).toBe("settled");
    expect(eventState(ev({ id: "d", kind: "departure", start: "2026-09-20" }), TODAY)).toBe("default");
    expect(eventState(ev({ id: "d", kind: "departure", start: "2026-10-03", status: { domain: "booking", key: "pending" } }), TODAY)).toBe("tentative");
    expect(eventState(ev({ id: "d", kind: "departure", start: "2026-10-03", status: { domain: "booking", key: "Cancelled" } }), TODAY)).toBe("cancelled");
  });
});

describe("groupAgenda", () => {
  const events = [
    ev({ id: "late-task", kind: "task", start: "2026-09-25", status: { domain: "task", key: "open" } }),
    ev({ id: "old-departure", kind: "departure", start: "2026-09-20" }),
    ev({ id: "meet", kind: "meeting", start: "2026-09-28", startTime: "11:00" }),
    ev({ id: "early-call", kind: "follow-up", start: "2026-09-28", startTime: "09:30" }),
    ev({ id: "pay", kind: "payment", start: "2026-09-28" }),
    ev({ id: "dep", kind: "departure", start: "2026-09-28" }),
    ev({ id: "far", kind: "task", start: "2026-11-01" }),
  ];

  it("pins overdue actionables, keeps today, sorts each day and drops the rest", () => {
    const { from, to } = resolveRange({ days: 7 }, TODAY);
    expect([from, to]).toEqual(["2026-09-27", "2026-10-03"]);
    const groups = groupAgenda(events, { today: TODAY, from, to });
    expect(groups.overdue.map((e) => e.id)).toEqual(["late-task"]);
    expect(groups.days.map((d) => d.date)).toEqual(["2026-09-27", "2026-09-28"]);
    expect(groups.days[0]!.events).toEqual([]);
    expect(groups.days[1]!.events.map((e) => e.id)).toEqual(["dep", "early-call", "meet", "pay"]);
    expect(groups.total).toBe(5);
  });

  it("does not pin overdue items when the range does not include today", () => {
    const groups = groupAgenda(events, { today: TODAY, from: "2026-10-30", to: "2026-11-05" });
    expect(groups.overdue).toEqual([]);
    expect(groups.days.map((d) => d.date)).toEqual(["2026-11-01"]);
  });
});

describe("summarizeEvents", () => {
  it("counts per kind, sums amounts and skips cancelled", () => {
    const s = summarizeEvents(
      [
        ev({ id: "a", kind: "payment", start: "2026-09-29", amount: 45000 }),
        ev({ id: "b", kind: "payment", start: "2026-10-01", amount: 5000 }),
        ev({ id: "c", kind: "departure", start: "2026-09-30", status: { domain: "booking", key: "cancelled" } }),
      ],
      { from: TODAY, to: "2026-10-03" },
    );
    expect(s.payment).toMatchObject({ count: 2, amount: 50000, next: "2026-09-29" });
    expect(s.departure.count).toBe(0);
  });
});
