import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, HTMLAttributes, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { Icon } from "../../icons";
import { Avatar, IconButton, Tooltip } from "../../primitives";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { DateText } from "../../content";
import { formatCardAge, formatCardTimestamp } from "./formatCardAge";
import { cx } from "../../utils/cx";
import { PriorityDot, PRIORITY_LEVELS } from "../PriorityDot/PriorityDot";
import type { PriorityLevel } from "../PriorityDot/PriorityDot";
import { useKanbanItem } from "../shared/itemContext";

/** Standard ledger card (default), rich detail card or compact dense card. Heights follow content. */
export type KanbanCardDensity = "rich" | "standard" | "compact";

export interface KanbanCardAssignee {
  name: string;
  src?: string;
}

export interface KanbanCardRelatedRecord {
  /** Complete record name, available even when the capsule is visually shortened. */
  label: string;
  /** Real record destination; omit for non-interactive context. */
  href?: string;
  /** Separate mono context, e.g. "Query"; do not append it to label. */
  contextLabel?: string;
}

export interface KanbanCardAssign {
  /** People who can own the record. */
  options: { value: string; label: string }[];
  onAssign: (value: string) => void;
  /** Default "Assign owner". */
  label?: string;
}

export interface KanbanCardProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children" | "onClick"> {
  /** Standard: one resting line, full title on hover/focus and on touch. Rich: two-line preview. */
  title: string;
  /** Mono reference, e.g. "QRY-2118". */
  code?: string;
  priority?: PriorityLevel;
  /** Default dot; pill uses the owner-reference named priority capsule without changing priority semantics. */
  priorityAppearance?: "dot" | "pill";
  /** One line under the title: customer + TierBadge, or the linked record. */
  meta?: ReactNode;
  /** Detail rows (standard/rich; hidden in compact): IconText destination, dates, ServiceTypeList, Meter. */
  details?: ReactNode;
  /** Row of ≤ 3 chips: KanbanSignal (due, age, flag) or Tag ("Pending on customer"). */
  signals?: ReactNode;
  /** Footer value, usually <Money/>. */
  value?: ReactNode;
  /** Owner/assignee avatar in the footer. `null` = unassigned slot; omit for none. */
  person?: string | null;
  /** Names the avatar for screen readers: "Owner: Priya Nair". Default "Owner". */
  personLabel?: string;
  /** Rounded assignee stack; first two faces plus a named overflow count. Overrides the single person slot. */
  assignees?: readonly KanbanCardAssignee[];
  /** Neutral related-record capsule beside deadline signals in standard/rich cards. */
  relatedRecord?: KanbanCardRelatedRecord;
  /** Last update (offset instant) → "2 hours ago" in the footer. */
  updatedAt?: string;
  /**
   * Workspace today for the "… ago" text, like KanbanSignal `today`: "YYYY-MM-DD" (read as 12:00 Asia/Kolkata)
   * or an offset instant. Default: the current time. Per card — KanbanBoard does not pass it.
   */
  today?: string;
  /** Absolute date/timestamp copy only; relative age, chronology and card geometry stay unchanged. */
  formatTimestamp?: (value: string) => string;
  /** Dashed "Assign owner" action (unassigned cards) → Menu of people. */
  assign?: KanbanCardAssign;
  /** Extra actions. Inside a KanbanBoard "Open" and "Move to" are added automatically. */
  menuItems?: MenuItem[];
  density?: KanbanCardDensity;
  /** Standalone use only; inside a KanbanBoard the board's `selectedId` decides. */
  selected?: boolean;
  /** Standalone use only; inside a KanbanBoard the board's `onSelect` is used. */
  onOpen?: () => void;
  /** Menu item label for opening the record. Default "Open". */
  openLabel?: string;
}

// Clicks on these never open the card (they have their own behaviour).
const INTERACTIVE = "a, button, input, textarea, select, [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [data-card-click-ignore]";

/**
 * Board card with slots. Inside KanbanBoard the whole card is the drag handle (pointer/touch anywhere;
 * keyboard: Space picks up, arrows move, Space drops, Escape cancels), Enter or a click opens it, and its
 * menu adds "Open" + "Move to" (the non-drag alternative). In a `readOnly` board the card only opens.
 */
