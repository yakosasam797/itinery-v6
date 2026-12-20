import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@paryatech/ui";
import { isCivilDate } from "../../../supply/dates";
import { dateAt, type PlannerDay } from "../../direction-model";
import { dayDateLabel } from "../../v4-itinerary";
import type { JourneyWorkspaceLayout } from "../handoff";
import "./itinerary.css";
import "./navigation-rail.css";

interface JourneyNavigationProps {
  days: readonly Pick<PlannerDay, "id" | "location">[];
  start: string;
  activeDayId?: string;
  onSelect: (dayId: string) => void;
  layout?: JourneyWorkspaceLayout;
  label?: string;
  controls?: string;
  endAction?: ReactNode;
}

function revealRailItem(list: HTMLOListElement, item: HTMLButtonElement) {
  const bounds = list.getBoundingClientRect();
  const target = item.getBoundingClientRect();
  const styles = getComputedStyle(list);
  const left = bounds.left + list.clientLeft;
  const first = left + Math.max(parseFloat(styles.paddingLeft), parseFloat(styles.scrollPaddingLeft) || 0);
  const last = left + list.clientWidth - Math.max(parseFloat(styles.paddingRight), parseFloat(styles.scrollPaddingRight) || 0);
  if (target.left < first) list.scrollBy({ left: target.left - first });
  else if (target.right > last) list.scrollBy({ left: target.right - last });
}

export function JourneyNavigation({ days, start, activeDayId, onSelect, layout, label = "Jump to a day", controls, endAction }: JourneyNavigationProps) {
  const rail = useRef<HTMLOListElement>(null);
  const [focusedDayId, setFocusedDayId] = useState<string>();
  const currentId = days.some(({ id }) => id === activeDayId) ? activeDayId : days[0]?.id;
  const focusId = days.some(({ id }) => id === focusedDayId) ? focusedDayId : currentId;

  useEffect(() => {
    const list = rail.current;
    if (!list) return;
    if (layout) {
      const measureOverflow = () => {
        if (layout !== "compact") return;
        const offset = Math.abs(list.scrollLeft);
        list.toggleAttribute("data-more-days-before", offset > 1);
        list.toggleAttribute("data-more-days-after", list.scrollWidth - list.clientWidth - offset > 1);
      };
      const reveal = () => {
        const item = list.querySelector<HTMLButtonElement>("button:focus") ?? list.querySelector<HTMLButtonElement>('[aria-current="location"]');
        if (item) revealRailItem(list, item);
        measureOverflow();
      };
      reveal();
      const observer = new ResizeObserver(reveal);
      observer.observe(list);
      if (layout === "compact") list.addEventListener("scroll", measureOverflow, { passive: true });
      return () => {
        observer.disconnect();
        list.removeEventListener("scroll", measureOverflow);
      };
    }
    const current = list.querySelector<HTMLButtonElement>('[aria-current="location"]');
    if (!current || list.contains(document.activeElement)) return;
    const { left, right } = list.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < left) list.scrollBy({ left: item.left - left });
    else if (item.right > right) list.scrollBy({ left: item.right - right });
  }, [currentId, layout]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const list = rail.current;
    if (!list) return;
    const last = days.length - 1;
    const direction = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const destinations: Record<string, number> = {
      ArrowLeft: index - direction,
      ArrowRight: index + direction,
      Home: 0,
      End: last,
    };
    const target = destinations[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const item = list.querySelectorAll<HTMLButtonElement>("button")[Math.max(0, Math.min(last, target))];
    if (layout && item) {
      item.focus({ preventScroll: true });
      revealRailItem(list, item);
    } else item?.focus();
  }

  if (!days.length) return null;
  return <nav aria-label={label} className="journey-navigation" data-layout={layout}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedDayId(undefined); }}>
    <ol ref={rail} className="journey-navigation-days">
      {days.map(({ id, location }, index) => {
        const date = dateAt(start, index);
        const place = location.trim();
        const dateLabel = date ? dayDateLabel(date, " ") : "";
        const dayLabel = [`Day ${index + 1}`, place, dateLabel].filter(Boolean).join(", ");
        const button = {
          "aria-controls": controls ?? (layout ? "journey-selected-day" : `mt-day-${id}`),
          "aria-current": id === currentId ? "location" as const : undefined,
          tabIndex: id === focusId ? 0 : -1,
          "aria-label": dayLabel,
          title: dayLabel,
          onFocus: () => setFocusedDayId(id),
          onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => navigate(event, index),
          onClick: () => onSelect(id),
        };
        return <li key={id}>{layout === "compact" ?
          <Button size="sm" variant={id === currentId ? "brand" : "secondary"} {...button}>
            <span className="journey-toolbar-day-prefix">Day </span>{String(index + 1).padStart(2, "0")}
          </Button> :
          <button type="button" className="journey-day-link" data-date-only={layout === "rail" && !place || undefined} {...button}>
            <span className="journey-day-link-number">Day {layout === "rail" ? String(index + 1).padStart(2, "0") : index + 1}</span>
            {layout === "rail" && <time className="journey-rail-date" dateTime={isCivilDate(date) ? date : undefined}>{dateLabel}</time>}
            {(place || layout !== "rail") && <span className="journey-day-link-text">{place || dateLabel}</span>}
          </button>}
        </li>;
      })}
      {endAction && <li>{endAction}</li>}
    </ol>
  </nav>;
}
