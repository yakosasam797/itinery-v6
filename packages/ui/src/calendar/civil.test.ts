import { addDays, addMonths, daysBetween, isCivilDate, monthWeeks, startOfWeek, todayCivil, weekdayIndex } from "./civil";

describe("civil dates", () => {
  it("adds days across month, year and DST boundaries without shifting", () => {
    expect(addDays("2026-09-27", 5)).toBe("2026-10-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    // US and EU DST changes: a local-midnight Date would drift here in those zones.
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(daysBetween("2026-09-20", "2026-09-27")).toBe(7);
  });

  it("adds months with day clamping", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-09-27", -12)).toBe("2025-09-27");
  });

  it("builds Sunday-start month weeks (en-IN)", () => {
    const weeks = monthWeeks("2026-09-15");
    expect(weeks[0]![0]).toBe("2026-08-30");
    expect(weeks.at(-1)!.at(-1)).toBe("2026-10-03");
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weekdayIndex("2026-09-27")).toBe(0);
    expect(startOfWeek("2026-09-30")).toBe("2026-09-27");
    expect(startOfWeek("2026-09-27", 1)).toBe("2026-09-21");
  });

  it("validates civil strings", () => {
    expect(isCivilDate("2026-09-27")).toBe(true);
    expect(isCivilDate("2026-02-30")).toBe(false);
    expect(isCivilDate("2026-09-27T10:00:00Z")).toBe(false);
  });

  it("reads today in the workspace zone, not the browser zone", () => {
    // 20:00 UTC on 26 Sep is already 27 Sep in Kolkata.
    expect(todayCivil("Asia/Kolkata", new Date("2026-09-26T20:00:00Z"))).toBe("2026-09-27");
    expect(todayCivil("America/Los_Angeles", new Date("2026-09-26T20:00:00Z"))).toBe("2026-09-26");
  });
});
