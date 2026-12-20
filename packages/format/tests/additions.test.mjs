import assert from "node:assert/strict";
import test from "node:test";
import { createFormatters } from "../dist/index.js";

const format = createFormatters();

test("money can drop zero paise for tables and summaries", () => {
  assert.equal(format.money(420100), "₹4,20,100.00");
  assert.equal(format.money(420100, { minimumFractionDigits: 0 }), "₹4,20,100");
  assert.equal(format.money(420100.5, { minimumFractionDigits: 0 }), "₹4,20,100.50");
  assert.equal(format.money(-30000, { minimumFractionDigits: 0 }), "-₹30,000");
  assert.equal(format.money(0, { minimumFractionDigits: 0 }), "₹0");
  assert.equal(format.money(420100, { minimumFractionDigits: 2 }), "₹4,20,100.00");
  assert.throws(() => format.money(NaN, { minimumFractionDigits: 0 }), TypeError);
});

test("compact money uses lakh and crore", () => {
  assert.equal(format.compactMoney(420100), "₹4.2L");
  assert.equal(format.compactMoney(42010000), "₹4.2Cr");
  assert.equal(format.compactMoney(999), "₹999");
  assert.throws(() => format.compactMoney(Infinity), TypeError);
});

test("day-month and time", () => {
  assert.equal(format.dayMonth("2026-09-17"), "17 Sep");
  assert.equal(format.dayMonth("2026-09-17T09:50:00Z"), "17 Sep");
  assert.equal(format.time("2026-09-17T09:50:00Z"), "15:20");
  assert.equal(createFormatters({ timeZone: "UTC" }).time("2026-09-17T09:50:00Z"), "09:50");
  assert.throws(() => format.time("2026-09-17"), TypeError);
});

test("date ranges collapse shared parts", () => {
  assert.equal(format.dateRange("2026-12-12", "2026-12-16"), "12–16 Dec 2026");
  assert.equal(format.dateRange("2026-11-28", "2026-12-16"), "28 Nov\u2009–\u200916 Dec 2026");
  assert.equal(format.dateRange("2026-12-12", "2027-01-03"), "12 Dec 2026\u2009–\u20093 Jan 2027");
  assert.equal(format.dateRange("2026-12-12", "2026-12-12"), "12 Dec 2026");
  assert.equal(format.dateRange("2026-12-04", "2026-12-08"), "4–8 Dec 2026");
  assert.equal(format.dateRange("2026-12-11T20:00:00Z", "2026-12-16T05:00:00Z"), "12–16 Dec 2026");
  assert.throws(() => format.dateRange("2026-12-16", "2026-12-12"), RangeError);
  assert.throws(() => format.dateRange("2026-12-12", "2026-12-16T05:00:00Z"), TypeError);
  assert.throws(() => format.dateRange("2026-02-30", "2026-03-02"), TypeError);
});

test("relative time", () => {
  const now = "2026-09-27T12:00:00Z";
  assert.equal(format.relativeTime("2026-09-27T11:59:30Z", now), "now");
  assert.equal(format.relativeTime("2026-09-27T11:55:00Z", now), "5 minutes ago");
  assert.equal(format.relativeTime("2026-09-27T09:00:00Z", now), "3 hours ago");
  assert.equal(format.relativeTime("2026-09-26T12:00:00Z", now), "yesterday");
  assert.equal(format.relativeTime("2026-09-13T12:00:00Z", now), "2 weeks ago");
  assert.equal(format.relativeTime("2026-06-27T12:00:00Z", now), "3 months ago");
  assert.equal(format.relativeTime("2024-09-27T12:00:00Z", now), "2 years ago");
  assert.equal(format.relativeTime("2026-09-29T12:00:00Z", now), "in 2 days");
  assert.throws(() => format.relativeTime("2026-09-27", now), TypeError);
});

test("file sizes", () => {
  assert.equal(format.fileSize(860), "860 B");
  assert.equal(format.fileSize(12_700), "12.4 KB");
  assert.equal(format.fileSize(3_355_443), "3.2 MB");
  assert.equal(format.fileSize(1024), "1 KB");
  assert.throws(() => format.fileSize(-1), RangeError);
  assert.throws(() => format.fileSize(NaN), TypeError);
});

test("month and percent", () => {
  const f = createFormatters();
  assert.equal(f.month("2026-09"), "Sep 2026");
  assert.equal(f.month("2026-01-15"), "Jan 2026");
  assert.equal(f.percent(0.166), "16.6%");
  assert.equal(f.percent(0.5), "50%");
});

test("dayLabel", () => {
  assert.equal(createFormatters().dayLabel("2026-09-27"), "Sun, 27 Sep");
});
