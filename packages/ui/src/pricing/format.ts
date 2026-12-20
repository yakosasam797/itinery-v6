import { createFormatters } from "@paryatech/format";
import type { RateDateRange } from "./model";

// Display helpers for the pricing area. Everything goes through @paryatech/format with the
// Indian defaults (en-IN, INR, Asia/Kolkata).

const cache = new Map<string, ReturnType<typeof createFormatters>>();

export function pricingFormatters(currency = "INR") {
  let f = cache.get(currency);
  if (!f) {
    f = createFormatters({ currency });
    cache.set(currency, f);
  }
  return f;
}

/** "₹5,200" — paise only when non-zero. */
export const formatRate = (amount: number, currency?: string): string =>
  pricingFormatters(currency).money(amount, { minimumFractionDigits: 0 });

/** "13%" / "8.6%" / "-4%" (absolute value when `unsigned`). */
export function formatPercent(value: number, unsigned = false): string {
  const v = unsigned ? Math.abs(value) : value;
  return `${pricingFormatters().number(v)}%`;
}

/** Compact season chip text: "20 Dec – 5 Jan". Falls back to the raw input when unparseable. */
export function formatShortRange(range: RateDateRange): string {
  const f = pricingFormatters();
  try {
    return range.from === range.to ? f.dayMonth(range.from) : `${f.dayMonth(range.from)} – ${f.dayMonth(range.to)}`;
  } catch {
    return `${range.from} – ${range.to}`;
  }
}

/** Full range with years for titles and accessible names: "20 Dec 2026 – 5 Jan 2027". */
export function formatLongRange(range: RateDateRange): string {
  const f = pricingFormatters();
  try {
    return range.from === range.to ? f.date(range.from) : f.dateRange(range.from, range.to);
  } catch {
    return `${range.from} – ${range.to}`;
  }
}
