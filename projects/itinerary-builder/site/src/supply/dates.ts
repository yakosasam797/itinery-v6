import type { DateRange, Season, Weekday } from "./types";

const dayMs = 86_400_000;
const weekdays: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function isCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

export function addDays(date: string, days: number): string {
  if (!isCivilDate(date) || !Number.isSafeInteger(days)) return "";
  const next = new Date(Date.parse(date) + days * dayMs);
  return Number.isFinite(next.getTime()) &&
    next.getUTCFullYear() < 10000 &&
    next.getUTCFullYear() >= 0
    ? next.toISOString().slice(0, 10)
    : "";
}

export const daysBetween = (from: string, to: string): number =>
  isCivilDate(from) && isCivilDate(to)
    ? (Date.parse(to) - Date.parse(from)) / dayMs
    : NaN;

export const validRange = ({ from, to }: DateRange): boolean =>
  isCivilDate(from) && isCivilDate(to) && from <= to;

export const containsDate = ({ from, to }: DateRange, date: string): boolean =>
  validRange({ from, to }) && from <= date && date <= to;

export const weekday = (date: string): Weekday =>
  weekdays[new Date(date).getUTCDay()];

export function dateLabel(date: string): string {
  return isCivilDate(date)
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }).format(new Date(date))
    : date || "the requested date";
}

export function nextYear(date: string): string {
  const year = Number(date.slice(0, 4)) + 1;
  const shifted = String(year).padStart(4, "0") + date.slice(4);
  // A leap-day tariff rolls forward to the final day of February.
  return date.endsWith("-02-29") && !isCivilDate(shifted)
    ? shifted.slice(0, 8) + "28"
    : shifted;
}

export function periodConflicts(seasons: readonly Season[]): string[] {
  const spans = seasons.flatMap((season) =>
    season.ranges.map((range) => ({ season, range })),
  );
  const issues: string[] = [];
  for (const [index, { season, range }] of spans.entries()) {
    if (!validRange(range)) {
      issues.push("Invalid dates for " + season.name + ".");
      continue;
    }
    for (const other of spans.slice(index + 1)) {
      const next = other.range;
      if (!validRange(next) || range.to < next.from || next.to < range.from)
        continue;
      const identical = range.from === next.from && range.to === next.to;
      const nested =
        (range.from <= next.from && range.to >= next.to) ||
        (next.from <= range.from && next.to >= range.to);
      if (identical || !nested) {
        issues.push(
          "Conflicting dates for " +
            season.name +
            " and " +
            other.season.name +
            ".",
        );
      }
    }
  }
  return [...new Set(issues)];
}

export function resolvePeriod<T extends Season>(
  seasons: readonly T[],
  date: string,
): T | undefined {
  return seasons
    .flatMap((season) =>
      season.ranges
        .filter((range) => containsDate(range, date))
        .map((range) => ({ season, width: daysBetween(range.from, range.to) })),
    )
    .sort((a, b) => a.width - b.width)[0]?.season;
}
