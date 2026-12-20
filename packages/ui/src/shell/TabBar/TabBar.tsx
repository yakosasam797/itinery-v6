import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HTMLAttributes, KeyboardEvent } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { CountBadge } from "../../primitives";
import { cx } from "../../utils/cx";

export interface TabBarItem {
  value: string;
  label: string;
  /** Shown as a count chip; zero is hidden unless TabBar.showZeroCounts is enabled. */
  count?: number;
  icon?: IconName;
  disabled?: boolean;
}

export type TabBarVariant = "primary" | "secondary";

export interface TabBarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onChange" | "role"> {
  items: TabBarItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** primary: 44px, 13.5px (page/record sections). secondary: 40px, 12.5px with icons (categories inside a section). */
  variant?: TabBarVariant;
  "aria-label"?: string;
  /** Prefix for tab element ids (`${idPrefix}-${value}`) so panels can reference them with aria-labelledby. */
  idPrefix?: string;
  /** Keep explicit zero counts visible, for filtered lists where every tab count matters. */
  showZeroCounts?: boolean;
}

/**
 * Underlined tab row: "Vendors 12 | Services 11". Pink accent for the active tab in both variants.
 * Arrow keys / Home / End move between tabs and select (automatic activation).
 * Scrolls horizontally when it overflows, with faded edges.
 */
export function TabBar({
  items,
  value,
  onValueChange,
  variant = "primary",
  idPrefix,
  showZeroCounts = false,
  className,
  onKeyDown,
  ...rest
}: TabBarProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const start = el.scrollLeft > 1;
    const end = max - el.scrollLeft > 1;
    setOverflow((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useLayoutEffect(() => {
    measure();
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, items]);

  // Keep the selected tab visible when it changes (e.g. on mobile).
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);

  const enabled = items.filter((item) => !item.disabled);
  const focusValue = enabled.some((item) => item.value === value) ? value : enabled[0]?.value;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || enabled.length === 0) return;
    const current = enabled.findIndex((item) => item.value === (event.target as HTMLElement).dataset.value);
    let next = -1;
    if (event.key === "ArrowRight") next = (current + 1) % enabled.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = enabled.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const target = enabled[next];
    const tabs = listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [];
    Array.from(tabs).find((tab) => tab.dataset.value === target.value)?.focus();
    if (target.value !== value) onValueChange(target.value);
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-orientation="horizontal"
      className={cx("pt-tabbar", `pt-tabbar--${variant}`, className)}
      data-overflow-start={overflow.start || undefined}
      data-overflow-end={overflow.end || undefined}
      onScroll={measure}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {items.map((item) => {
        const selected = item.value === value;
        const count = item.count !== undefined && (item.count > 0 || (showZeroCounts && item.count === 0)) ? item.count : undefined;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={idPrefix ? `${idPrefix}-${item.value}` : undefined}
            data-value={item.value}
            aria-selected={selected}
            tabIndex={item.value === focusValue ? 0 : -1}
            disabled={item.disabled}
            className="pt-tabbar__tab"
            onClick={() => {
              if (!selected) onValueChange(item.value);
            }}
          >
            {item.icon && <Icon name={item.icon} size="sm" className="pt-tabbar__icon" />}
            <span className="pt-tabbar__label">{item.label}</span>
            {count !== undefined && <CountBadge count={count} className="pt-tabbar__count" />}
          </button>
        );
      })}
    </div>
  );
}
