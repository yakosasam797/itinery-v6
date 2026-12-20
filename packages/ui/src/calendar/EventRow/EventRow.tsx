import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { Avatar } from "../../primitives";
import { StatusBadge } from "../../domain";
import { Money } from "../../content";
import { cx } from "../../utils/cx";
import { daysBetween } from "../civil";
import { EVENT_KINDS, eventDays, eventState, eventStatusLabel, eventTimeText } from "../events";
import type { CalendarEvent } from "../events";

const fmt = createFormatters(); // en-IN, INR, Asia/Kolkata

export interface EventRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  event: CalendarEvent;
  /** Civil today, for overdue/settled states. */
  today: string;
  /**
   * `day` (default): the row sits under a day heading, so the time column shows the time or
   * "Departs"/"Due". `overdue`: the time column shows the date and how late it is.
   */
  context?: "day" | "overdue";
  /** Makes the title a button covering the row (also Enter/Space). Ignored when `event.href` is set. */
  onOpen?: (event: CalendarEvent) => void;
  /** Trailing controls, e.g. `<IconButton icon="more-vertical" size="sm" variant="ghost" label=… />`. Stay clickable above the row target. */
  actions?: ReactNode;
}

/**
 * One agenda line: time · kind tile · title + meta · status · amount · owner · actions.
 * Overdue rows turn danger, settled rows go quiet, tentative (pending/on hold) rows get a dashed tile.
 */
export function EventRow({ event, today, context = "day", onOpen, actions, className, ...rest }: EventRowProps) {
  const meta = EVENT_KINDS[event.kind];
  const state = eventState(event, today);
  const metaId = useId();
  const late = context === "overdue" ? Math.max(0, daysBetween(event.start, today)) : 0;
  const days = eventDays(event);
  const status = eventStatusLabel(event);

  const time =
    context === "overdue" ? (
      <>
        <span className="pt-event-row__time-main">{fmt.dayMonth(event.start)}</span>
        <span className="pt-event-row__time-sub">{late === 1 ? "1 day late" : `${fmt.number(late)} days late`}</span>
      </>
    ) : event.startTime ? (
      <span className="pt-event-row__time-main" data-mono="true">
        {event.startTime}{event.endTime && <><wbr />–{event.endTime}</>}
      </span>
    ) : (
      <>
        <span className="pt-event-row__time-main">{meta.allDayText}</span>
        {days != null && <span className="pt-event-row__time-sub">{`${fmt.number(days)} days`}</span>}
      </>
    );

  const when = context === "overdue" ? `${fmt.date(event.start)}, ${late === 1 ? "1 day" : `${fmt.number(late)} days`} late` : eventTimeText(event);
  const label = [`${meta.label}: ${event.title}`, when, status, event.amount != null ? fmt.money(event.amount, { minimumFractionDigits: 0 }) : null]
    .filter(Boolean)
    .join(", ");

  const title = event.href ? (
    <a className="pt-event-row__open" href={event.href} aria-label={label} aria-describedby={event.meta || event.code ? metaId : undefined}>
      {event.title}
    </a>
  ) : onOpen ? (
    <button
      type="button"
      className="pt-event-row__open"
      aria-label={label}
      aria-describedby={event.meta || event.code ? metaId : undefined}
      onClick={() => onOpen(event)}
    >
      {event.title}
    </button>
  ) : (
    <span className="pt-event-row__title-text">{event.title}</span>
  );

  return (
    <div
      className={cx("pt-event-row", className)}
      data-tone={state === "overdue" ? "danger" : state === "settled" || state === "cancelled" ? "done" : meta.tone}
      data-state={state === "default" ? undefined : state}
      data-interactive={event.href || onOpen ? "true" : undefined}
      data-kind={event.kind}
      {...rest}
    >
      <div className="pt-event-row__grid">
        <span className="pt-event-row__time">{time}</span>
        <span className="pt-event-row__tile" aria-hidden="true">
          <Icon name={meta.icon} size="sm" />
        </span>
        <span className="pt-event-row__main">
          <span className="pt-event-row__title">{title}</span>
          {(event.meta || event.code) && (
            <span className="pt-event-row__meta" id={metaId}>
              {event.meta}
              {event.meta && event.code && <span aria-hidden="true"> · </span>}
              {event.code && <span className="pt-event-row__code">{event.code}</span>}
            </span>
          )}
        </span>
        {(event.status || event.amount != null || event.owner) && (
          <span className="pt-event-row__end">
            {event.status && <StatusBadge domain={event.status.domain} status={event.status.key} size="sm" />}
            {event.amount != null && <Money className="pt-event-row__amount" value={event.amount} tone={state === "overdue" ? "danger" : "default"} />}
            {event.owner && (
              <Avatar className="pt-event-row__owner" name={event.owner.name} src={event.owner.avatarSrc} size="xs" tone="person" title={event.owner.name} />
            )}
          </span>
        )}
        {actions != null && <span className="pt-event-row__actions">{actions}</span>}
      </div>
    </div>
  );
}
