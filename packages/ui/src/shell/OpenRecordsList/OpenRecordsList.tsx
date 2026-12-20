import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent, HTMLAttributes, KeyboardEvent, RefObject } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { CountBadge, IconButton, Tooltip } from "../../primitives";
import { SearchField } from "../../forms";
import { Menu, Modal, Popover } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import { useShell } from "../shared/types";

/** One record the member has open (a query, booking, customer…). */
export interface OpenRecord {
  id: string;
  title: string;
  icon: IconName;
  /** Mono reference ("Q-1079"): in the accessible name and the "Show all" filter, not on the row. */
  reference?: string;
  /** "Query", "Booking"… announced before the title. */
  typeLabel?: string;
  /** An unsaved draft on the record: an orange dot; the app should confirm before closing. */
  unsaved?: boolean;
}

export interface OpenRecordsListProps extends Omit<HTMLAttributes<HTMLElement>, "children" | "onSelect"> {
  records: OpenRecord[];
  /** The record on screen (null on a module page). */
  activeId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  /** Drag (and Alt+↑/↓) reorder: move `fromId` to `toId`'s slot. */
  onReorder?: (fromId: string, toId: string) => void;
  /** "Close all" in the ⋯ menu. */
  onCloseAll?: () => void;
  /** "Close other records" in the ⋯ menu (needs an active record). */
  onCloseOthers?: (id: string) => void;
  /** "Reopen closed record" in the ⋯ menu. */
  onReopen?: () => void;
  /** Controlled section state (persist it per member). Uncontrolled default: `defaultExpanded`. */
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Section title. Default "Open records". */
  label?: string;
  /** Rail rendering (icon + popover). Defaults to the surrounding Sidebar's collapsed state. */
  collapsed?: boolean;
}

const nameOf = (r: OpenRecord) => `${r.typeLabel ? `${r.typeLabel} ` : ""}${r.reference ? `${r.reference}, ` : ""}${r.title}${r.unsaved ? ", unsaved changes" : ""}`;

