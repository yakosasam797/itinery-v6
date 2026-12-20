import { createFormatters, INDIAN_FORMAT_DEFAULTS } from "@paryatech/format";
import type { ChartValueFormat } from "./types";

type Formatters = ReturnType<typeof createFormatters>;

const cache = new Map<string, Formatters>();

function fmt(currency?: string): Formatters {
  const key = currency ?? "";
  let value = cache.get(key);
  if (!value) {
    value = createFormatters(currency ? { currency } : {});
    cache.set(key, value);
  }
  return value;
}

/** Percent values are percentage points (18.4 → "18.4%"), rounded to one decimal. */
function percent(value: number): string {
  return `${fmt().number(Math.round(value * 10) / 10)}%`;
}

/** Exact value for tooltips, legends and the data table: "₹4,20,100", "1,240", "18.4%". */
export function formatChartValue(value: number, format: ChartValueFormat, currency?: string): string {
  if (format === "money") return fmt(currency).money(value, { minimumFractionDigits: 0 });
  if (format === "percent") return percent(value);
  return fmt().number(value);
}

/** Short value for axis ticks and centre totals: "₹4.2L", "₹1.2Cr", "1,240", "18%". */
export function formatChartTick(value: number, format: ChartValueFormat, currency?: string): string {
  if (format === "money") return fmt(currency).compactMoney(value);
  if (format === "percent") return percent(value);
  return fmt().number(value);
}

// ---- periods -------------------------------------------------------------------------

const MONTH = /^(\d{4})-(\d{2})$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export type PeriodKind = "month" | "day" | "other";

export function periodKind(x: string): PeriodKind {
  if (MONTH.test(x)) return "month";
  if (DAY.test(x)) return "day";
  return "other";
}

// @paryatech/format has no month formatter yet (DS gap, reported). Same locale, the same
// UTC anchoring for civil values and the same "Sept" → "Sep" tidy as the format package.
const { locale } = INDIAN_FORMAT_DEFAULTS;
const monthYear = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" });
const monthOnly = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
const tidy = (text: string) => text.replace(/\bSept\b/g, "Sep");

function monthDate(x: string): Date {
  return new Date(`${x}-15T12:00:00.000Z`);
}

/** Full period label for tooltips and tables: "Sep 2026", "12 Sep 2026". Other strings pass through. */
export function formatPeriod(x: string): string {
  const kind = periodKind(x);
  if (kind === "month") return tidy(monthYear.format(monthDate(x)));
  if (kind === "day") return fmt().date(x);
  return x;
}

/**
 * Axis tick label: "Sep" / "12 Sep". When the periods span more than one calendar year,
 * the first tick and every January carry the year ("Jan 2026") so the axis stays unambiguous.
 */
export function formatPeriodTick(x: string, spansYears: boolean, isFirst: boolean): string {
  const kind = periodKind(x);
  if (kind === "month") {
    const withYear = spansYears && (isFirst || x.endsWith("-01"));
    return tidy((withYear ? monthYear : monthOnly).format(monthDate(x)));
  }
  if (kind === "day") {
    const withYear = spansYears && (isFirst || x.endsWith("-01-01"));
    return withYear ? fmt().date(x) : fmt().dayMonth(x);
  }
  return x;
}

/** Sorted unique periods across series (ISO strings sort chronologically). */
export function sortedPeriods(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

export function spansYears(periods: readonly string[]): boolean {
  if (periods.length < 2) return false;
  return periods[0]!.slice(0, 4) !== periods[periods.length - 1]!.slice(0, 4);
}

/** "Oct 2025 – Sep 2026" for summaries. */
export function formatPeriodRange(periods: readonly string[]): string {
  if (periods.length === 0) return "";
  if (periods.length === 1) return formatPeriod(periods[0]!);
  return `${formatPeriod(periods[0]!)} – ${formatPeriod(periods[periods.length - 1]!)}`;
}

/** Share of a total as "42%" (whole percent; "<1%" for tiny non-zero shares). */
export function formatShare(part: number, total: number): string {
  if (total <= 0) return "0%";
  const share = (part / total) * 100;
  if (share > 0 && share < 1) return "<1%";
  return `${fmt().number(Math.round(share))}%`;
}

// ---- privacy screen (maskValues) -----------------------------------------------------

/** Visible stand-in for a masked value (tooltips, BarList value column). Spoken as MASKED_SPOKEN. */
export const MASKED_VALUE = "••••";
/** Screen-reader text for a masked value, the same wording as Money `masked`. */
export const MASKED_SPOKEN = "Amount hidden";
/** Data-table cell for a masked value. */
export const MASKED_CELL = "Hidden";
