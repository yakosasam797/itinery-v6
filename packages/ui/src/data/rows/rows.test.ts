import { describe, expect, it } from "vitest";
import { filterRows, pageCount, paginate, searchRows, sortRows } from "./rows";
import { formatDate, formatMoney } from "../format";

type Vendor = { id: string; name: string; services: string[]; type: string; balance: number | null; since: string };

const vendors: Vendor[] = [
  { id: "1", name: "Trailmakers Experiences", services: ["transport", "activity", "flight"], type: "dmc", balance: 30000, since: "2024-05-01" },
  { id: "2", name: "atlas Visa Services", services: ["visa"], type: "direct", balance: null, since: "2023-01-12" },
  { id: "3", name: "Horizon DMC Partners", services: ["accommodation", "visa", "flight"], type: "dmc", balance: 0, since: "2025-11-30" },
  { id: "4", name: "Vendor 10", services: ["transport"], type: "wholesaler", balance: 120000, since: "2022-07-04" },
  { id: "5", name: "Vendor 9", services: [], type: "direct", balance: 5000, since: "2026-02-15" },
];

const accessors = {
  service: (v: Vendor) => v.services,
  type: (v: Vendor) => v.type,
};

describe("filterRows", () => {
  it("returns every row when no filter is active", () => {
    expect(filterRows(vendors, {}, accessors)).toHaveLength(5);
    expect(filterRows(vendors, { service: [] }, accessors)).toHaveLength(5);
  });

  it("ORs values within a group", () => {
    const ids = filterRows(vendors, { service: ["visa", "transport"] }, accessors).map((v) => v.id);
    expect(ids).toEqual(["1", "2", "3", "4"]);
  });

  it("ANDs across groups", () => {
    const ids = filterRows(vendors, { service: ["flight"], type: ["dmc"] }, accessors).map((v) => v.id);
    expect(ids).toEqual(["1", "3"]);
    expect(filterRows(vendors, { service: ["visa"], type: ["wholesaler"] }, accessors)).toEqual([]);
  });

  it("ignores groups without an accessor", () => {
    expect(filterRows(vendors, { unknown: ["x"] }, accessors)).toHaveLength(5);
  });
});

describe("searchRows", () => {
  it("matches every word, case-insensitively, across fields", () => {
    expect(searchRows(vendors, "  visa ", (v) => [v.name]).map((v) => v.id)).toEqual(["2"]);
    expect(searchRows(vendors, "horizon partners", (v) => [v.name, v.type]).map((v) => v.id)).toEqual(["3"]);
    expect(searchRows(vendors, "", (v) => [v.name])).toHaveLength(5);
  });
});

describe("sortRows", () => {
  it("sorts strings with a numeric-aware, case-insensitive collator", () => {
    const names = sortRows(vendors, { columnId: "name", direction: "asc" }, { name: (v) => v.name }).map((v) => v.name);
    expect(names).toEqual(["atlas Visa Services", "Horizon DMC Partners", "Trailmakers Experiences", "Vendor 9", "Vendor 10"]);
  });

  it("accepts the SortMenu value shape and sorts descending", () => {
    const ids = sortRows(vendors, { by: "since", direction: "desc" }, { since: (v) => v.since }).map((v) => v.id);
    expect(ids).toEqual(["5", "3", "1", "2", "4"]);
  });

  it("sorts numbers numerically and keeps empty values last in both directions", () => {
    const acc = { balance: (v: Vendor) => v.balance };
    expect(sortRows(vendors, { columnId: "balance", direction: "asc" }, acc).map((v) => v.id)).toEqual(["3", "5", "1", "4", "2"]);
    expect(sortRows(vendors, { columnId: "balance", direction: "desc" }, acc).map((v) => v.id)).toEqual(["4", "1", "5", "3", "2"]);
  });

  it("returns a copy when there is no sort or accessor", () => {
    const copy = sortRows(vendors, undefined, {});
    expect(copy).toEqual(vendors);
    expect(copy).not.toBe(vendors);
    expect(sortRows(vendors, { columnId: "nope", direction: "asc" }, {})).toEqual(vendors);
  });
});

describe("paginate", () => {
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);
  it("slices a 1-based page", () => {
    expect(paginate(rows, 1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(paginate(rows, 3, 10)).toEqual([21, 22, 23, 24, 25]);
  });
  it("clamps out-of-range pages", () => {
    expect(paginate(rows, 9, 10)).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(rows, 0, 10)).toEqual(paginate(rows, 1, 10));
    expect(paginate([], 2, 10)).toEqual([]);
  });
  it("computes page counts", () => {
    expect(pageCount(25, 10)).toBe(3);
    expect(pageCount(0, 10)).toBe(1);
  });
});

describe("format helpers", () => {
  it("drops a zero fraction but keeps paise", () => {
    expect(formatMoney(300000)).toBe("₹3,00,000");
    expect(formatMoney(1250.5)).toBe("₹1,250.50");
  });
  it("formats civil dates without shifting", () => {
    expect(formatDate("2026-12-12")).toBe("12 Dec 2026");
    expect(formatDate("not a date")).toBe("not a date");
  });
});
