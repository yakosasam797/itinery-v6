import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode, RefObject } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { Button, Skeleton, useHeadingLevel } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { EmptyState } from "../../data";
import { cx } from "../../utils/cx";
import { addDays, todayCivil } from "../civil";
import { EVENT_KINDS, EVENT_KIND_IDS, groupAgenda, resolveRange } from "../events";
import type { AgendaRange, CalendarEvent, CalendarEventKind } from "../events";
import { EventRow } from "../EventRow/EventRow";
import { MiniCalendar } from "../MiniCalendar/MiniCalendar";

const fmt = createFormatters(); // en-IN, INR, Asia/Kolkata

/** Width below which the agenda shows its own collapsed week navigator (phones, narrow columns). */
const NARROW = 640;

export type AgendaMarkerKind = "holiday" | "peak" | "blackout";

/** A labelled day or period shown in day headings: public holidays, peak season, blackouts. */
export interface AgendaMarker {
  start: string;
  /** Inclusive civil end for periods. */
  end?: string;
  label: string;
  kind: AgendaMarkerKind;
}

export interface AgendaProps<T extends CalendarEvent = CalendarEvent> extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  events: readonly T[];
  /** Civil today. Default: today in Asia/Kolkata. Pass a fixed value in fixtures and tests. */
  today?: string;
  /** `{ days: 7 }` (from today) or `{ from, to }`. Default 14 days from today. */
  range?: AgendaRange;
  /** Visible kinds (controlled). `[]` = all kinds. */
  kinds?: CalendarEventKind[];
  defaultKinds?: CalendarEventKind[];
  onKindsChange?: (kinds: CalendarEventKind[]) => void;
  /** Which kind chips to offer. Default: the kinds present in `events`, in EVENT_KIND_IDS order. `[]` hides the chips. */
  filterKinds?: CalendarEventKind[];
  /** Pin unsettled payments/tasks/follow-ups dated before today in an "Overdue" group. Default true. */
  showOverdue?: boolean;
  /** Day to scroll to (controlled); changing it scrolls that day's heading to the top. */
  selectedDate?: string | null;
  onSelectedDateChange?: (date: string) => void;
  /** `auto` (default): below 640px the agenda shows a collapsible week strip to jump between days. */
  navigator?: "auto" | "none";
  /**
   * `page` (default): the page scrolls and day headings stick to the top of the workspace.
   * `contained`: the day list scrolls inside the card (fits the viewport) so a rail navigator stays
   * in view while jumping. Narrow agendas always use page scroll.
   */
  scroll?: "page" | "contained";
  markers?: AgendaMarker[];
  onEventOpen?: (event: T) => void;
  /** Trailing controls per row, e.g. a `Menu` behind `<IconButton icon="more-vertical" size="sm" variant="ghost" />`. */
  renderEventActions?: (event: T) => ReactNode;
  loading?: boolean;
  /** Shown when `events` is empty: first-use, or no-results for the page's own filters (with "Clear filters"). */
  empty?: ReactNode;
  /** Trailing control in the chips row, e.g. `<FilterMenu groups={[owner, destination]} … />`. */
  filters?: ReactNode;
  /** Applied-filter row under the chips, e.g. `<FilterChips … />` (hidden while it renders nothing). */
  chips?: ReactNode;
  /** Accessible name of the agenda region. Default "Agenda". */
  label?: string;
}

/**
 * Day-grouped schedule: kind chips with counts, an "Overdue" group pinned on top, then one
 * section per day ("Today · Sun, 27 Sep", "Tomorrow · Mon, 28 Sep") with sticky headings.
 * Lists single-day occurrences on their `start` date. Mobile-first; its own card surface.
 */
