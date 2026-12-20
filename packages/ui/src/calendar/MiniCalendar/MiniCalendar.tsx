import { useEffect, useId, useRef, useState } from "react";
import type { HTMLAttributes, KeyboardEvent } from "react";
import { createFormatters } from "@paryatech/format";
import { IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { addDays, addMonths, dayOfMonth, monthStart, monthWeeks, sameMonth, startOfWeek, todayCivil } from "../civil";

const fmt = createFormatters(); // en-IN, INR, Asia/Kolkata

export interface MiniCalendarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "defaultValue" | "onChange"> {
  /** Selected civil date (controlled). `null` = nothing selected. */
  value?: string | null;
  defaultValue?: string | null;
  /** Enter/Space or click on an enabled day. */
  onValueChange?: (date: string) => void;
  /** Visible month as "YYYY-MM" (controlled). Defaults to the month of `value`, else today. */
  month?: string;
  defaultMonth?: string;
  onMonthChange?: (month: string) => void;
  /** Civil today (neutral underline + aria-current="date"). Default: today in Asia/Kolkata. */
  today?: string;
  /** Days with events: civil date → count. Renders a dot and "3 events" in the day's name. */
  marks?: Readonly<Record<string, number>>;
  /** A highlighted window, e.g. the agenda's range. */
  range?: { from: string; to: string };
  /** Days before `min` / after `max` are disabled (still reachable by keyboard, not selectable). */
  /** Range pickers select and name both endpoints; agenda ranges remain highlights. */
  selectionMode?: "single" | "range";
  min?: string;
  max?: string;
  /** en-IN weeks start on Sunday (0). */
  weekStartsOn?: 0 | 1;
  /** Show only the week around the focused/selected day (controlled). */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Show the week/month toggle button. */
  collapsible?: boolean;
  /** Picker mount: focus the selected enabled day, today, or nearest enabled bound. */
  autoFocus?: boolean;
}

const monthKeyOf = (civil: string) => civil.slice(0, 7);
/** "Sun" from "Sun, 27 Sep" — keeps weekday names on @paryatech/format. */
const shortWeekday = (civil: string) => fmt.dayLabel(civil).split(",")[0] ?? "";
const longWeekday = (civil: string) => fmt.longDate(civil).split(",")[0] ?? "";

/**
 * Month grid date navigator: event dots, neutral today underline, selected day, optional highlighted range,
 * month (or week, when collapsed) navigation. APG date grid keyboard: ←/→ day, ↑/↓ week,
 * Home/End week edges, PageUp/PageDown month (Shift: year), Enter/Space select.
 */
export function MiniCalendar({
  value: valueProp,
  defaultValue = null,
  onValueChange,
  month: monthProp,
  defaultMonth,
  onMonthChange,
  today: todayProp,
  marks,
  range,
  selectionMode = "single",
  min,
  max,
  weekStartsOn = 0,
  collapsed: collapsedProp,
  defaultCollapsed = false,
  onCollapsedChange,
  collapsible = false,
  autoFocus = false,
  className,
  "aria-label": ariaLabel,
  ...rest
}: MiniCalendarProps) {
  const today = todayProp ?? todayCivil();
  const [valueState, setValueState] = useState<string | null>(defaultValue);
  const value = valueProp !== undefined ? valueProp : valueState;
  const initialDate = value && (!min || value >= min) && (!max || value <= max) ? value : min && today < min ? min : max && today > max ? max : today;
  const [monthState, setMonthState] = useState(() => defaultMonth ?? monthKeyOf(autoFocus ? initialDate : value ?? today));
  const month = monthProp ?? monthState;
  const [collapsedState, setCollapsedState] = useState(defaultCollapsed);
  const collapsed = collapsedProp ?? collapsedState;
  const anchor = `${month}-01`;
  const [focus, setFocus] = useState(() => { const date = initialFocus(value, today, anchor); return autoFocus ? min && date < min ? min : max && date > max ? max : date : date; });
  const gridRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (autoFocus) gridRef.current?.querySelector<HTMLButtonElement>('[role="gridcell"][tabindex="0"]')?.focus();
  }, [autoFocus]);

  const setMonth = (next: string) => {
    if (next === month) return;
    if (monthProp === undefined) setMonthState(next);
    onMonthChange?.(next);
  };

  // Follow external value changes into view (e.g. the agenda picked a day in another month).
  useEffect(() => {
    if (!value || (autoFocus && ((min && value < min) || (max && value > max)))) return;
    setFocus(value);
    if (!sameMonth(value, anchor)) setMonth(monthKeyOf(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Keep the roving focus inside the visible month.
  useEffect(() => {
    if (!sameMonth(focus, anchor)) setFocus(initialFocus(value, today, anchor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus]);

  const disabled = (d: string) => (min != null && d < min) || (max != null && d > max);

  const select = (d: string) => {
    if (disabled(d)) return;
    if (valueProp === undefined) setValueState(d);
    setFocus(d);
    if (!sameMonth(d, anchor)) setMonth(monthKeyOf(d));
    onValueChange?.(d);
  };

  const moveFocus = (d: string) => {
    moved.current = true;
    setFocus(d);
    if (!sameMonth(d, anchor)) setMonth(monthKeyOf(d));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).dataset.date == null) return;
    let next: string | null = null;
    switch (event.key) {
      case "ArrowLeft":
        next = addDays(focus, -1);
        break;
      case "ArrowRight":
        next = addDays(focus, 1);
        break;
      case "ArrowUp":
        next = addDays(focus, -7);
        break;
      case "ArrowDown":
        next = addDays(focus, 7);
        break;
      case "Home":
        next = startOfWeek(focus, weekStartsOn);
        break;
      case "End":
        next = addDays(startOfWeek(focus, weekStartsOn), 6);
        break;
      case "PageUp":
        next = addMonths(focus, event.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        next = addMonths(focus, event.shiftKey ? 12 : 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        select(focus);
        return;
      default:
        return;
    }
    event.preventDefault();
    moveFocus(next);
  };

  const allWeeks = monthWeeks(anchor, weekStartsOn);
  // Collapsed: only the week that holds the roving focus (which always stays in the visible month).
  const focusWeek = startOfWeek(focus, weekStartsOn);
  const weeks = collapsed ? [allWeeks.find((w) => w[0] === focusWeek) ?? allWeeks[0]!] : allWeeks;

  const step = (direction: -1 | 1) => {
    if (collapsed) {
      const d = addDays(focus, direction * 7);
      setFocus(d);
      if (!sameMonth(d, anchor)) setMonth(monthKeyOf(d));
    } else {
      setMonth(monthKeyOf(addMonths(anchor, direction)));
    }
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    if (collapsedProp === undefined) setCollapsedState(next);
    onCollapsedChange?.(next);
  };

  const unit = collapsed ? "week" : "month";

  return (
    <div className={cx("pt-mini-calendar", className)} data-collapsed={collapsed || undefined} {...rest}>
      <div className="pt-mini-calendar__head">
        <span className="pt-mini-calendar__title" id={titleId} aria-live="polite">
          {fmt.month(month)}
        </span>
        <IconButton icon="chevron-left" label={`Previous ${unit}`} size="xs" variant="ghost" tooltip={!autoFocus} onClick={() => step(-1)} />
        <IconButton icon="chevron-right" label={`Next ${unit}`} size="xs" variant="ghost" tooltip={!autoFocus} onClick={() => step(1)} />
        {collapsible && (
          <IconButton
            icon={collapsed ? "chevron-down" : "chevron-up"}
            label={collapsed ? "Show whole month" : "Show one week"}
            size="xs"
            variant="ghost"
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          />
        )}
      </div>
      <div
        ref={gridRef}
        role="grid"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-label={ariaLabel}
        className="pt-mini-calendar__grid"
        onKeyDown={onKeyDown}
      >
        <div role="row" className="pt-mini-calendar__row">
          {allWeeks[0]!.map((d) => (
            <span key={d} role="columnheader" aria-label={longWeekday(d)} className="pt-mini-calendar__weekday">
              {shortWeekday(d).slice(0, 2)}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="pt-mini-calendar__row">
            {week.map((d) => {
              const count = marks?.[d] ?? 0;
              const off = disabled(d);
              const inRange = range != null && d >= range.from && d <= range.to;
              const endpoint = selectionMode === "range" && range ? d === range.from && d === range.to ? "start and end date" : d === range.from ? "start date" : d === range.to ? "end date" : null : null;
              const name = [fmt.longDate(d), endpoint, off ? "unavailable" : !sameMonth(d, anchor) ? "outside current month" : null, d === today ? "today" : null, count > 0 ? (count === 1 ? "1 event" : `${fmt.number(count)} events`) : null]
                .filter(Boolean)
                .join(", ");
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  data-date={d}
                  tabIndex={d === focus ? 0 : -1}
                  aria-selected={selectionMode === "range" && range ? Boolean(endpoint) : d === value}
                  aria-current={d === today ? "date" : undefined}
                  aria-disabled={off || undefined}
                  aria-label={name}
                  className="pt-mini-calendar__day"
                  data-outside={!sameMonth(d, anchor) || undefined}
                  data-in-range={inRange || undefined}
                  data-range-start={(inRange && d === range!.from) || undefined}
                  data-range-end={(inRange && d === range!.to) || undefined}
                  data-marked={count > 0 || undefined}
                  onClick={() => select(d)}
                  onFocus={() => setFocus(d)}
                >
                  <span className="pt-mini-calendar__num">{dayOfMonth(d)}</span>
                  {count > 0 && <span className="pt-mini-calendar__dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function initialFocus(value: string | null, today: string, anchor: string): string {
  if (value && sameMonth(value, anchor)) return value;
  if (sameMonth(today, anchor)) return today;
  return monthStart(anchor);
}
