import { createFormatters } from "@paryatech/format";
import { MINOR_DIGITS } from "./currencies";

/** Application money is minor units. Legacy RateMatrix's numeric model is intentionally separate. */
export type MinorRateValue = { state: "price"; amountMinor: bigint } | { state: "na" } | { state: "free" } | { state: "blank" };
export type MinorRateMatrixValues = Readonly<Record<string, MinorRateValue>>;

export const BLANK: MinorRateValue = { state: "blank" };
const formatCache = new Map<string, { formatter: Intl.NumberFormat; digits: number; scale: bigint; money: ReturnType<typeof createFormatters>["money"] }>();

export function currencyFormat(currency: string) {
  const digits = MINOR_DIGITS[currency];
  if (typeof digits !== "number") throw new RangeError("Use an active uppercase ISO 4217 currency with defined minor units");
  const cached = formatCache.get(currency);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
  const result = { formatter, digits, scale: 10n ** BigInt(digits), money: createFormatters({ currency, currencyMinorDigits: digits as 0 | 1 | 2 | 3 | 4 }).money };
  formatCache.set(currency, result);
  return result;
}

export function sameValue(a: MinorRateValue | undefined, b: MinorRateValue | undefined): boolean {
  const left = a ?? BLANK;
  const right = b ?? BLANK;
  return left.state === right.state && (left.state !== "price" || (right.state === "price" && left.amountMinor === right.amountMinor));
}

export function decimalAmount(amount: bigint, currency: string): string {
  const { digits, scale } = currencyFormat(currency);
  const absolute = amount < 0n ? -amount : amount;
  const fraction = digits ? `.${(absolute % scale).toString().padStart(digits, "0")}` : "";
  return `${amount < 0n ? "-" : ""}${absolute / scale}${fraction}`;
}

export function draftValue(value: MinorRateValue | undefined, currency: string, trimWholeAmounts = false): string {
  if (!value || value.state === "blank") return "";
  if (value.state === "price") {
    const { scale } = currencyFormat(currency);
    return trimWholeAmounts && value.amountMinor % scale === 0n
      ? (value.amountMinor / scale).toString()
      : decimalAmount(value.amountMinor, currency);
  }
  return value.state === "na" ? (trimWholeAmounts ? "N/A" : "NA") : "Free";
}

/** Display-only decimal major units go through the shared exact formatter. */
export function formatValue(value: MinorRateValue | undefined, currency: string, trimWholeAmounts = false): string {
  if (!value || value.state === "blank") return "—";
  if (value.state !== "price") return draftValue(value, currency, trimWholeAmounts);
  return currencyFormat(currency).money(decimalAmount(value.amountMinor, currency), { minimumFractionDigits: trimWholeAmounts ? 0 : undefined });
}

/** Strict decimal / grouping syntax: no exponent, negatives, discarded precision or foreign currencies. */
export function parseValue(input: string, currency: string, dashState?: "blank" | "na"): MinorRateValue | undefined {
  const { formatter, digits, scale } = currencyFormat(currency);
  let text = input.trim();
  if (!text || /^blank$/i.test(text)) return BLANK;
  if (/^(?:na|n\/a)$/i.test(text)) return { state: "na" };
  if (/^free$/i.test(text)) return { state: "free" };
  if (/^[-–—]$/.test(text)) return dashState ? { state: dashState } : undefined;
  const symbol = formatter.formatToParts(0n).find((part) => part.type === "currency")?.value;
  for (const prefix of [currency, symbol, ...(currency === "INR" ? ["Rs.", "Rs"] : [])]) {
    if (prefix && text.toLowerCase().startsWith(prefix.toLowerCase())) { text = text.slice(prefix.length).trim(); break; }
  }
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(text)) return undefined;
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > digits) return undefined;
  return { state: "price", amountMinor: BigInt(whole.replaceAll(",", "")) * scale + BigInt(fraction.padEnd(digits, "0") || "0") };
}

export function copyValues(rows: (MinorRateValue | undefined)[][], currency: string): string {
  return rows.map((row) => row.map((value) => !value || value.state === "blank" ? "Blank" : draftValue(value, currency)).join("\t")).join("\n");
}

/** Percent text → signed integer basis points. No floating point, at most two decimal places. */
export function parsePercent(input: string): bigint | undefined {
  const text = input.trim().replace(/%$/, "").trim();
  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(text)) return undefined;
  const negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace(/^[+-]/, "").split(".");
  const result = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return negative ? -result : result;
}

/** Nonnegative rates; round half up exactly once at the minor-unit boundary. */
export function adjustValue(value: MinorRateValue, basisPoints: bigint): MinorRateValue | undefined {
  if (value.state !== "price") return value;
  if (basisPoints < -10000n || value.amountMinor < 0n) return undefined;
  return { state: "price", amountMinor: (value.amountMinor * (10000n + basisPoints) + 5000n) / 10000n };
}