function matches(r: OpenRecord, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${r.title} ${r.reference ?? ""} ${r.typeLabel ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Recovery waits for the actual confirmation dismissal; a connected deliberate focus destination wins. */
function useRecordClose(records: OpenRecord[], onClose: (id: string) => void, listRef: RefObject<HTMLUListElement | null>, fallbackRef?: RefObject<HTMLButtonElement | null>) {
  const pending = useRef<{ id: string; index: number; element: Element; fallback: HTMLElement | null; dialog?: Element } | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);
  useEffect(() => {
    const request = pending.current;
    if (!request) return;
    let observer: MutationObserver | undefined;
    const finish = () => {
      if (pending.current === request) pending.current = null;
      observer?.disconnect();
      document.removeEventListener("focusin", recover);
    };
    const recover = () => {
      if (pending.current !== request) return;
      const active = document.activeElement;
      const modal = active?.closest('[role="alertdialog"], [role="dialog"][aria-modal="true"]');
      // The mobile navigation dialog may contain this list; only an external confirmation blocks recovery.
      if (modal && !modal.contains(listRef.current)) {
        request.dialog = modal;
        return;
      }
      if (request.dialog?.isConnected) return;
      if (records.some((record) => record.id === request.id)) {
        // A dismissed confirmation that kept the row, or a deliberate focus move, cancels recovery.
        if (request.dialog || (active !== document.body && active !== request.element)) finish();
        return;
      }
      const containingModal = listRef.current?.closest('[role="dialog"][aria-modal="true"]');
      if (active !== document.body && active !== request.element && active !== containingModal) {
        finish();
        return;
      }
      const next = records[Math.min(request.index, records.length - 1)];
      const nextRow = next ? listRef.current?.querySelector<HTMLElement>(`[data-open-record="${CSS.escape(next.id)}"]`) : null;
      const target = nextRow ?? listRef.current?.querySelector<HTMLElement>("[data-open-record]") ?? fallbackRef?.current ?? request.fallback;
      if (!target?.isConnected) return;
      finish();
      target.focus();
    };
    observer = new MutationObserver(recover);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("focusin", recover);
    recover();
    return () => {
      observer?.disconnect();
      document.removeEventListener("focusin", recover);
    };
  }, [records, requestVersion, listRef, fallbackRef]);
  return (id: string) => {
    const element = document.activeElement;
    if (element && listRef.current?.contains(element)) {
      pending.current = { id, index: records.findIndex((record) => record.id === id), element,
        fallback: listRef.current.closest('[role="dialog"]')?.querySelector<HTMLElement>('button[aria-label="Close"]') ?? null };
      setRequestVersion((version) => version + 1);
    }
    onClose(id);
  };
}

/** Filterable list of every open record — the "Show all" popover, the rail popover and the mobile sheet. */
function AllRecords({ records, activeId, onSelect, onClose, touch }: { records: OpenRecord[]; activeId: string | null; onSelect: (id: string) => void; onClose: (id: string) => void; touch?: boolean }) {
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLUListElement>(null);
  const close = useRecordClose(records, onClose, listRef);
  const shown = records.filter((r) => matches(r, query));
  return (
    <div className="pt-open-records__all">
      {records.length > 6 && <SearchField value={query} onValueChange={setQuery} placeholder="Filter open records" autoFocus={!touch} />}
      <ul ref={listRef} className={cx("pt-open-records__all-list", touch && "pt-open-records__all-list--touch")}>
        {shown.map((r) => {
          const active = r.id === activeId;
          return (
            <li key={r.id} className="pt-open-records__row">
              <button type="button" data-open-record={r.id} className={cx("pt-nav-item", active && "pt-nav-item--active")} aria-current={active ? "page" : undefined} aria-label={nameOf(r)} onClick={() => onSelect(r.id)}>
                <Icon name={r.icon} size="nav" className="pt-nav-item__icon" />
                <span className="pt-nav-item__label">{r.title}</span>
                {r.unsaved && <span className="pt-open-records__dot" aria-hidden="true" />}
              </button>
              <IconButton icon="x" label={`Close ${r.title}`} variant="ghost" size={touch ? "sm" : "xs"} tooltip={false} className="pt-open-records__close pt-open-records__close--always" onClick={() => close(r.id)} />
            </li>
          );
        })}
        {shown.length === 0 && <li className="pt-open-records__none">No open record matches “{query}”.</li>}
      </ul>
    </div>
  );
}

/**
 * The member's open records, inside the sidebar card (pass it to AppShell `openRecords`). Rows are DS nav items:
 * type icon + title; hover/focus shows close; an orange dot marks unsaved work. A chevron header collapses the
 * section (count stays visible); the header is title · count · one ⋯ menu (Show all, Close others, Reopen, Close
 * all). It starts collapsed at the bottom above the sidebar footer; expanding it opens a bounded scrolling list.
 * Navigation scrolls independently; "Show all" opens a filterable list.
 * In the collapsed rail it is one icon with a popover list.
 */
export function OpenRecordsList({
  records,
  activeId,
  onSelect,
  onClose,
  onReorder,
  onCloseAll,
  onCloseOthers,
  onReopen,
  expanded: expandedProp,
  defaultExpanded = false,
  onExpandedChange,
  label = "Open records",
  collapsed: collapsedProp,
  className,
  ...rest
}: OpenRecordsListProps) {
  const shell = useShell();
  const rail = collapsedProp ?? shell?.collapsed ?? false;
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded);
  const expanded = expandedProp ?? ownExpanded;
  const setExpanded = (next: boolean) => {
    if (expandedProp === undefined) setOwnExpanded(next);
    onExpandedChange?.(next);
  };
  const baseId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const close = useRecordClose(records, onClose, listRef, toggleRef);
  const [allOpen, setAllOpenState] = useState(false);
  // "Show all" opens from the ⋯ menu; the menu hands focus back to its trigger as it closes, which a popover
  // reads as "focus moved outside". Ignore that one dismissal right after opening.
  const openedAt = useRef(0);
  const setAllOpen = (next: boolean) => {
    if (next) openedAt.current = Date.now();
    else if (Date.now() - openedAt.current < 500) return;
    setAllOpenState(next);
  };
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  // Keep the active record in view (keyboard jumps, opening from search).
  useEffect(() => {
    if (!activeId || rail || !expanded) return;
    listRef.current?.querySelector(`[data-open-record="${CSS.escape(activeId)}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId, rail, expanded]);

  useEffect(() => {
    if (!expanded && bodyRef.current?.contains(document.activeElement)) toggleRef.current?.focus();
  }, [expanded]);

  const select = (id: string) => {
    setAllOpenState(false);
    onSelect(id);
  };

  if (rail) {
    if (!records.length) return null;
    const activeRecord = records.find((r) => r.id === activeId);
    return (
      <section className={cx("pt-open-records", "pt-open-records--rail", className)} aria-label={label} {...rest}>
        <Popover
          open={allOpen}
          onOpenChange={setAllOpen}
          side="right"
          align="end"
          width="md"
          title={`${label} · ${records.length}`}
          trigger={
            <button type="button" className={cx("pt-nav-item", "pt-open-records__rail-button", activeRecord && "pt-nav-item--active")} aria-label={`${label}, ${records.length}${activeRecord ? `. Viewing ${activeRecord.title}` : ""}`}>
              <Icon name="list" size="nav" className="pt-nav-item__icon" />
              <CountBadge count={records.length} tone={activeRecord ? "selected" : "neutral"} className="pt-open-records__rail-count" aria-hidden="true" />
            </button>
          }
        >
          <AllRecords records={records} activeId={activeId} onSelect={select} onClose={onClose} />
        </Popover>
      </section>
    );
  }

  const menu: MenuItem[] = [
    ...(records.length ? [{ id: "all", label: `Show all ${records.length}`, icon: "list" as IconName, onSelect: () => setAllOpen(true) }] : []),
    ...(onCloseOthers && activeId && records.length > 1 ? [{ id: "others", label: "Close other records", icon: "x" as IconName, onSelect: () => onCloseOthers(activeId) }] : []),
    ...(onReopen ? [{ id: "reopen", label: "Reopen closed record", icon: "rotate-ccw" as IconName, onSelect: onReopen }] : []),
    ...(onCloseAll && records.length ? [{ id: "close-all", label: "Close all", icon: "x" as IconName, destructive: true, onSelect: onCloseAll }] : []),
  ];

  const rowKeys = (event: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (event.altKey && onReorder && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const i = records.findIndex((r) => r.id === id);
      const j = i + (event.key === "ArrowUp" ? -1 : 1);
      if (records[j]) {
        event.preventDefault();
        onReorder(id, records[j].id);
        requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-open-record="${CSS.escape(id)}"]`)?.focus());
      }
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const rows = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-open-record]") ?? [])];
      const i = rows.indexOf(event.currentTarget);
      event.preventDefault();
      rows[(i + (event.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length]?.focus();
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      close(id);
    }
  };

  const drag = (id: string) =>
    onReorder
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", id);
            setDragging(id);
          },
          onDragOver: (e: DragEvent) => {
            if (!dragging || dragging === id) return;
            e.preventDefault();
            setOver(id);
          },
          onDragLeave: () => setOver((o) => (o === id ? null : o)),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            if (dragging && dragging !== id) onReorder(dragging, id);
            setDragging(null);
            setOver(null);
          },
          onDragEnd: () => {
            setDragging(null);
            setOver(null);
          },
        }
      : {};

  return (
    <section className={cx("pt-open-records", className)} data-expanded={expanded} aria-labelledby={`${baseId}-title`} {...rest}>
      <div className="pt-open-records__head">
        <button ref={toggleRef} type="button" className="pt-open-records__toggle" aria-expanded={expanded} aria-controls={`${baseId}-body`} onClick={() => setExpanded(!expanded)}>
          <Icon name="chevron-down" size="xs" className="pt-open-records__chevron" />
          <span id={`${baseId}-title`} className="pt-open-records__title">
            {label}
          </span>
          {records.length > 0 && <CountBadge count={records.length} />}
        </button>
        <Popover
          open={allOpen}
          onOpenChange={setAllOpen}
          side="right"
          align="end"
          width="md"
          title={`${label} · ${records.length}`}
          trigger={
            // Opened from the ⋯ menu ("Show all"); this anchor only positions the popover.
            <button type="button" className="pt-visually-hidden" tabIndex={-1} aria-hidden="true" />
          }
        >
          <AllRecords records={records} activeId={activeId} onSelect={select} onClose={onClose} />
        </Popover>
        {menu.length > 0 && <Menu align="start" side="right" items={menu} aria-label={`${label} options`} trigger={<IconButton icon="more-horizontal" label={`${label} options`} variant="ghost" size="xs" />} />}
      </div>
      <div ref={bodyRef} id={`${baseId}-body`} className="pt-open-records__body" inert={!expanded} aria-hidden={!expanded}>
        {records.length === 0 ? (
          <p className="pt-open-records__empty">Records you open stay here while you work.</p>
        ) : (
          <ul ref={listRef} className="pt-open-records__list" aria-label={label}>
            {records.map((r) => {
              const active = r.id === activeId;
              return (
                <li
                  key={r.id}
                  className={cx("pt-open-records__row", dragging === r.id && "pt-open-records__row--dragging", over === r.id && "pt-open-records__row--over")}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      close(r.id);
                    }
                  }}
                  {...drag(r.id)}
                >
                  <button
                    type="button"
                    data-open-record={r.id}
                    className={cx("pt-nav-item", active && "pt-nav-item--active")}
                    aria-current={active ? "page" : undefined}
                    aria-label={nameOf(r)}
                    onClick={() => onSelect(r.id)}
                    onKeyDown={(e) => rowKeys(e, r.id)}
                  >
                    <Icon name={r.icon} size="nav" className="pt-nav-item__icon" />
                    <span className="pt-nav-item__label">{r.title}</span>
                  </button>
                  {r.unsaved && <span className="pt-open-records__dot" title="Unsaved changes" aria-hidden="true" />}
                  <IconButton icon="x" label={`Close ${r.title}`} variant="ghost" size="xs" tooltip={false} className="pt-open-records__close" onClick={() => close(r.id)} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export interface OpenRecordsSwitcherProps extends Pick<OpenRecordsListProps, "records" | "activeId" | "onClose" | "onCloseAll" | "label"> {
  /** null = back to the module page. */
  onSelect: (id: string | null) => void;
  /** The module page the member is on ("Queries"), offered first. */
  home?: { label: string; icon: IconName };
  /** "Find and open a record" (usually opens the command palette). */
  onSearch?: () => void;
}

/**
 * Small screens (< 1000px): a topbar button with the open-record count that opens a Modal listing them
 * (56px rows; overlay hierarchy: drawer = notifications only, medium content = Modal). Hidden at desktop widths, where the sidebar list is visible. Put it in AppShell `topbarActions`.
 */
export function OpenRecordsSwitcher({ records, activeId, onSelect, onClose, onCloseAll, home, onSearch, label = "Open records" }: OpenRecordsSwitcherProps) {
  const [open, setOpen] = useState(false);
  const pick = (id: string | null) => {
    setOpen(false);
    onSelect(id);
  };
  const unsaved = records.some((r) => r.unsaved);
  return (
    <>
      <Tooltip content={label}>
        <button type="button" className="pt-open-records-switch" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}, ${records.length}${unsaved ? ", unsaved changes" : ""}`} onClick={() => setOpen(true)}>
          <span className="pt-open-records-switch__count" aria-hidden="true">
            {records.length > 99 ? "99" : records.length}
          </span>
          {unsaved && <span className="pt-open-records__dot pt-open-records-switch__dot" aria-hidden="true" />}
        </button>
      </Tooltip>
      <Modal open={open} onOpenChange={setOpen} size="sm" title={`${label} · ${records.length}`} description="Tap one to switch to it.">
        <div className="pt-open-records-sheet">
          {home && (
            <button type="button" className={cx("pt-open-records-sheet__home", activeId === null && "pt-open-records-sheet__home--active")} aria-current={activeId === null ? "page" : undefined} onClick={() => pick(null)}>
              <Icon name={home.icon} size="md" />
              <span>{home.label}</span>
            </button>
          )}
          {records.length ? <AllRecords records={records} activeId={activeId} onSelect={pick} onClose={onClose} touch /> : <p className="pt-open-records__empty">Nothing open yet. Records you open stay here while you work.</p>}
          {(onSearch || (onCloseAll && records.length > 0)) && (
            <div className="pt-open-records-sheet__actions">
              {onSearch && (
                <button type="button" className="pt-open-records-sheet__search" onClick={() => (setOpen(false), onSearch())}>
                  <Icon name="search" size="md" /> Find and open a record
                </button>
              )}
              {onCloseAll && records.length > 0 && (
                <button type="button" className="pt-open-records-sheet__close-all" onClick={onCloseAll}>
                  Close all
                </button>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
