import { createFormatters } from "@paryatech/format";
import type { Noun } from "./types";

// Internal display helpers for the data area. All numbers, money and dates go through
// @paryatech/format with the Indian defaults (en-IN, INR, Asia/Kolkata).

const byCurrency = new Map<string, ReturnType<typeof createFormatters>>();

export function formattersFor(currency = "INR") {
  let formatters = byCurrency.get(currency);
  if (!formatters) {
    formatters = createFormatters({ currency });
    byCurrency.set(currency, formatters);
  }
  return formatters;
}

/** "₹3,00,000" — Indian grouping, paise only when non-zero. */
export function formatMoney(amount: number, currency = "INR"): string {
  // @paryatech/format always prints two fraction digits; tables drop a zero fraction.
  return formattersFor(currency).money(amount).replace(/[.,]00(?=\D*$)/, "");
}

export function formatNumber(value: number): string {
  return formattersFor().number(value);
}

/** "12 Dec 2026". Civil YYYY-MM-DD dates are not shifted by timezone. Unparseable input is shown as-is. */
export function formatDate(value: string): string {
  try {
    return formattersFor().date(value);
  } catch {
    return value;
  }
}

/**
 * "12–16 Dec 2026" / "28 Dec 2026 – 3 Jan 2027" via @paryatech/format dateRange. Falls back
 * to two formatted dates when the pair cannot form a range (mixed kinds, reversed).
 */
export function formatDateRange(from: string, to: string): string {
  try {
    return formattersFor().dateRange(from, to);
  } catch {
    return `${formatDate(from)} – ${formatDate(to)}`;
  }
}

export function plural(count: number, noun: Noun): string {
  return count === 1 ? noun.one : noun.other;
}

/** "2 vendors" with en-IN grouping. */
export function countLabel(count: number, noun: Noun): string {
  return `${formatNumber(count)} ${plural(count, noun)}`;
}
