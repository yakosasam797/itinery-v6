import { useState } from "react";
import type { HTMLAttributes } from "react";
import { Button } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { SegmentedControl } from "../../forms";
import { cx } from "../../utils/cx";

export interface NotificationItem {
  id: string;
  /** e.g. "Anjali mentioned you". */
  title: string;
  body?: string;
  /** Kind and time, already joined: "Mentions · 12 min ago". */
  meta?: string;
  unread?: boolean;
  /** Opens the related record; also where you mark it read. */
  onSelect?: () => void;
}

export type NotificationFilter = "unread" | "all";

export interface NotificationsPanelProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  items: NotificationItem[];
  /** Controlled filter. Uncontrolled default: "unread". */
  filter?: NotificationFilter;
  onFilterChange?: (filter: NotificationFilter) => void;
  /** Shows "Mark all as read". */
  onMarkAllRead?: () => void;
  /** Footer: "View all notifications". */
  onViewAll?: () => void;
  /** Footer: "Notification preferences". */
  onOpenPreferences?: () => void;
}

const FILTER_OPTIONS = [
  { value: "unread", label: "Unread" },
  { value: "all", label: "All" },
];

/**
 * Notification center body (Unread / All, Mark all as read, items, footer links).
 * Pass it to AppShell as `notifications.panel`; the bell then opens it in a 480px popover.
 */
export function NotificationsPanel({
  items,
  filter: filterProp,
  onFilterChange,
  onMarkAllRead,
  onViewAll,
  onOpenPreferences,
  className,
  ...rest
}: NotificationsPanelProps) {
  const [ownFilter, setOwnFilter] = useState<NotificationFilter>("unread");
  const filter = filterProp ?? ownFilter;
  const setFilter = (next: NotificationFilter) => {
    if (filterProp === undefined) setOwnFilter(next);
    onFilterChange?.(next);
  };
  const visible = filter === "unread" ? items.filter((item) => item.unread) : items;
  const unreadCount = items.filter((item) => item.unread).length;

  return (
    <div className={cx("pt-notifications", className)} {...rest}>
      <div className="pt-notifications__filters">
        <SegmentedControl
          aria-label="Show notifications"
          size="sm"
          options={FILTER_OPTIONS}
          value={filter}
          onValueChange={(value) => setFilter(value as NotificationFilter)}
        />
        {onMarkAllRead && (
          <Button variant="brand" size="sm" onClick={onMarkAllRead} disabled={unreadCount === 0} className="pt-notifications__mark">
            Mark all as read
          </Button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="pt-notifications__empty">
          <p className="pt-notifications__empty-title">You’re all caught up</p>
          <p className="pt-notifications__empty-text">
            {filter === "unread" ? "No unread notifications right now." : "No notifications yet."}
          </p>
        </div>
      ) : (
        <ul className="pt-notifications__list">
          {visible.map((item) => {
            const content = (
              <>
                <span className="pt-notifications__title">
                  {item.unread && <VisuallyHidden>Unread: </VisuallyHidden>}
                  {item.title}
                </span>
                {item.body && <span className="pt-notifications__body">{item.body}</span>}
                {item.meta && <span className="pt-notifications__meta">{item.meta}</span>}
              </>
            );
            return (
              <li key={item.id}>
                {item.onSelect ? (
                  <button
                    type="button"
                    className="pt-notifications__item"
                    data-unread={item.unread || undefined}
                    onClick={item.onSelect}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="pt-notifications__item" data-unread={item.unread || undefined}>
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {(onViewAll || onOpenPreferences) && (
        <div className="pt-notifications__foot">
          {onViewAll && (
            <Button variant="brand" size="sm" onClick={onViewAll}>
              View all notifications
            </Button>
          )}
          {onOpenPreferences && (
            <Button variant="secondary" size="sm" leadingIcon="settings" onClick={onOpenPreferences}>
              Notification preferences
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