export function KanbanCard({
  title,
  code,
  priority,
  priorityAppearance = "dot",
  meta,
  details,
  signals,
  value,
  person,
  personLabel = "Owner",
  assignees,
  relatedRecord,
  updatedAt,
  today,
  formatTimestamp,
  assign,
  menuItems = [],
  density = "standard",
  selected: selectedProp,
  onOpen: onOpenProp,
  openLabel = "Open",
  className,
  onKeyDown,
  onPointerDown,
  onPointerEnter,
  onPointerLeave,
  onPointerCancel,
  onFocus,
  onBlur,
  ...rest
}: KanbanCardProps) {
  const titleId = useId();
  const [pointerExpanded, setPointerExpanded] = useState(false);
  const [touchExpanded, setTouchExpanded] = useState(false);
  const [focusExpanded, setFocusExpanded] = useState(false);
  const revealTap = useRef(false);
  const draggedGesture = useRef(false);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPreviewTimers = () => {
    if (enterTimer.current !== null) clearTimeout(enterTimer.current);
    if (holdTimer.current !== null) clearTimeout(holdTimer.current);
    enterTimer.current = null;
    holdTimer.current = null;
  };
  useEffect(() => clearPreviewTimers, []);
  const tokenMillis = (element: HTMLElement, name: string) => {
    const value = getComputedStyle(element).getPropertyValue(name).trim();
    const number = Number.parseFloat(value);
    return Number.isFinite(number) ? number * (value.endsWith("ms") ? 1 : 1000) : 0;
  };
  const item = useKanbanItem();
  const overlay = item?.overlay ?? false;
  // Keep gesture history through cancellation until its compatibility click or a new intent.
  useLayoutEffect(() => { if (item?.dragging && !overlay) draggedGesture.current = true; }, [item?.dragging, overlay]);
  const open = item ? item.open : onOpenProp;
  const selected = item ? item.selected : Boolean(selectedProp);
  const compact = density === "compact";
  const standard = density === "standard";
  const dragGeometry = standard && (item?.dragging || overlay) ? item?.dragGeometry : undefined;
  const priorityMarker = priority ? priorityAppearance === "pill" ? (
    <Tooltip content={`${PRIORITY_LEVELS[priority].label} priority`}>
      <span className="pt-kanban-card__priority-pill" data-priority={priority} role="img" aria-label={`${PRIORITY_LEVELS[priority].label} priority`} tabIndex={-1}>
        {PRIORITY_LEVELS[priority].label}
      </span>
    </Tooltip>
  ) : <PriorityDot priority={priority} appearance={standard ? "card" : "default"} /> : null;

  const items: MenuItem[] = [];
  if (open) items.push({ id: "open", label: openLabel, icon: "eye", onSelect: open });
  items.push(...menuItems);
  if (item?.togglePin) {
    items.push({ id: "pin", label: item.pinned ? "Unpin" : "Pin", icon: "pin", onSelect: item.togglePin });
  }
  if (item && item.moveTargets.length > 1) {
    items.push({ id: "move-separator", type: "separator" });
    items.push({
      id: "move",
      type: "radio-group",
      label: "Move to",
      value: item.columnId,
      onValueChange: item.moveTo,
      items: item.moveTargets,
    });
  }

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (!open) return;
    const target = event.target as HTMLElement;
    const hit = target.closest(INTERACTIVE);
    if (hit && event.currentTarget.contains(hit)) { revealTap.current = false; return; }
    // Portalled menus bubble through React; ignore anything outside the card's DOM.
    if (!event.currentTarget.contains(target)) return;
    if (draggedGesture.current) {
      draggedGesture.current = false;
      revealTap.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (revealTap.current) { revealTap.current = false; return; }
    open();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.target === event.currentTarget && event.key === "Enter" && open && !item?.dragging) {
      event.preventDefault();
      draggedGesture.current = false;
      open();
      return;
    }
    item?.onActivatorKeyDown?.(event);
  };

  const menu =
    !overlay && items.length > 0 ? (
      <span className="pt-kanban-card__actions">
        <Menu
          align="end"
          items={items}
          trigger={<IconButton icon="more-horizontal" label={`Actions for ${code ?? title}`} size="xs" variant="ghost" tooltip={false} />}
        />
      </span>
    ) : null;

  const avatar =
    person === undefined ? null : (
      <Tooltip content={person === null ? "Unassigned" : person}>
        <Avatar
          name={person}
          size={standard ? "chip" : "xs"}
          tone="person"
          tabIndex={-1}
          className="pt-kanban-card__person"
          aria-label={person === null ? `${personLabel}: unassigned` : `${personLabel}: ${person}`}
        />
      </Tooltip>
    );

  const assigneeStack = assignees?.length ? (
    <Tooltip content={`Assignees: ${assignees.map((assignee) => assignee.name).join(", ")}`}>
      <span className="pt-kanban-card__assignees" role="img" aria-label={`Assignees: ${assignees.map((assignee) => assignee.name).join(", ")}`}>
        {assignees.slice(0, 2).map((assignee, index) => (
          <Avatar key={`${assignee.name}-${index}`} name={assignee.name} src={assignee.src} size={standard ? "chip" : "xs"} tone="person" aria-hidden="true" />
        ))}
        {assignees.length > 2 ? <span className="pt-kanban-card__assignee-count" aria-hidden="true">+{assignees.length - 2}</span> : null}
      </span>
    </Tooltip>
  ) : null;
  const people = assignees === undefined ? avatar : assigneeStack;

  const relatedName = relatedRecord ? `${relatedRecord.label}${relatedRecord.contextLabel ? ` (${relatedRecord.contextLabel})` : ""}` : "";
  const relatedContent = relatedRecord ? <><span className="pt-kanban-card__related-label">{relatedRecord.label}</span>{relatedRecord.contextLabel ? <span className="pt-kanban-card__related-context">({relatedRecord.contextLabel})</span> : null}</> : null;
  const related = relatedRecord ? (
    <Tooltip content={relatedName}>
      {relatedRecord.href ? (
        <a className="pt-kanban-card__related" href={relatedRecord.href} aria-label={relatedName}>{relatedContent}</a>
      ) : (
        <span className="pt-kanban-card__related" aria-label={relatedName}>{relatedContent}</span>
      )}
    </Tooltip>
  ) : null;

  const cardAge = standard && updatedAt ? formatCardAge(updatedAt, today, formatTimestamp) : null;
  const timestamp = !cardAge && updatedAt && formatTimestamp ? formatCardTimestamp(updatedAt, today, formatTimestamp) : null;
  const updated = updatedAt ? (
    <span className="pt-kanban-card__updated">
      <>{cardAge ? <time dateTime={updatedAt} title={cardAge.full} aria-label={cardAge.full}>{cardAge.short}</time> : timestamp ? <time className="pt-date-text" dateTime={updatedAt} title={timestamp.full} aria-label={timestamp.full}>{timestamp.text}</time> : <DateText value={updatedAt} relative now={today} />}</>
    </span>
  ) : null;

  const assignAction =
    assign && !overlay ? (
      <Menu
        align="start"
        aria-label={assign.label ?? "Assign owner"}
        items={[{ id: "assign", type: "radio-group", label: "Assign to", value: "", onValueChange: assign.onAssign, items: assign.options }]}
        trigger={
          <button type="button" className="pt-kanban-card__assign">
            <Icon name="user-plus" size="sm" />
            <span>{assign.label ?? "Assign owner"}</span>
          </button>
        }
      />
    ) : null;

  // Inside a board (not the overlay copy, not a read-only board) the card is the keyboard drag activator.
  const draggable = Boolean(item && !overlay && !item.readOnly);

  return (
    <article
      ref={draggable ? item!.setActivatorRef : undefined}
      className={cx("pt-kanban-card", `pt-kanban-card--${density}`, className)}
      data-priority-appearance={priorityAppearance === "pill" ? "pill" : undefined}
      data-selected={selected || undefined}
      data-expanded={pointerExpanded || touchExpanded || focusExpanded || item?.dragging || overlay || undefined}
      data-overlay={overlay || undefined}
      data-dragging={item?.dragging || undefined}
      data-pending={item?.pending || undefined}
      data-clickable={open ? "true" : undefined}
      aria-labelledby={titleId}
      aria-hidden={overlay || undefined}
      aria-current={selected ? "true" : undefined}
      aria-roledescription={draggable ? "draggable card" : undefined}
      aria-describedby={draggable ? item!.describedBy : undefined}
      tabIndex={overlay ? undefined : open || draggable ? 0 : undefined}
      onClick={overlay ? undefined : handleClick}
      onKeyDown={overlay ? undefined : handleKeyDown}
      onPointerDown={overlay ? undefined : (event) => {
        onPointerDown?.(event);
        if (!event.defaultPrevented && !item?.dragging) draggedGesture.current = false;
      }}
      onPointerEnter={overlay ? undefined : (event) => {
        onPointerEnter?.(event);
        if (event.defaultPrevented || !standard) return;
        if (event.pointerType === "touch") {
          clearPreviewTimers();
          const preview = event.currentTarget.querySelector<HTMLElement>(".pt-kanban-card__preview-rest");
          revealTap.current = Boolean(!touchExpanded && !focusExpanded && !pointerExpanded && preview && getComputedStyle(preview).visibility !== "hidden" && preview.scrollWidth > preview.clientWidth);
          setTouchExpanded(true);
          return;
        }
        if (event.pointerType !== "mouse") return;
        setTouchExpanded(false);
        revealTap.current = false;
        clearPreviewTimers();
        const element = event.currentTarget;
        const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : tokenMillis(element, "--pt-motion-kanban-enter-delay");
        const hold = tokenMillis(element, "--pt-motion-kanban-hold");
        enterTimer.current = setTimeout(() => {
          enterTimer.current = null;
          setPointerExpanded(true);
          holdTimer.current = setTimeout(() => { holdTimer.current = null; setPointerExpanded(false); }, hold);
        }, delay);
      }}
      onPointerLeave={overlay ? undefined : (event) => {
        onPointerLeave?.(event);
        clearPreviewTimers();
        setPointerExpanded(false);
      }}
      onPointerCancel={overlay ? undefined : (event) => {
        onPointerCancel?.(event);
        clearPreviewTimers();
        setPointerExpanded(false);
        revealTap.current = false;
      }}
      onFocus={overlay ? undefined : (event) => {
        onFocus?.(event);
        if (standard) setFocusExpanded(true);
      }}
      onBlur={overlay ? undefined : (event) => {
        onBlur?.(event);
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusExpanded(false);
      }}
      {...rest}
    >
      {compact ? (
        <>
          <div className="pt-kanban-card__row">
            {priorityMarker}
            <span id={titleId} className="pt-kanban-card__title" data-lines="1" title={title}>
              {title}
            </span>
            {signals ? <span className="pt-kanban-card__inline-signals">{signals}</span> : null}
            {menu}
          </div>
          <div className="pt-kanban-card__row pt-kanban-card__row--meta">
            {code ? <span className="pt-kanban-card__code">{code}</span> : null}
            {meta || related ? <span className="pt-kanban-card__meta pt-kanban-card__grow">{meta}{related}</span> : <span className="pt-kanban-card__grow" />}
            {value}
            {people}
          </div>
          {assignAction}
        </>
      ) : (
        <>
          {code || priority || menu || (standard && draggable) ? (
            <div className="pt-kanban-card__top">
              {priorityMarker}
              {code ? <span className="pt-kanban-card__code">{code}</span> : null}
              {standard && draggable ? <span className="pt-kanban-card__grip" aria-hidden="true"><Icon name="grip" size="md" /></span> : null}
              {menu}
            </div>
          ) : null}
          {standard ? (
            <span id={titleId} className="pt-kanban-card__preview"
              data-drag-frozen={dragGeometry?.previewHeight ? "true" : undefined}
              style={dragGeometry?.previewHeight ? { "--pt-kanban-preview-drag-height": `${dragGeometry.previewHeight}px` } as CSSProperties : undefined}>
              <span className="pt-kanban-card__preview-full">{title}</span>
              <span className="pt-kanban-card__preview-rest" data-title={title} aria-hidden="true" />
            </span>
          ) : (
            <span id={titleId} className="pt-kanban-card__title" data-lines="2">{title}</span>
          )}
          {meta ? <div className="pt-kanban-card__meta">{meta}</div> : null}
          {details ? <div className="pt-kanban-card__details" data-density={density}>{details}</div> : null}
          <div className="pt-kanban-card__bottom">
          {signals || related ? <div className="pt-kanban-card__signals">{signals}{related}</div> : null}
          {assignAction}
          {value || people || updated ? (
            <div className="pt-kanban-card__foot">
              {value ? <span className="pt-kanban-card__value">{value}</span> : null}
              {updated}
              <span className="pt-kanban-card__grow" />
              {people}
            </div>
          ) : null}
          </div>
        </>
      )}
    </article>
  );
}
