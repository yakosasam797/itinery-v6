import { describe, expect, it } from "vitest";
import { adjustValue, copyValues, decimalAmount, draftValue, formatValue, parsePercent, parseValue, sameValue } from "./model";

describe("minor rate money", () => {
  it("can trim zero fractional digits without rounding fractional rates", () => {
    const whole = { state: "price", amountMinor: 520000n } as const;
    const fractional = { state: "price", amountMinor: 520050n } as const;
    expect(formatValue(whole, "INR", true)).toBe("₹5,200");
    expect(draftValue(whole, "INR", true)).toBe("5200");
    expect(formatValue(fractional, "INR", true)).toBe("₹5,200.50");
    expect(draftValue(fractional, "INR", true)).toBe("5200.50");
    expect(formatValue(whole, "INR")).toBe("₹5,200.00");
  });
  it.each([
    ["INR", "9,00,71,99,25,47,40,993.01", 900719925474099301n],
    ["USD", "$ 9,007,199,254,740,993.99", 900719925474099399n],
    ["JPY", "JPY 12345678901234567890", 12345678901234567890n],
    ["KWD", "KWD 12345678901234567890.123", 12345678901234567890123n],
    ["INR", "Rs. 5,200.5", 520050n],
  ])("parses exact %s minor units", (currency, input, amountMinor) => {
    expect(parseValue(input, currency)).toEqual({ state: "price", amountMinor });
    expect(parseValue(decimalAmount(amountMinor, currency), currency)).toEqual({ state: "price", amountMinor });
  });

  it.each(["-1", "1e10", "Infinity", "1.001", "1,2", "1 200", "1,234,56", "1.", "$5", "USD 5", "2.00oops", "+5", "-", "—", "–"])("rejects invalid or ambiguous INR input %s", (input) => {
    expect(parseValue(input, "INR")).toBeUndefined();
  });

  it("enforces currency-specific precision and active ISO codes", () => {
    expect(parseValue("1.0", "JPY")).toBeUndefined();
    expect(parseValue("1.1234", "KWD")).toBeUndefined();
    expect(() => parseValue("1", "inr")).toThrow(RangeError);
    expect(() => parseValue("1", "XYZ")).toThrow(RangeError);
    for (const retired of ["HRK", "SLL", "ZWL"]) expect(() => parseValue("1", retired)).toThrow(RangeError);
    expect(formatValue({ state: "price", amountMinor: 101n }, "IDR")).toContain("1.01");
    expect(formatValue({ state: "price", amountMinor: 1234n }, "IQD")).toContain("1.234");
    expect(parseValue("1.23", "VED")).toEqual({ state: "price", amountMinor: 123n });
    for (const currency of ["CLF", "UYW"]) {
      expect(parseValue("1.2345", currency)).toEqual({ state: "price", amountMinor: 12345n });
      expect(formatValue({ state: "price", amountMinor: 12345n }, currency)).toContain("1.2345");
    }
  });

  it("preserves blank, NA, free and numeric zero separately", () => {
    expect(parseValue(" ", "INR")).toEqual({ state: "blank" });
    expect(parseValue("n/a", "INR")).toEqual({ state: "na" });
    expect(parseValue("FREE", "INR")).toEqual({ state: "free" });
    expect(parseValue("0", "INR")).toEqual({ state: "price", amountMinor: 0n });
    expect(parseValue("—", "INR", "na")).toEqual({ state: "na" });
    expect(parseValue("-", "INR", "blank")).toEqual({ state: "blank" });
    expect(sameValue({ state: "price", amountMinor: 0n }, { state: "free" })).toBe(false);
  });

  it("formats huge amounts without losing a paise and copies each state reversibly", () => {
    expect(formatValue({ state: "price", amountMinor: 900719925474099301n }, "INR")).toBe("₹9,00,71,99,25,47,40,993.01");
    expect(formatValue({ state: "price", amountMinor: 1n }, "KWD")).toContain("0.001");
    expect(formatValue({ state: "price", amountMinor: 1n }, "JPY")).not.toContain(".");
    const values = [{ state: "price", amountMinor: 0n }, { state: "free" }, { state: "na" }, { state: "blank" }] as const;
    const copied = copyValues([[...values]], "INR");
    expect(copied).toBe("0.00\tFree\tNA\tBlank");
    expect(copied.split("\t").map((text) => parseValue(text, "INR"))).toEqual(values);
  });

  it("copies an empty or trailing blank row as an explicit reversible token", () => {
    expect(copyValues([[{ state: "blank" }]], "INR")).toBe("Blank");
    expect(copyValues([[{ state: "price", amountMinor: 100n }], [undefined]], "INR")).toBe("1.00\nBlank");
    expect(parseValue("Blank", "INR")).toEqual({ state: "blank" });
  });

  it("parses percentage basis points and rounds only once", () => {
    expect(parsePercent("1.25%")).toBe(125n);
    expect(parsePercent("-99.99")).toBe(-9999n);
    expect(parsePercent("1.001")).toBeUndefined();
    expect(adjustValue({ state: "price", amountMinor: 900719925474099301n }, 125n)).toEqual({ state: "price", amountMinor: 911978924542525542n });
    expect(adjustValue({ state: "price", amountMinor: 1n }, 5000n)).toEqual({ state: "price", amountMinor: 2n });
    expect(adjustValue({ state: "price", amountMinor: 1n }, -10000n)).toEqual({ state: "price", amountMinor: 0n });
    expect(adjustValue({ state: "na" }, 100n)).toEqual({ state: "na" });
    expect(adjustValue({ state: "price", amountMinor: 1n }, -10001n)).toBeUndefined();
  });
});
