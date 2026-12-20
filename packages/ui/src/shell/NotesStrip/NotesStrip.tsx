import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { CountBadge, Tooltip } from "../../primitives";
import { cx } from "../../utils/cx";
import { useShell } from "../shared/types";

export interface NotesStripProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** e.g. "Module notes", "Vendor notes". */
  label: string;
  count?: number;
  onOpen: () => void;
  /** Shows the "+" button (write a note). */
  onAdd?: () => void;
  /** Icon-only rail version. Defaults to the AppShell's collapsed state. */
  collapsed?: boolean;
}

/** Sidebar strip that opens the module/record notes panel. AppShell renders it from `notes`. */
export function NotesStrip({ label, count, onOpen, onAdd, collapsed, className, ...rest }: NotesStripProps) {
  const shell = useShell();
  const isCollapsed = collapsed ?? shell?.collapsed ?? false;
  const countText = count ? `, ${count} notes` : "";

  const open = (
    <button
      type="button"
      className="pt-notes-strip__open"
      onClick={onOpen}
      aria-label={isCollapsed ? `${label}${countText}` : undefined}
      data-count={isCollapsed && count ? count : undefined}
    >
      <Icon name="notes" size="md" className="pt-notes-strip__icon" />
      {!isCollapsed && <span className="pt-notes-strip__label">{label}</span>}
      {!isCollapsed && count ? <CountBadge count={count} tone="selected" className="pt-notes-strip__count" /> : null}
    </button>
  );

  return (
    <div className={cx("pt-notes-strip", isCollapsed && "pt-notes-strip--collapsed", className)} {...rest}>
      {isCollapsed ? (
        <Tooltip content={label} side="right">
          {open}
        </Tooltip>
      ) : (
        open
      )}
      {onAdd && !isCollapsed && (
        <Tooltip content="Write a note" side="right">
          <button type="button" className="pt-notes-strip__add" onClick={onAdd} aria-label={`Add to ${label.toLowerCase()}`}>
            <Icon name="plus" size="md" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
