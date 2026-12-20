// Calendar event vocabulary: the closed list of event kinds (departures, returns, payments due,
// tasks, meetings, follow-ups), their icon + tone, and the pure rules that group events into an
// agenda. Agents pick a `kind`; visuals come from EVENT_KINDS. Dates are civil (YYYY-MM-DD).
import type { IconName } from "../icons";
import type { StatusDomain } from "../domain";
import { normalizeStatusKey, statusMeta } from "../domain";
import { addDays, daysBetween } from "./civil";

export type CalendarEventKind = "departure" | "return" | "payment" | "task" | "meeting" | "follow-up";

/** Tone families; each maps to `--pt-color-tone-*` tokens. Overdue → danger and settled → done are derived. */
export type CalendarTone = "work" | "channel" | "person" | "warm" | "neutral";

export interface CalendarEventKindMeta {
  /** Singular, e.g. "Departure". */
  label: string;
  /** Chip / summary label, e.g. "Departures". */
  pluralLabel: string;
  icon: IconName;
  tone: CalendarTone;
  /** What the time column says for an all-day event of this kind: "Departs", "Due", "Any time". */
  allDayText: string;
  /** Actionable kinds (payments, tasks, follow-ups) become overdue when their date passes unsettled. */
  actionable: boolean;
}

export const EVENT_KINDS: Record<CalendarEventKind, CalendarEventKindMeta> = {
  departure: { label: "Departure", pluralLabel: "Departures", icon: "plane-takeoff", tone: "work", allDayText: "Departs", actionable: false },
  return: { label: "Return", pluralLabel: "Returns", icon: "plane", tone: "work", allDayText: "Returns", actionable: false },
  payment: { label: "Payment due", pluralLabel: "Payments due", icon: "hand-coins", tone: "warm", allDayText: "Due", actionable: true },
  task: { label: "Task", pluralLabel: "Tasks", icon: "check-circle", tone: "neutral", allDayText: "Any time", actionable: true },
  meeting: { label: "Meeting", pluralLabel: "Meetings", icon: "users", tone: "channel", allDayText: "All day", actionable: false },
  "follow-up": { label: "Follow-up", pluralLabel: "Follow-ups", icon: "phone", tone: "person", allDayText: "Any time", actionable: true },
};

/** Display order for chips, summaries and same-time sorting. */
export const EVENT_KIND_IDS: CalendarEventKind[] = ["departure", "return", "payment", "task", "meeting", "follow-up"];

export function isEventKind(value: string): value is CalendarEventKind {
  return value in EVENT_KINDS;
}

export interface CalendarEventOwner {
  name: string;
  avatarSrc?: string;
}

export interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  /** One line, e.g. "Aarav Singh · Munnar". */
  title: string;
  /** Civil date YYYY-MM-DD — the day the event is listed under. Never shifted by time zone. */
  start: string;
  /** Civil end date (inclusive) for multi-day events, e.g. a trip's return date on its departure. */
  end?: string;
  /** "HH:mm" in the workspace time zone; omitted = all-day. */
  startTime?: string;
  endTime?: string;
  /** Canonical status → StatusBadge. Drives derived states: overdue (danger), settled (muted), tentative (dashed). */
  status?: { domain: StatusDomain; key: string };
  /** One quiet line: "Munnar, Kerala · 3 pax". */
  meta?: string;
  /** Mono record reference after the meta, e.g. "BK-2026-0398". */
  code?: string;
  /** INR major units → <Money/> (payments due, balances). */
  amount?: number;
  owner?: CalendarEventOwner;
  /** Renders the row as a link. For router navigation prefer `onEventOpen`. */
  href?: string;
}

/** Statuses that close an event: it is shown muted and never becomes overdue. */
const SETTLED = new Set(["done", "paid", "completed", "cancelled", "closed", "refunded", "void"]);
/** Statuses that make an event provisional: dashed tile. */
const TENTATIVE = new Set(["pending", "on-hold", "hold", "tentative", "draft", "quoted"]);

export type CalendarEventState = "default" | "overdue" | "settled" | "tentative" | "cancelled";

/** Derived display state of an event relative to `today`. */
export function eventState(event: CalendarEvent, today: string): CalendarEventState {
  const key = event.status ? normalizeStatusKey(event.status.key) : "";
  if (key === "cancelled") return "cancelled";
  if (SETTLED.has(key)) return "settled";
  if (key === "overdue") return "overdue";
  if (EVENT_KINDS[event.kind].actionable && event.start < today) return "overdue";
  if (TENTATIVE.has(key)) return "tentative";
  return "default";
}

export const isOverdue = (event: CalendarEvent, today: string): boolean => eventState(event, today) === "overdue";

