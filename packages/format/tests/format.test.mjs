import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { createFormatters, INDIAN_FORMAT_DEFAULTS } from "../dist/index.js";

test("Indian defaults and Indian digit grouping", () => {
  const format = createFormatters();
  assert.deepEqual(INDIAN_FORMAT_DEFAULTS, {
    locale: "en-IN", currency: "INR", timeZone: "Asia/Kolkata",
  });
  assert.equal(format.number(12345678), "1,23,45,678");
  assert.equal(format.money(1234567.8), "₹12,34,567.80");
  assert.equal(format.money(0), "₹0.00");
  assert.equal(format.date("2026-09-24"), "24 Sep 2026");
  assert.equal(format.dateTime("2026-09-24T00:00:00Z"), "24 Sep 2026, 05:30");
});

test("civil dates remain the same in different process time zones", () => {
  for (const zone of ["Pacific/Honolulu", "America/New_York", "UTC", "Asia/Kolkata", "Pacific/Auckland"]) {
    const actual = execFileSync(process.execPath, [
      "--input-type=module", "-e",
      'import { createFormatters } from "./dist/index.js"; process.stdout.write(createFormatters().date("2026-09-24"))',
    ], { cwd: new URL("..", import.meta.url), env: { ...process.env, TZ: zone }, encoding: "utf8" });
    assert.equal(actual, "24 Sep 2026", zone);
  }
  assert.equal(createFormatters({ timeZone: "America/New_York" }).date("2026-09-24"), "24 Sep 2026");
});

test("an instant is displayed in the configured workspace timezone", () => {
  const format = createFormatters();
  assert.equal(format.date("2026-09-23T20:00:00Z"), "24 Sep 2026");
  assert.equal(format.date("2026-09-23T20:00:00+00:00"), "24 Sep 2026");
  assert.equal(format.dateTime("2026-09-24T05:30:00+05:30"), "24 Sep 2026, 05:30");
  assert.equal(format.dateTime(new Date("2026-09-24T00:00:00Z")), "24 Sep 2026, 05:30");
  assert.equal(format.dateTime(Date.parse("2026-09-24T00:00:00Z")), "24 Sep 2026, 05:30");
  assert.equal(createFormatters({ timeZone: "UTC" }).dateTime("2026-09-24T00:00:00Z"), "24 Sep 2026, 00:00");
});

test("workspace overrides are explicit", () => {
  const format = createFormatters({ locale: "en-US", currency: "USD", timeZone: "UTC" });
  assert.equal(format.number(1234567), "1,234,567");
  assert.equal(format.money(1234.5), "$1,234.50");
  assert.equal(format.date("2026-09-24"), "Sep 24, 2026");
  assert.equal(format.dateTime("2026-09-24T00:00:00Z"), "Sep 24, 2026, 00:00");
});

test("rejects invalid and ambiguous dates rather than guessing", () => {
  const format = createFormatters();
  for (const value of ["2026-02-30", "2026-13-01", "2025-02-29", "2026-09-24T12:00:00", "24/09/2026", "", "2026-09-24T25:00:00Z", "2026-09-24T12:61:00Z", "2026-09-24T12:00:61Z", "2026-09-24T12:00:00+25:00"]) {
    assert.throws(() => format.date(value), TypeError, value);
  }
  assert.equal(format.date("2024-02-29"), "29 Feb 2024");
  assert.throws(() => format.dateTime("2026-09-24"), TypeError);
  assert.throws(() => format.dateTime("2026-09-24T12:00:00"), TypeError);
  assert.throws(() => format.dateTime(new Date(NaN)), TypeError);
  assert.throws(() => format.dateTime(Infinity), TypeError);
  assert.throws(() => format.number(NaN), TypeError);
  assert.throws(() => format.money(Infinity), TypeError);
  assert.throws(() => createFormatters({ timeZone: "Nowhere/Unknown" }), RangeError);
  assert.throws(() => createFormatters({ currency: "INVALID" }), RangeError);
});

test("explicit ISO currency exponents preserve exact decimals when ICU defaults differ", () => {
  const idr = createFormatters({ currency: "IDR", currencyMinorDigits: 2 });
  assert.match(idr.money("9007199254740993.01"), /9,00,71,99,25,47,40,993\.01/);
  assert.match(idr.money("1.00"), /1\.00/);
  assert.match(idr.money("1.00", { minimumFractionDigits: 0 }), /1$/);
  assert.throws(() => idr.money("1.001"), TypeError);
  const iqd = createFormatters({ currency: "IQD", currencyMinorDigits: 3 });
  assert.match(iqd.money("1.234"), /1\.234/);
  assert.match(createFormatters({ currency: "CLF", currencyMinorDigits: 4 }).money("1.2345"), /1\.2345/);
  for (const digits of [-1, 5, 1.5, NaN]) assert.throws(() => createFormatters({ currencyMinorDigits: digits }), RangeError);
});
