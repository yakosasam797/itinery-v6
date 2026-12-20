import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";
import { devWarn } from "../shared/dev";
import { formatters } from "../shared/format";

export interface DateTextProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** "YYYY-MM-DD" civil date (travel dates, due dates) or an offset-qualified instant ("2026-09-17T09:50:00Z"). */
  value: string;
  /** Add the time for instants: "17 Sep 2026, 15:20". Civil dates have no time and ignore this. */
  withTime?: boolean;
  /** Show "3 months ago" for instants; the absolute date is the tooltip. */
  relative?: boolean;
  /** Mono tabular figures, for data-dense contexts. Default false (inherits the surrounding font). */
  mono?: boolean;
  /**
   * Reference point for `relative`: an offset-qualified instant, or a "YYYY-MM-DD" workspace today read as
   * 12:00 Asia/Kolkata. Pins "2 hours ago" for demos, tests and screenshots. Default: the current time.
   */
  now?: string;
}

const CIVIL = /^\d{4}-\d{2}-\d{2}$/;

/** A civil workspace "today" becomes midday in Asia/Kolkata (fixed +05:30, no DST); instants pass through. */
function referenceInstant(now: string | undefined): string | undefined {
  if (now == null) return undefined;
  return CIVIL.test(now) ? `${now}T12:00:00+05:30` : now;
}

function describe(value: string, withTime: boolean, relative: boolean, now?: string): { text: string; title?: string } {
  const format = formatters();
  const civil = CIVIL.test(value);
  if (civil) return { text: format.date(value) };
  const absolute = withTime || relative ? format.dateTime(value) : format.date(value);
  if (relative) {
    const reference = referenceInstant(now);
    return { text: reference ? format.relativeTime(value, reference) : format.relativeTime(value), title: absolute };
  }
  return { text: absolute };
}

/** A date or instant formatted with Indian defaults inside a `<time>` element. */
export function DateText({ value, withTime = false, relative = false, mono = false, now, className, ...rest }: DateTextProps) {
  let text = value;
  let title: string | undefined;
  try {
    ({ text, title } = describe(value, withTime, relative, now));
  } catch {
    devWarn(`DateText received "${value}", which is neither a YYYY-MM-DD date nor an offset-qualified instant.`);
  }
  return (
    <time className={cx("pt-date-text", mono && "pt-date-text--mono", className)} dateTime={value} title={title} {...rest}>
      {text}
    </time>
  );
}