/** "10:30" · "10:30–11:00" · "Departs" · "Due". Times are already workspace-local "HH:mm". */
export function eventTimeText(event: CalendarEvent): string {
  if (event.startTime && event.endTime) return `${event.startTime}–${event.endTime}`;
  if (event.startTime) return event.startTime;
  return EVENT_KINDS[event.kind].allDayText;
}

/** Status label for accessible names ("Confirmed"). */
export function eventStatusLabel(event: CalendarEvent): string | null {
  return event.status ? statusMeta(event.status.domain, event.status.key).label : null;
}

/** Inclusive length in days of a multi-day event, else null. */
export function eventDays(event: CalendarEvent): number | null {
  if (!event.end || event.end <= event.start) return null;
  return daysBetween(event.start, event.end) + 1;
}

// ───────────── Agenda grouping ─────────────

export type AgendaRange = { from: string; to: string } | { days: number };

/** Resolves a range to inclusive civil bounds. `{ days: 7 }` = today + the next 6 days. */
export function resolveRange(range: AgendaRange | undefined, today: string): { from: string; to: string } {
  if (!range) return { from: today, to: addDays(today, 13) };
  if ("days" in range) return { from: today, to: addDays(today, Math.max(1, Math.round(range.days)) - 1) };
  return range.to < range.from ? { from: range.to, to: range.from } : range;
}

export interface AgendaDay<T extends CalendarEvent = CalendarEvent> {
  date: string;
  events: T[];
}

export interface AgendaGroups<T extends CalendarEvent = CalendarEvent> {
  /** Unsettled actionable events dated before today (only when the range includes today). */
  overdue: T[];
  /** Days in the range that have events, plus today (always, even when empty). */
  days: AgendaDay<T>[];
  /** Everything listed (overdue + days), for counts. */
  total: number;
}

/**
 * Sort within a day: all-day departures/returns (the headline) → timed events by start time →
 * all-day payments/tasks. Ties keep kind order, then title.
 */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  const rank = (e: CalendarEvent) => (e.startTime ? 1 : e.kind === "departure" || e.kind === "return" ? 0 : 2);
  return (
    rank(a) - rank(b) ||
    (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
    EVENT_KIND_IDS.indexOf(a.kind) - EVENT_KIND_IDS.indexOf(b.kind) ||
    a.title.localeCompare(b.title, "en-IN")
  );
}

/** Groups events by their `start` day within [from, to]; overdue items are pinned separately. */
export function groupAgenda<T extends CalendarEvent>(
  events: readonly T[],
  { today, from, to, showOverdue = true }: { today: string; from: string; to: string; showOverdue?: boolean },
): AgendaGroups<T> {
  const byDay = new Map<string, T[]>();
  const overdue: T[] = [];
  const pinOverdue = showOverdue && from <= today && today <= to;
  for (const event of events) {
    if (event.start < from || event.start > to) {
      if (pinOverdue && event.start < from && isOverdue(event, today)) overdue.push(event);
      continue;
    }
    // Overdue items dated inside the range but before today move to the pinned group too.
    if (pinOverdue && event.start < today && isOverdue(event, today)) {
      overdue.push(event);
      continue;
    }
    const list = byDay.get(event.start) ?? [];
    list.push(event);
    byDay.set(event.start, list);
  }
  if (from <= today && today <= to && !byDay.has(today)) byDay.set(today, []);
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, events: list.sort(compareEvents) }));
  overdue.sort((a, b) => a.start.localeCompare(b.start) || compareEvents(a, b));
  return { overdue, days, total: overdue.length + days.reduce((n, d) => n + d.events.length, 0) };
}

export interface EventKindSummary {
  kind: CalendarEventKind;
  count: number;
  /** Sum of `amount` (payments). */
  amount: number;
  /** First date with an event of this kind in the window. */
  next: string | null;
}

/** Counts per kind for events starting in [from, to] (cancelled events excluded). */
export function summarizeEvents(events: readonly CalendarEvent[], { from, to }: { from: string; to: string }): Record<CalendarEventKind, EventKindSummary> {
  const out = Object.fromEntries(EVENT_KIND_IDS.map((kind) => [kind, { kind, count: 0, amount: 0, next: null }])) as Record<
    CalendarEventKind,
    EventKindSummary
  >;
  for (const event of events) {
    if (event.start < from || event.start > to) continue;
    if (event.status && normalizeStatusKey(event.status.key) === "cancelled") continue;
    const row = out[event.kind];
    row.count += 1;
    row.amount += event.amount ?? 0;
    if (row.next == null || event.start < row.next) row.next = event.start;
  }
  return out;
}
