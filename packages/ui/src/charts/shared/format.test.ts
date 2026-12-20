import { formatChartTick, formatChartValue, formatPeriod, formatPeriodRange, formatPeriodTick, formatShare, periodKind, sortedPeriods, spansYears } from "./format";
import { CHART_COLORS, ordinalColors, schemeColors, seriesColor } from "./palette";

describe("chart value formatting (@paryatech/format, en-IN)", () => {
  it("formats exact values with Indian grouping and no zero paise", () => {
    expect(formatChartValue(420100, "money")).toBe("₹4,20,100");
    expect(formatChartValue(1234567, "number")).toBe("12,34,567");
    expect(formatChartValue(18.44, "percent")).toBe("18.4%");
  });

  it("formats axis ticks compactly in lakh and crore", () => {
    expect(formatChartTick(420000, "money")).toBe("₹4.2L");
    expect(formatChartTick(12_000_000, "money")).toBe("₹1.2Cr");
    expect(formatChartTick(0, "money")).toBe("₹0");
    expect(formatChartTick(25, "percent")).toBe("25%");
  });

  it("formats share of a total", () => {
    expect(formatShare(42, 100)).toBe("42%");
    expect(formatShare(0.2, 100)).toBe("<1%");
    expect(formatShare(5, 0)).toBe("0%");
  });
});

describe("periods", () => {
  it("recognises months and days", () => {
    expect(periodKind("2026-09")).toBe("month");
    expect(periodKind("2026-09-12")).toBe("day");
    expect(periodKind("Q3")).toBe("other");
  });

  it("writes full labels with three-letter months", () => {
    expect(formatPeriod("2026-09")).toBe("Sep 2026");
    expect(formatPeriod("2026-09-12")).toBe("12 Sep 2026");
    expect(formatPeriod("Q3")).toBe("Q3");
    expect(formatPeriodRange(["2025-10", "2026-09"])).toBe("Oct 2025 – Sep 2026");
  });

  it("adds the year to the first tick and January only when the range spans years", () => {
    expect(formatPeriodTick("2025-10", true, true)).toBe("Oct 2025");
    expect(formatPeriodTick("2025-11", true, false)).toBe("Nov");
    expect(formatPeriodTick("2026-01", true, false)).toBe("Jan 2026");
    expect(formatPeriodTick("2026-01", false, true)).toBe("Jan");
    expect(formatPeriodTick("2026-09-12", false, false)).toBe("12 Sep");
  });

  it("sorts unique periods and detects multi-year ranges", () => {
    expect(sortedPeriods(["2026-02", "2025-12", "2026-02"])).toEqual(["2025-12", "2026-02"]);
    expect(spansYears(["2025-12", "2026-02"])).toBe(true);
    expect(spansYears(["2026-01", "2026-02"])).toBe(false);
  });
});

describe("palette", () => {
  it("assigns categorical slots in order and never cycles", () => {
    expect(seriesColor(0)).toBe("var(--pt-color-chart-1)");
    expect(seriesColor(20)).toBe(CHART_COLORS[7]);
  });

  it("spreads ordinal steps across the 5-step ramp", () => {
    expect(ordinalColors(4)).toEqual([
      "var(--pt-color-chart-ordinal-1)",
      "var(--pt-color-chart-ordinal-2)",
      "var(--pt-color-chart-ordinal-4)",
      "var(--pt-color-chart-ordinal-5)",
    ]);
    expect(schemeColors("categorical", 2)).toEqual(["var(--pt-color-chart-1)", "var(--pt-color-chart-2)"]);
  });
});
