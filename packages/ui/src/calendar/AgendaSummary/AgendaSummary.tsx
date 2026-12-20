import type { HTMLAttributes } from "react";
import { createFormatters } from "@paryatech/format";
import { ItemList, Money } from "../../content";
import { cx } from "../../utils/cx";
import { addDays, todayCivil } from "../civil";
import { EVENT_KINDS, summarizeEvents } from "../events";
import type { CalendarEvent, CalendarEventKind } from "../events";

const fmt = createFormatters(); // en-IN, INR, Asia/Kolkata

export interface AgendaSummaryProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  events: readonly CalendarEvent[];
  /** Civil today. Default: today in Asia/Kolkata. */
  today?: string;
  /** Window length from today. Default 7 ("Next 7 days"). */
  days?: number;
  /** Rows, in order. Default: departures, returns, payments due, tasks. */
  kinds?: CalendarEventKind[];
}

const DEFAULT_KINDS: CalendarEventKind[] = ["departure", "return", "payment", "task"];

/**
 * "Next 7 days" at a glance: one ruled row per event kind with its count (payments: the total
 * due) and the next date. Put it in `<Panel title="Next 7 days" padding="none">`. Cancelled events are not counted.
 */
export function AgendaSummary({ events, today: todayProp, days = 7, kinds = DEFAULT_KINDS, className, ...rest }: AgendaSummaryProps) {
  const today = todayProp ?? todayCivil();
  const summary = summarizeEvents(events, { from: today, to: addDays(today, Math.max(1, days) - 1) });
  return (
    <ItemList
      {...rest}
      className={cx("pt-agenda-summary", className)}
      items={kinds.map((kind) => {
        const row = summary[kind];
        const meta = EVENT_KINDS[kind];
        const when = row.next == null ? null : row.next === today ? "Today" : fmt.dayLabel(row.next);
        const next = when == null ? "None scheduled" : row.next === today ? "Today" : `Next: ${when}`;
        return kind === "payment"
          ? {
              id: kind,
              icon: meta.icon,
              label: meta.pluralLabel,
              meta: row.count ? `${row.count === 1 ? "1 payment" : `${fmt.number(row.count)} payments`} · ${next}` : next,
              value: <Money value={row.amount} />,
            }
          : { id: kind, icon: meta.icon, label: meta.pluralLabel, meta: next, value: fmt.number(row.count), mono: true };
      })}
    />
  );
}