export function Agenda<T extends CalendarEvent = CalendarEvent>({
  events,
  today: todayProp,
  range,
  kinds: kindsProp,
  defaultKinds = [],
  onKindsChange,
  filterKinds,
  showOverdue = true,
  selectedDate: selectedProp,
  onSelectedDateChange,
  navigator = "auto",
  scroll = "page",
  markers = [],
  onEventOpen,
  renderEventActions,
  loading = false,
  empty,
  filters,
  chips,
  label = "Agenda",
  className,
  ...rest
}: AgendaProps<T>) {
  const today = todayProp ?? todayCivil();
  const { from, to } = resolveRange(range, today);
  const [kindsState, setKindsState] = useState<CalendarEventKind[]>(defaultKinds);
  const kinds = kindsProp ?? kindsState;
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const selected = selectedProp !== undefined ? selectedProp : selectedState;
  const rootRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const width = useWidth(rootRef);
  const narrow = navigator === "auto" && width > 0 && width < NARROW;
  const Heading = `h${useHeadingLevel(2)}` as "h2";
  const idBase = useId();

  const all = useMemo(() => groupAgenda(events, { today, from, to, showOverdue }), [events, today, from, to, showOverdue]);
  const visibleEvents = useMemo(() => (kinds.length === 0 ? events : events.filter((e) => kinds.includes(e.kind))), [events, kinds]);
  const groups = useMemo(() => groupAgenda(visibleEvents, { today, from, to, showOverdue }), [visibleEvents, today, from, to, showOverdue]);

  const counts = useMemo(() => {
    const out = new Map<CalendarEventKind, number>();
    for (const e of [...all.overdue, ...all.days.flatMap((d) => d.events)]) out.set(e.kind, (out.get(e.kind) ?? 0) + 1);
    return out;
  }, [all]);
  const chipKinds = filterKinds ?? EVENT_KIND_IDS.filter((k) => events.some((e) => e.kind === k));
  const marks = useMemo(() => Object.fromEntries(groups.days.filter((d) => d.events.length > 0).map((d) => [d.date, d.events.length])), [groups]);

  const setKinds = (next: CalendarEventKind[]) => {
    const normalised = next.length >= chipKinds.length && chipKinds.every((k) => next.includes(k)) ? [] : next;
    if (kindsProp === undefined) setKindsState(normalised);
    onKindsChange?.(normalised);
  };
  const toggleKind = (kind: CalendarEventKind) => setKinds(kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind]);

  const pickDate = (date: string) => {
    if (selectedProp === undefined) setSelectedState(date);
    onSelectedDateChange?.(date);
  };

  // Scroll the chosen day's heading to the top when the selection changes (not on first render).
  const lastScrolled = useRef(selected);
  useEffect(() => {
    if (!selected || selected === lastScrolled.current) return;
    lastScrolled.current = selected;
    const target = groups.days.find((d) => d.date >= selected)?.date;
    const node = target ? rootRef.current?.querySelector<HTMLElement>(`[data-agenda-day="${target}"]`) : null;
    const behavior = prefersReducedMotion() ? "auto" : "smooth";
    const body = bodyRef.current;
    if (!node || !body) return;
    // Contained: scroll only the list, never the page (keeps a rail navigator in view).
    if (body.scrollHeight > body.clientHeight && getComputedStyle(body).overflowY !== "visible") {
      body.scrollTo({ top: node.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop, behavior });
    } else {
      node.scrollIntoView({ block: "start", behavior });
    }
  }, [selected, groups]);

  const dayTitle = (date: string) => {
    const text = fmt.dayLabel(date);
    const relative = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : null;
    return relative ? (
      <>
        <span className="pt-agenda__relative">{relative}</span>
        <span aria-hidden="true" className="pt-agenda__sep">
          ·
        </span>
        {text}
      </>
    ) : (
      text
    );
  };

  const row = (event: T, context: "day" | "overdue") => (
    <li key={`${context}-${event.id}`} className="pt-agenda__item">
      <EventRow
        event={event}
        today={today}
        context={context}
        onOpen={onEventOpen ? () => onEventOpen(event) : undefined}
        actions={renderEventActions?.(event)}
      />
    </li>
  );

  let body: ReactNode;
  if (loading) {
    body = <AgendaSkeleton />;
  } else if (events.length === 0) {
    body = (
      <div className="pt-agenda__state">
        {empty ?? (
          <EmptyState size="sm" icon="calendar" title="Nothing scheduled yet" description="Departures, payments due, tasks and meetings appear here by day." />
        )}
      </div>
    );
  } else if (groups.total === 0 && all.total > 0) {
    body = (
      <div className="pt-agenda__state">
        <EmptyState
          size="sm"
          variant="no-results"
          title="Nothing of these types in this period"
          description="Turn another event type on, or show every type."
          secondaryAction={
            <Button size="sm" variant="secondary" onClick={() => setKinds([])}>
              Show all types
            </Button>
          }
        />
      </div>
    );
  } else if (all.total === 0) {
    body = (
      <div className="pt-agenda__state">
        <EmptyState size="sm" icon="calendar-check" title="Nothing scheduled in this period" description={`${fmt.dateRange(from, to)} is clear.`} />
      </div>
    );
  } else {
    body = (
      <>
        {groups.overdue.length > 0 && (
          <section className="pt-agenda__day" data-overdue="true" aria-labelledby={`${idBase}-overdue`}>
            <div className="pt-agenda__day-head">
              <Heading className="pt-agenda__day-title" id={`${idBase}-overdue`}>
                <Icon name="alert-circle" size="sm" />
                Overdue
              </Heading>
              <Count n={groups.overdue.length} />
            </div>
            <ul className="pt-agenda__list" role="list">
              {groups.overdue.map((e) => row(e, "overdue"))}
            </ul>
          </section>
        )}
        {groups.days.map(({ date, events: dayEvents }) => {
          const headingId = `${idBase}-${date}`;
          const dayMarkers = markers.filter((m) => m.start <= date && (m.end ?? m.start) >= date);
          return (
            <section key={date} className="pt-agenda__day" data-agenda-day={date} data-today={date === today || undefined} aria-labelledby={headingId}>
              <div className="pt-agenda__day-head">
                <Heading className="pt-agenda__day-title" id={headingId}>
                  {dayTitle(date)}
                </Heading>
                {dayMarkers.map((m) => (
                  <span key={`${m.kind}-${m.label}`} className="pt-agenda__marker" data-kind={m.kind}>
                    {m.label}
                  </span>
                ))}
                {dayEvents.length > 0 && <Count n={dayEvents.length} />}
              </div>
              {dayEvents.length === 0 ? (
                <p className="pt-agenda__none">{kinds.length ? "Nothing of these types today." : "Nothing scheduled today."}</p>
              ) : (
                <ul className="pt-agenda__list" role="list">
                  {dayEvents.map((e) => row(e, "day"))}
                </ul>
              )}
            </section>
          );
        })}
        <p className="pt-agenda__end">
          <Icon name="calendar-check" size="sm" />
          {`End of schedule · ${fmt.dateRange(from, to)}`}
        </p>
      </>
    );
  }

  return (
    <section
      ref={rootRef}
      className={cx("pt-agenda", className)}
      aria-label={label}
      aria-busy={loading || undefined}
      data-narrow={narrow || undefined}
      data-scroll={scroll}
      {...rest}
    >
      {(narrow || chipKinds.length > 0 || filters != null || chips != null) && (
        <div className="pt-agenda__head">
          {narrow && !loading && (
            <MiniCalendar
              className="pt-agenda__navigator"
              today={today}
              value={selected ?? today}
              onValueChange={pickDate}
              marks={marks}
              range={{ from, to }}
              min={from}
              max={to}
              collapsible
              defaultCollapsed
              aria-label="Jump to a day"
            />
          )}
          <div className="pt-agenda__toolbar">
            {chipKinds.length > 0 && (
              <div className="pt-agenda__kinds" role="group" aria-label="Event types">
                {loading ? (
                  <>
                    <Skeleton width={72} height={32} radius="sm" />
                    <Skeleton width={120} height={32} radius="sm" />
                    <Skeleton width={96} height={32} radius="sm" />
                  </>
                ) : (
                  <>
                    <button type="button" className="pt-agenda__kind" aria-pressed={kinds.length === 0} onClick={() => setKinds([])}>
                      <span>All</span>
                      <span className="pt-agenda__kind-count">{fmt.number(all.total)}</span>
                    </button>
                    {chipKinds.map((kind) => {
                      const meta = EVENT_KINDS[kind];
                      return (
                        <button
                          key={kind}
                          type="button"
                          className="pt-agenda__kind"
                          data-tone={meta.tone}
                          aria-pressed={kinds.includes(kind)}
                          onClick={() => toggleKind(kind)}
                        >
                          <Icon name={meta.icon} size="sm" className="pt-agenda__kind-icon" />
                          <span>{meta.pluralLabel}</span>
                          <span className="pt-agenda__kind-count">{fmt.number(counts.get(kind) ?? 0)}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
            {filters != null && <div className="pt-agenda__filters">{filters}</div>}
          </div>
          {chips != null && <div className="pt-agenda__chips">{chips}</div>}
        </div>
      )}
      <div ref={bodyRef} className="pt-agenda__body">
        {body}
      </div>
    </section>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="pt-agenda__count">
      <span aria-hidden="true">{fmt.number(n)}</span>
      <VisuallyHidden>{n === 1 ? "1 item" : `${fmt.number(n)} items`}</VisuallyHidden>
    </span>
  );
}

function AgendaSkeleton() {
  return (
    <div className="pt-agenda__skeleton" aria-hidden="true">
      {[0, 1, 2].map((group) => (
        <div key={group} className="pt-agenda__skeleton-group">
          <Skeleton width={140} height={14} />
          {[0, 1, 2].map((item) => (
            <div key={item} className="pt-agenda__skeleton-row">
              <Skeleton width={44} height={12} />
              <Skeleton width={28} height={28} radius="sm" />
              <Skeleton height={12} lines={2} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Content-box width of an element, tracked with ResizeObserver (0 until measured). */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
