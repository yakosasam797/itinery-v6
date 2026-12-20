import { describe, expect, it } from "vitest";
import { formatCardAge } from "./formatCardAge";

describe("private card age", () => {
  const now = "2026-10-09T12:00:00+05:30";
  it("retains exact short hour/day labels and full timestamp descriptions", () => {
    expect(formatCardAge("2026-10-08T13:00:00+05:30", now)?.short).toBe("23h ago");
    expect(formatCardAge("2026-10-05T12:00:00+05:30", now)?.short).toBe("4d ago");
    expect(formatCardAge("2026-10-09T11:30:00+05:30", now)?.short).toBe("30m ago");
    expect(formatCardAge("2026-10-08T13:00:00+05:30", now)?.full).toContain("8 Oct 2026");
  });
  it("treats civil workspace today as noon Asia/Kolkata", () => {
    expect(formatCardAge("2026-10-08T13:00:00+05:30", "2026-10-09")?.short).toBe("23h ago");
  });
  it("does not claim future instants happened in the past", () => {
    expect(formatCardAge("2026-10-09T14:00:00+05:30", now)?.short).toBe("in 2h");
  });
  it("falls back for civil dates, invalid dates or missing offset", () => {
    expect(formatCardAge("2026-10-09", now)).toBeNull();
    expect(formatCardAge("invalid", now)).toBeNull();
    expect(formatCardAge("2026-10-09T12:00:00", now)).toBeNull();
  });
});

describe("optional card timestamp formatter", () => {
  it("changes absolute copy while retaining age and default relative wording", () => {
    const value = "2026-10-08T13:00:00+05:30", now = "2026-10-09T12:00:00+05:30";
    const original = formatCardAge(value, now)!;
    const custom = formatCardAge(value, now, () => "08/10/2026, 13:00")!;
    expect(custom.short).toBe(original.short);
    expect(custom.full).toBe(`08/10/2026, 13:00 · ${original.full.split(" · ")[1]}`);
    expect(formatCardAge(value, now, () => { throw new Error("No formatter"); })).toEqual(original);
    expect(formatCardAge("invalid", now, () => "wrong")).toBeNull();
  });
});
