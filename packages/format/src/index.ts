/** A point on the UTC timeline: a Date, epoch milliseconds, or offset-qualified ISO timestamp. */
export type InstantInput = Date | number | string;

/** A timezone-free ISO calendar date, or an instant to display in the configured timezone. */
export type DateInput = InstantInput;

export interface FormatLocaleConfig {
  locale?: string;
  currency?: string;
  /** Domain currency exponent when authoritative ISO metadata differs from ICU defaults. */
  currencyMinorDigits?: 0 | 1 | 2 | 3 | 4;
  timeZone?: string;
}

export const INDIAN_FORMAT_DEFAULTS = Object.freeze({
  locale: "en-IN",
  currency: "INR",
  timeZone: "Asia/Kolkata",
});

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const OFFSET_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/;

function calendarDate(value: string): Date {
  const match = CALENDAR_DATE.exec(value);
  if (!match) throw new TypeError(`Expected an ISO calendar date (YYYY-MM-DD): ${value}`);

  const parsed = new Date(`${value}T12:00:00.000Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.getUTCFullYear() !== Number(match[1]) ||
    parsed.getUTCMonth() + 1 !== Number(match[2]) ||
    parsed.getUTCDate() !== Number(match[3])
  ) {
    throw new TypeError(`Invalid calendar date: ${value}`);
  }
  return parsed;
}

function instant(value: InstantInput): Date {
  if (typeof value === "string") {
    const match = OFFSET_TIMESTAMP.exec(value);
    if (!match) {
      throw new TypeError("An instant string must include seconds and a Z or ±HH:mm offset");
    }
    calendarDate(match[1]!);
    if (
      Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59 ||
      (match[6] !== "Z" && (Number(match[8]) > 23 || Number(match[9]) > 59))
    ) {
      throw new TypeError(`Invalid instant: ${value}`);
    }
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError("Epoch milliseconds must be finite");
  }
  const parsed = value instanceof Date ? value : typeof value === "number" ? new Date(value) : new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new TypeError(`Invalid instant: ${String(value)}`);
  return parsed;
}

/** Options for `money`. */
export interface MoneyFormatOptions {
  /**
   * Omitted or `2` keeps the currency's default digits (INR/USD 2, JPY 0, KWD 3).
   * `0` drops the fraction only for whole amounts: "₹4,20,100" but "₹4,20,100.50".
   */
  minimumFractionDigits?: 0 | 2;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function finiteNumber(value: number | bigint): number | bigint {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError("Numbers to format must be finite");
  }
  return value;
}

// TS's ES2022.Intl types predate ECMA-402's exact decimal-string input.
function decimalParts(formatter: Intl.NumberFormat, value: string): Intl.NumberFormatPart[] {
  return (formatter.formatToParts as (value: number | bigint | string) => Intl.NumberFormatPart[])(value);
}

const exactDecimalStrings = decimalParts(new Intl.NumberFormat("en-US", {
  useGrouping: false, maximumFractionDigits: 2,
}), "9007199254740993.01").map((part) => part.value).join("") === "9007199254740993.01";

function decimalAmount(value: string, exponent: number) {
  const parts = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (!parts || parts[0] !== value || (parts[3]?.length ?? 0) > exponent) {
    throw new TypeError("Expected canonical decimal major units within currency precision");
  }
  const fraction = parts[3] ?? "";
  const whole = !/[1-9]/.test(fraction);
  if (parts[1] && parts[2] === "0" && whole) {
    throw new TypeError("Negative zero is not canonical money");
  }
  return { integer: BigInt(`${parts[1]}${parts[2]}`), negative: parts[1] === "-", fraction, whole };
}

/**
 * Display-only Indian defaults. Keep raw dates, amounts, and currency codes in
 * domain data; do not parse localized output back into business values.
 */
export function createFormatters(config: FormatLocaleConfig = {}) {
  const locale = config.locale ?? INDIAN_FORMAT_DEFAULTS.locale;
  const currency = config.currency ?? INDIAN_FORMAT_DEFAULTS.currency;
  const timeZone = config.timeZone ?? INDIAN_FORMAT_DEFAULTS.timeZone;
  const dateOptions: Intl.DateTimeFormatOptions = {
    day: "numeric", month: "short", year: "numeric",
  };
  // Civil dates have no timezone. UTC is only an implementation anchor here.
  const civilDateFormatter = new Intl.DateTimeFormat(locale, { ...dateOptions, timeZone: "UTC" });
  const zonedDateFormatter = new Intl.DateTimeFormat(locale, { ...dateOptions, timeZone });
  const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
    ...dateOptions, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  });
  const currencyDigits = config.currencyMinorDigits;
  if (currencyDigits !== undefined && (!Number.isInteger(currencyDigits) || currencyDigits < 0 || currencyDigits > 4)) {
    throw new RangeError("Currency minor digits must be an integer from 0 to 4");
  }
  const moneyFormatter = new Intl.NumberFormat(locale, {
    style: "currency", currency,
    ...(currencyDigits === undefined ? {} : { minimumFractionDigits: currencyDigits, maximumFractionDigits: currencyDigits }),
  });
  const wholeMoneyFormatter = new Intl.NumberFormat(locale, {
    style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
  });
  const compactMoneyFormatter = new Intl.NumberFormat(locale, {
    style: "currency", currency, notation: "compact",
  });
  const numberFormatter = new Intl.NumberFormat(locale);
  const fileSizeFormatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const civilDayMonthFormatter = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const zonedDayMonthFormatter = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone });
  const timeFormatter = new Intl.DateTimeFormat(locale, {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  });
  // ICU collapses ranges and may drop 2-digit padding inconsistently, so ranges use numeric days.
  const rangeOptions: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  const civilRangeFormatter = new Intl.DateTimeFormat(locale, { ...rangeOptions, timeZone: "UTC" });
  const zonedRangeFormatter = new Intl.DateTimeFormat(locale, { ...rangeOptions, timeZone });
  const relativeFormatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const longOptions: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  const civilLongFormatter = new Intl.DateTimeFormat(locale, { ...longOptions, timeZone: "UTC" });
  const zonedLongFormatter = new Intl.DateTimeFormat(locale, { ...longOptions, timeZone });
  // en-IN abbreviates September as "Sept"; Paryatech uses three-letter months everywhere ("27 Sep 2026").
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" });
  const dayLabelOptions: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
  const civilDayLabelFormatter = new Intl.DateTimeFormat(locale, { ...dayLabelOptions, timeZone: "UTC" });
  const zonedDayLabelFormatter = new Intl.DateTimeFormat(locale, { ...dayLabelOptions, timeZone });
  const percentFormatter = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const tidy = (text: string) => text.replace(/\bSept\b/g, "Sep");

  const isCivil = (value: DateInput): value is string => typeof value === "string" && CALENDAR_DATE.test(value);

  /** Major units; exact decimal strings are validated against the configured currency exponent. */
  function money(value: number | bigint, options?: MoneyFormatOptions): string;
  function money(value: string, options?: MoneyFormatOptions): string;
  function money(value: number | bigint | string, options?: MoneyFormatOptions): string;
  function money(value: number | bigint | string, options: MoneyFormatOptions = {}): string {
    if (typeof value !== "string") {
      const amount = finiteNumber(value);
      return options.minimumFractionDigits === 0 && (typeof amount === "bigint" || Number.isInteger(amount))
        ? wholeMoneyFormatter.format(amount)
        : moneyFormatter.format(amount);
    }
    const exponent = moneyFormatter.resolvedOptions().maximumFractionDigits!;
    const amount = decimalAmount(value, exponent);
    const formatter = options.minimumFractionDigits === 0 && amount.whole ? wholeMoneyFormatter : moneyFormatter;
    if (exactDecimalStrings) {
      const parts = decimalParts(formatter, value);
      if (!parts.some((part) => part.type === "infinity")) return parts.map((part) => part.value).join("");
    }
    // Older engines coerce strings to Number. Keep grouping, signs and currency placement from Intl BigInt parts.
    // A literal -0 supplies only the sign of negative sub-unit amounts; it never represents their magnitude.
    const integer = amount.negative && amount.integer === 0n ? -0 : amount.integer;
    const digits = new Map(Array.from("0123456789", (digit) => [digit, numberFormatter.format(BigInt(digit))]));
    const fraction = amount.fraction.padEnd(exponent, "0").replace(/\d/g, (digit) => digits.get(digit)!);
    return formatter.formatToParts(integer).map((part) => part.type === "fraction" ? fraction : part.value).join("");
  }

  return {
    /** YYYY-MM-DD is a civil date; Date, epoch milliseconds and offset timestamps are instants. */
    date(value: DateInput): string {
      return tidy(
        typeof value === "string" && CALENDAR_DATE.test(value)
          ? civilDateFormatter.format(calendarDate(value))
          : zonedDateFormatter.format(instant(value)),
      );
    },
    /** Long civil or zoned date with weekday: "Sunday, 27 September 2026" (page descriptions, greetings). */
    longDate(value: DateInput): string {
      return isCivil(value) ? civilLongFormatter.format(calendarDate(value)) : zonedLongFormatter.format(instant(value));
    },
    /** Only accepts an instant, never a timezone-free calendar date or local timestamp. */
    dateTime(value: InstantInput): string {
      return tidy(dateTimeFormatter.format(instant(value)));
    },
    money,
    /** Short money for KPIs and chips, Indian units: "₹4.2L", "₹1.2Cr". Never for invoices or totals. */
    compactMoney(value: number | bigint): string {
      return compactMoneyFormatter.format(finiteNumber(value));
    },
    /** Day and month without the year ("17 Sep"), for timelines grouped within a year. */
    dayMonth(value: DateInput): string {
      return tidy(
        isCivil(value)
          ? civilDayMonthFormatter.format(calendarDate(value))
          : zonedDayMonthFormatter.format(instant(value)),
      );
    },
    /** 24-hour time of an instant in the configured timezone: "15:20". */
    time(value: InstantInput): string {
      return timeFormatter.format(instant(value));
    },
    /**
     * A date range with shared parts collapsed: "12–16 Dec 2026", "28 Nov – 16 Dec 2026".
     * Both ends must be civil dates, or both instants. The end must not precede the start.
     */
    dateRange(from: DateInput, to: DateInput): string {
      const civil = isCivil(from);
      if (civil !== isCivil(to)) {
        throw new TypeError("A date range needs two calendar dates or two instants, not one of each");
      }
      const start = civil ? calendarDate(from as string) : instant(from);
      const end = civil ? calendarDate(to as string) : instant(to);
      if (end.getTime() < start.getTime()) throw new RangeError("A date range cannot end before it starts");
      return tidy((civil ? civilRangeFormatter : zonedRangeFormatter).formatRange(start, end));
    },
    /**
     * How long ago (or until) an instant is, relative to `now` (default: the current time):
     * "now", "5 minutes ago", "yesterday", "3 months ago", "in 2 days".
     */
    relativeTime(value: InstantInput, now: InstantInput = Date.now()): string {
      const diff = instant(value).getTime() - instant(now).getTime();
      const abs = Math.abs(diff);
      if (abs < MINUTE) return relativeFormatter.format(0, "second");
      if (abs < HOUR) return relativeFormatter.format(Math.round(diff / MINUTE), "minute");
      if (abs < DAY) return relativeFormatter.format(Math.round(diff / HOUR), "hour");
      if (abs < 7 * DAY) return relativeFormatter.format(Math.round(diff / DAY), "day");
      if (abs < 30 * DAY) return relativeFormatter.format(Math.round(diff / (7 * DAY)), "week");
      if (abs < 365 * DAY) return relativeFormatter.format(Math.round(diff / (30.4375 * DAY)), "month");
      return relativeFormatter.format(Math.round(diff / (365.25 * DAY)), "year");
    },
    /** File size in binary units with one decimal: "860 B", "12.4 KB", "3.2 MB". */
    fileSize(bytes: number): string {
      finiteNumber(bytes);
      if (bytes < 0) throw new RangeError("A file size cannot be negative");
      const units = ["B", "KB", "MB", "GB", "TB"];
      let size = bytes;
      let unit = 0;
      while (size >= 1024 && unit < units.length - 1) {
        size /= 1024;
        unit += 1;
      }
      return `${unit === 0 ? numberFormatter.format(size) : fileSizeFormatter.format(size)} ${units[unit]}`;
    },
    /** Calendar month from "YYYY-MM" or "YYYY-MM-DD": "Sep 2026" (chart axes, period labels). */
    month(value: string): string {
      const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
      if (!match) throw new TypeError(`Expected YYYY-MM or YYYY-MM-DD: ${value}`);
      return tidy(monthFormatter.format(calendarDate(`${match[1]}-${match[2]}-01`)));
    },
    /** Short weekday day label for agendas and calendars: "Sun, 27 Sep". */
    dayLabel(value: DateInput): string {
      return tidy(isCivil(value) ? civilDayLabelFormatter.format(calendarDate(value)) : zonedDayLabelFormatter.format(instant(value)));
    },
    /** Ratio as a percentage with up to one decimal: 0.166 → "16.6%". Pass a ratio, not a percent. */
    percent(ratio: number): string {
      return percentFormatter.format(finiteNumber(ratio) as number);
    },
    number(value: number | bigint): string {
      return numberFormatter.format(finiteNumber(value));
    },
  };
}
