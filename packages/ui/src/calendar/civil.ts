// Civil-date arithmetic for calendars. A civil date is "YYYY-MM-DD" with no time zone (a departure
// date, a due date). Every helper here works on UTC calendar fields only, so results never depend on
// the browser's time zone or DST transitions. Nothing here produces user-facing text: formatting
// goes through @paryatech/format.

const CIVIL = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** True for a well-formed civil date string ("2026-09-27"). */
export function isCivilDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = CIVIL.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return date.getUTCFullYear() === Number(y) && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
}

function utc(civil: string): Date {
  const match = CIVIL.exec(civil);
  if (!match) throw new TypeError(`Expected a civil date YYYY-MM-DD: ${civil}`);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function civilOf(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(civil: string, days: number): string {
  return civilOf(new Date(utc(civil).getTime() + days * DAY_MS));
}

/** Moves by whole months, clamping the day (31 Jan + 1 month → 28/29 Feb). */
export function addMonths(civil: string, months: number): string {
  const date = utc(civil);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), last));
  return civilOf(target);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayIndex(civil: string): number {
  return utc(civil).getUTCDay();
}

export function startOfWeek(civil: string, weekStartsOn: 0 | 1 = 0): string {
  const offset = (weekdayIndex(civil) - weekStartsOn + 7) % 7;
  return addDays(civil, -offset);
}

/** "2026-09" for any date in September 2026. */
export const monthKey = (civil: string): string => civil.slice(0, 7);
export const monthStart = (civil: string): string => `${civil.slice(0, 7)}-01`;
export const sameMonth = (a: string, b: string): boolean => a.slice(0, 7) === b.slice(0, 7);
export const dayOfMonth = (civil: string): number => Number(civil.slice(8, 10));

/** Consecutive civil dates starting at `from`. */
export function dateRange(from: string, count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(from, i));
}

/** Weeks (7 civil dates each) covering the month of `civil`, including leading/trailing days. */
export function monthWeeks(civil: string, weekStartsOn: 0 | 1 = 0): string[][] {
  const first = monthStart(civil);
  const next = addMonths(first, 1);
  const start = startOfWeek(first, weekStartsOn);
  const weeks: string[][] = [];
  for (let day = start; day < next || weeks.length === 0;) {
    const week = dateRange(day, 7);
    weeks.push(week);
    day = addDays(day, 7);
  }
  return weeks;
}

/**
 * Today's civil date in a time zone (default Asia/Kolkata, the Paryatech workspace zone).
 * Pass a fixed `today` to calendar components in tests and fixtures instead.
 */
export function todayCivil(timeZone = "Asia/Kolkata", now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
