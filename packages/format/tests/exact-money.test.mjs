import assert from "node:assert/strict";
import test from "node:test";
import { createFormatters } from "../dist/index.js";

test("exact decimal major strings use INR grouping without losing paise", () => {
  const format = createFormatters();
  for (const [value, expected] of [
    ["1234.56", "₹1,234.56"], ["1234567.8", "₹12,34,567.80"],
    ["-1234.56", "-₹1,234.56"], ["-0.01", "-₹0.01"],
    ["0", "₹0.00"], ["0.00", "₹0.00"],
    ["9007199254740993.01", "₹9,00,71,99,25,47,40,993.01"],
    ["-9007199254740993.99", "-₹9,00,71,99,25,47,40,993.99"],
  ]) assert.equal(format.money(value), expected, value);
});

test("USD, JPY and KWD respect their currency exponent", () => {
  for (const [currency, vectors] of [
    ["USD", [["1234.56", "$1,234.56"], ["0.1", "$0.10"], ["-0.01", "-$0.01"], ["0", "$0.00"], ["9007199254740993.01", "$9,007,199,254,740,993.01"]]],
    ["JPY", [["1234", "¥1,234"], ["-1234", "-¥1,234"], ["0", "¥0"], ["9007199254740993", "¥9,007,199,254,740,993"]]],
    ["KWD", [["1.234", "KWD\u00a01.234"], ["1.2", "KWD\u00a01.200"], ["-0.001", "-KWD\u00a00.001"], ["0", "KWD\u00a00.000"], ["9007199254740993.001", "KWD\u00a09,007,199,254,740,993.001"]]],
  ]) {
    const format = createFormatters({ locale: "en-US", currency });
    for (const [value, expected] of vectors) assert.equal(format.money(value), expected, `${currency} ${value}`);
  }
});

test("zero-fraction option drops only exact whole fractions", () => {
  const format = createFormatters();
  const options = { minimumFractionDigits: 0 };
  for (const [value, expected] of [
    ["420100", "₹4,20,100"], ["420100.00", "₹4,20,100"],
    ["420100.5", "₹4,20,100.50"], ["-0.01", "-₹0.01"],
    ["0.00", "₹0"], ["-30000.00", "-₹30,000"],
    ["9007199254740993.00", "₹9,00,71,99,25,47,40,993"],
    ["9007199254740993.01", "₹9,00,71,99,25,47,40,993.01"],
  ]) assert.equal(format.money(value, options), expected, value);
  assert.equal(format.money("420100.00", { minimumFractionDigits: 2 }), "₹4,20,100.00");
  const kwd = createFormatters({ locale: "en-US", currency: "KWD" });
  assert.equal(kwd.money("1.000", options), "KWD\u00a01");
  assert.equal(kwd.money("1.001", options), "KWD\u00a01.001");
});

test("rejects non-canonical decimal syntax, negative zero and excess precision", () => {
  const format = createFormatters();
  for (const value of [
    "", " 1", "1 ", "1\n", "1\r\n", "+1", "01", "00.01", "-01.00",
    ".5", "-.5", "1.", "1e3", "1E-2", "0x10", "1,234.56", "₹1.00",
    "1_000", "NaN", "Infinity", "-Infinity", "１２.３", "١.٢",
    "-0", "-0.0", "-0.00", "1.001", "1.000",
  ]) {
    assert.throws(() => format.money(value), TypeError, value);
    assert.throws(() => format.money(value, { minimumFractionDigits: 0 }), TypeError, value);
  }
  for (const value of ["1.0", "0.0", "1.1"]) {
    assert.throws(() => createFormatters({ currency: "JPY" }).money(value), TypeError, value);
  }
  for (const value of ["1.2345", "1.0000"]) {
    assert.throws(() => createFormatters({ currency: "KWD" }).money(value), TypeError, value);
  }
});

test("exact formatting retains localized digits and suffix currency placement", () => {
  const arabic = createFormatters({ locale: "ar-EG", currency: "USD" });
  const reference = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "USD" });
  assert.equal(arabic.money("1234.56"), reference.format(1234.56));
  assert.equal(arabic.money("-0.01"), reference.format(-0.01));
  const german = createFormatters({ locale: "de-DE", currency: "USD" });
  assert.equal(german.money("9007199254740993.01"), "9.007.199.254.740.993,01\u00a0$");
  assert.equal(german.money("-0.01"), "-0,01\u00a0$");
});

test("decimal strings beyond Intl's finite magnitude retain every digit", () => {
  const format = createFormatters({ locale: "en-US", currency: "USD" });
  const integer = "9".repeat(400);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  assert.equal(format.money(`${integer}.01`), `$${grouped}.01`);
  assert.equal(format.money(`-${integer}.01`), `-$${grouped}.01`);
});

test("number and bigint major-unit callers retain their previous behavior", () => {
  const format = createFormatters();
  assert.equal(format.money(1234.56), "₹1,234.56");
  assert.equal(format.money(1234n), "₹1,234.00");
  assert.equal(format.money(9007199254740993n), "₹9,00,71,99,25,47,40,993.00");
  assert.equal(format.money(1234n, { minimumFractionDigits: 0 }), "₹1,234");
  assert.equal(format.money(-0), "-₹0.00");
  assert.throws(() => format.money(NaN), TypeError);
});
