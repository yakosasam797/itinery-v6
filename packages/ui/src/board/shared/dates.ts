// Civil-date helpers for board time signals. Dates are YYYY-MM-DD (never shifted by time zone).

const CIVIL = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86_400_000;

/** Today as a civil date in the workspace time zone (default Asia/Kolkata). */
export function workspaceToday(timeZone = "Asia/Kolkata", now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD; this is an ISO date key, not user-facing text.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function utcDay(value: string): number {
  const match = CIVIL.exec(value);
  if (!match) throw new RangeError(`Expected a YYYY-MM-DD civil date, got "${value}"`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function civilDaysBetween(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / DAY);
}
