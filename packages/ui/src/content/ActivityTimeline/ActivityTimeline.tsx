import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Avatar } from "../../primitives";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export interface ActivityActor {
  name: string;
  /** Role or team, e.g. "Staff member", "Owner". */
  subtitle?: string;
  /** Optional photo in the separate rounded-avatar/name/role actor column. */
  avatarSrc?: string;
}

export interface ActivityItem {
  id: string;
  /** Offset-qualified instant, e.g. "2026-09-17T09:50:00Z". Shown as date + time in the workspace timezone. */
  at: string;
  /** What happened, e.g. "Coverage reviewed". Wraps fully. */
  title: ReactNode;
  /** Context line under the title, e.g. "Services · Activities". */
  description?: ReactNode;
  /** Icon for the context line (defaults to none). */
  icon?: IconName;
  /** Explicit milestone semantics: teal by default, semantic green for success. */
  markerTone?: "default" | "success";
  /** Who did it. */
  actor?: ActivityActor;
}

export interface ActivityTimelineProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Caller order (usually newest first); all markers share the same solid geometry. */
  items: ActivityItem[];
  /** Insert a day heading before each new day ("17 Sep 2026"). */
  groupByDay?: boolean;
  /** Shown when there are no items. */
  emptyText?: string;
  /** Optional workspace date copy. The default formatter still defines validated local day groups. */
  formatDate?: (value: string, style: "date" | "dayMonth") => string;
}

interface Group {
  key: string;
  label: string;
  day: string;
  items: ActivityItem[];
}

function dateCopy(value: string, style: "date" | "dayMonth", custom?: ActivityTimelineProps["formatDate"]): string {
  const fallback = formatters()[style](value);
  try { return custom?.(value, style) ?? fallback; } catch { return fallback; }
}

function groupItems(items: ActivityItem[], byDay: boolean, custom?: ActivityTimelineProps["formatDate"]): Group[] {
  if (!byDay) return [{ key: "all", label: "", day: "", items }];
  const format = formatters();
  const groups: Group[] = [];
  for (const item of items) {
    const day = format.date(item.at);
    const label = dateCopy(item.at, "date", custom);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ key: `${day}-${groups.length}`, day, label, items: [item] });
  }
  return groups;
}

/** Table-like chronological rows: time / solid marker / wrapping event / actor. */
export function ActivityTimeline({ items, groupByDay = true, emptyText = "No activity yet", formatDate, className, ...rest }: ActivityTimelineProps) {
  const format = formatters();
  const baseId = useId();
  if (items.length === 0) return <div className={cx("pt-activity-timeline", className)} {...rest}><p className="pt-activity-timeline__empty">{emptyText}</p></div>;
  return <div className={cx("pt-activity-timeline", className)} {...rest}>
    {groupItems(items, groupByDay, formatDate).map((group, index) => {
      const headingId = `${baseId}-${index}`;
      return <div key={group.key} className="pt-activity-timeline__group">
        {groupByDay && <h3 id={headingId} className="pt-activity-timeline__day">{group.label}</h3>}
        <ol className="pt-activity-timeline__list" role="list" aria-labelledby={groupByDay ? headingId : undefined}>
          {group.items.map((item) => <li key={item.id} className="pt-activity-timeline__item">
            <time className="pt-activity-timeline__when" dateTime={item.at}>
              {!groupByDay && <span className="pt-activity-timeline__date">{dateCopy(item.at, "dayMonth", formatDate)}</span>}
              <span className="pt-activity-timeline__time">{format.time(item.at)}</span>
            </time>
            <span className="pt-activity-timeline__rail" aria-hidden="true"><span className="pt-activity-timeline__marker" data-tone={item.markerTone ?? "default"} /></span>
            <div className="pt-activity-timeline__event">
              <span className="pt-activity-timeline__title">{item.title}</span>
              {item.description != null && <span className="pt-activity-timeline__context">
                {item.icon && <Icon name={item.icon} size="sm" />}
                <span className="pt-activity-timeline__context-text">{item.description}</span>
              </span>}
            </div>
            {item.actor ? <div className="pt-activity-timeline__actor">
              <Avatar name={item.actor.name} src={item.actor.avatarSrc} size="sm" aria-hidden="true" />
              <span className="pt-activity-timeline__actor-copy">
                <span className="pt-activity-timeline__actor-name">{item.actor.name}</span>
                {item.actor.subtitle && <span className="pt-activity-timeline__actor-role">{item.actor.subtitle}</span>}
              </span>
            </div> : <span className="pt-activity-timeline__actor" />}
          </li>)}
        </ol>
      </div>;
    })}
  </div>;
}
