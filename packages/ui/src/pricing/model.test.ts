import { describe, expect, it } from "vitest";
import {
  changePercent,
  changedRateKeys,
  countPricedCells,
  formatRatePaste,
  marginPercent,
  nightsIn,
  parseRateAmount,
  parseRatePaste,
  rateCellKey,
  sellOf,
  validateRateCell,
  validateRateMatrix,
  type RateMatrixGroup,
  type RateMatrixRow,
} from "./model";
import { formatRate, formatShortRange } from "./format";

describe("parseRateAmount", () => {
  it("accepts plain, grouped and currency-prefixed amounts", () => {
    expect(parseRateAmount("5200")).toBe(5200);
    expect(parseRateAmount("5,200")).toBe(5200);
    expect(parseRateAmount("1,25,000")).toBe(125000);
    expect(parseRateAmount("₹ 7,600.50")).toBe(7600.5);
    expect(parseRateAmount("Rs. 5200")).toBe(5200);
    expect(parseRateAmount("INR 5200")).toBe(5200);
    expect(parseRateAmount(" 42 ")).toBe(42);
  });

  it("clears on blank and dashes, and rejects text", () => {
    expect(parseRateAmount("")).toBeNull();
    expect(parseRateAmount("—")).toBeNull();
    expect(parseRateAmount("-")).toBeNull();
    expect(parseRateAmount("abc")).toBeUndefined();
    expect(parseRateAmount("12a")).toBeUndefined();
    expect(parseRateAmount("1.234")).toBeUndefined();
  });

  it("parses negatives so validation can flag them", () => {
    expect(parseRateAmount("-500")).toBe(-500);
    expect(parseRateAmount("-₹500")).toBe(-500);
  });
});

describe("parseRatePaste / formatRatePaste", () => {
  it("splits spreadsheet TSV and drops the trailing newline", () => {
    expect(parseRatePaste("5200\t6000\t7100\r\n6800\t7600\t8700\r\n")).toEqual([
      ["5200", "6000", "7100"],
      ["6800", "7600", "8700"],
    ]);
    expect(parseRatePaste("4500")).toEqual([["4500"]]);
    expect(parseRatePaste("")).toEqual([]);
  });

  it("keeps empty cells as empty strings", () => {
    expect(parseRatePaste("1\t\t3")).toEqual([["1", "", "3"]]);
  });

  it("round-trips through formatRatePaste", () => {
    const text = formatRatePaste([[5200, null, 7100], [1, 2, 3]]);
    expect(text).toBe("5200\t\t7100\n1\t2\t3");
    expect(parseRatePaste(text)).toEqual([["5200", "", "7100"], ["1", "2", "3"]]);
  });
});

describe("sell, margin and change", () => {
  it("derives sell from markup unless the cell overrides it", () => {
    expect(sellOf({ cost: 10000 }, 18)).toBe(11800);
    expect(sellOf({ cost: 10000, sell: 12500 }, 18)).toBe(12500);
    expect(sellOf({ cost: null }, 18)).toBeNull();
    expect(sellOf({ cost: 10000 })).toBeNull();
  });

  it("computes margin on sell and change against previous", () => {
    expect(marginPercent(10000, 11800)).toBe(15.3);
    expect(marginPercent(null, 11800)).toBeNull();
    expect(changePercent(7600, 7000)).toBe(8.6);
    expect(changePercent(6500, 7000)).toBe(-7.1);
    expect(changePercent(6500, undefined)).toBeNull();
  });
});

describe("validation", () => {
  const rows: RateMatrixRow[] = [{ id: "deluxe", label: "Deluxe Room" }];
  const groups: RateMatrixGroup[] = [{ id: "peak", name: "Peak", columns: [{ id: "cp", label: "CP" }, { id: "map", label: "MAP" }] }];

  it("flags negative amounts as errors", () => {
    expect(validateRateCell({ cost: -1 })).toEqual([{ level: "error", message: "Cost cannot be negative" }]);
    expect(validateRateCell({ cost: 0 })).toEqual([]);
    expect(validateRateCell(undefined)).toEqual([]);
  });

  it("warns when sell is below cost only in sell display", () => {
    expect(validateRateCell({ cost: 5000, sell: 4800 }, "cost")).toEqual([]);
    expect(validateRateCell({ cost: 5000, sell: 4800 }, "sell")).toEqual([{ level: "warning", message: "Sell is below cost" }]);
    expect(validateRateCell({ cost: 5000 }, "sell", 10)).toEqual([]);
  });

  it("reports issues with their positions in display order", () => {
    const values = { [rateCellKey("deluxe", "peak", "map")]: { cost: -200 }, [rateCellKey("deluxe", "peak", "cp")]: { cost: 100, sell: 90 } };
    const issues = validateRateMatrix(rows, groups, values, { display: "sell" });
    expect(issues.map((i) => [i.columnId, i.level])).toEqual([["cp", "warning"], ["map", "error"]]);
  });

  it("finds changed keys and counts priced cells", () => {
    const a = { k1: { cost: 1 }, k2: { cost: 2 } };
    const b = { k1: { cost: 1 }, k2: { cost: 3 }, k3: { cost: 4 } };
    expect(changedRateKeys(a, b).sort()).toEqual(["k2", "k3"]);
    expect(countPricedCells(rows, groups, { [rateCellKey("deluxe", "peak", "cp")]: { cost: 5 } })).toBe(1);
  });
});

describe("formatting", () => {
  it("formats INR with Indian grouping and no zero paise", () => {
    expect(formatRate(125000)).toBe("₹1,25,000");
    expect(formatRate(5200.5)).toBe("₹5,200.50");
  });

  it("formats compact season ranges and counts nights", () => {
    expect(formatShortRange({ from: "2026-12-20", to: "2027-01-05" })).toMatch(/^20 Dec – 5 Jan$/);
    expect(nightsIn([{ from: "2026-12-20", to: "2027-01-05" }])).toBe(17);
    expect(nightsIn([{ from: "2026-10-01", to: "2026-10-01" }, { from: "2027-01-06", to: "2027-01-07" }])).toBe(3);
  });
});
