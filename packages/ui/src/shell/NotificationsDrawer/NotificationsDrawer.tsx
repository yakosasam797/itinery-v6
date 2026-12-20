import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Avatar, Button, CountBadge, IconButton, Kbd, Skeleton, Tooltip } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import type { StatusTone } from "../../primitives";
import { SegmentedControl } from "../../forms";
import { EmptyState, FilterChips, FilterMenu } from "../../data";
import type { FilterGroup, FilterValue } from "../../data";
import { Drawer } from "../../overlays";
import { cx } from "../../utils/cx";

const fmt = createFormatters();

/** One notification, already rendered to words by the app (the same sentence the email uses). */
export interface NotificationRowData {
  id: string;
  /** "Asha assigned you Query Q-102". The actor's first name, when it leads, is set in bold. */
  sentence: string;
  /** A person did it → their avatar. */
  actor?: { name: string; avatarSrc?: string };
  /** A system event → this icon in a toned tile (accepted = success, declined = danger, due = warning…). */
  icon?: IconName;
  tone?: StatusTone;
  /** One line of in-app context: the note that mentions you, the decline reason. Never in email. */
  context?: string;
  /** Record title; null when the member can no longer open it (the name is then never shown). */
  recordTitle?: string | null;
  /** Plain reason: "You're assigned", "Mentioned you", "Following", "Agency". */
  reason: string;
  /** Assigned / mentioned / direct / mandatory: sorted first and counted in the group header. */
  needsYou?: boolean;
  /** Instant (ISO). */
  at: string;
  unread: boolean;
  /** False for deleted / no-longer-accessible records: the row is inert. */
  canOpen: boolean;
  /** "Query Q-1079" — used in "Mute Query Q-1079" and the Undo strip. */
  recordName?: string;
}

/** A row plus, optionally, older rows about the same record folded under it ("and 2 more"). */
export interface NotificationEntry {
  item: NotificationRowData;
  more?: NotificationRowData[];
}

/** A module group (Queries, Bookings, Finance…). The app orders groups, entries and "needs you" rows. */
export interface NotificationGroup {
  id: string;
  label: string;
  icon?: IconName;
  entries: NotificationEntry[];
}

export type NotificationsTab = "unread" | "all";

export interface NotificationsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Groups for the current tab and filters (the app filters; the drawer renders). */
  groups: NotificationGroup[];
  /** Total unread (bell count, Unread tab count). */
  unreadCount: number;
  tab: NotificationsTab;
  onTabChange: (tab: NotificationsTab) => void;
  /** One "Filter" menu (module, why, period); chips appear when it is set. */
  filters?: { groups: FilterGroup[]; value: FilterValue; onValueChange: (value: FilterValue) => void };
  /** "Now" for relative times (ISO). Default: the current time. */
  now?: string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** Open the record (the drawer stays open on desktop). `background`: Ctrl/⌘ + click or Enter, middle click. */
  onOpen: (row: NotificationRowData, options: { background: boolean }) => void;
  onSetRead: (ids: string[], read: boolean) => void;
  /** "Mark all read" — everything in the current tab and filters (the app knows which ids). */
  onMarkAllRead?: () => void;
  onCopyLink?: (row: NotificationRowData) => void;
  /** Mute the row's record; the drawer shows an Undo strip that calls `onUnmute`. */
  onMute?: (row: NotificationRowData) => void;
  onUnmute?: (row: NotificationRowData) => void;
  /** Settings gear (Personal settings → Notifications). */
  onOpenSettings?: () => void;
  /** Shows "Load more" (30 at a time). */
  onLoadMore?: () => void;
}

const TONE_CLASS: Record<StatusTone, string> = {
  success: "pt-ntf-row__tile--success",
  danger: "pt-ntf-row__tile--danger",
  warning: "pt-ntf-row__tile--warning",
  info: "pt-ntf-row__tile--info",
  neutral: "pt-ntf-row__tile--neutral",
};

/** NTF §7.3 compact time: "now", "2m", "3h", "Yesterday", then "28 Sep". */
export function shortTime(at: string, now: string | number = Date.now()): string {
  const diff = Math.max(0, (typeof now === "number" ? now : Date.parse(now)) - Date.parse(at));
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  if (h < 48) return "Yesterday";
  return fmt.dayMonth(at);
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export interface NotificationRowProps {
  row: NotificationRowData;
  now?: string;
  focused?: boolean;
  /** Folded row under a bundle head: no leading tile, smaller sentence. */
  nested?: boolean;
  more?: { count: number; expanded: boolean; onToggle: () => void };
  onFocusRow?: (id: string) => void;
  onOpen: NotificationsDrawerProps["onOpen"];
  onSetRead: NotificationsDrawerProps["onSetRead"];
  onCopyLink?: NotificationsDrawerProps["onCopyLink"];
  onMute?: NotificationsDrawerProps["onMute"];
}

/**
 * One notification: unread dot · avatar or toned system tile · sentence · context · record title and reason ·
 * time. Hover/focus swaps the time for the actions (open in background, mark read/unread, copy link, mute).
 * Screen readers hear one sentence ("Unread. Asha assigned you Query Q-102, Goa honeymoon. You're assigned. 2 minutes ago.").
 */
export function NotificationRow({ row, now, focused, nested, more, onFocusRow, onOpen, onSetRead, onCopyLink, onMute }: NotificationRowProps) {
  const time = shortTime(row.at, now);
  const first = row.actor?.name.split(" ")[0];
  const lead = first && row.sentence.startsWith(first) ? first : null;
  const spoken = `${row.unread ? "Unread. " : ""}${row.sentence}${row.recordTitle ? `, ${row.recordTitle}` : row.canOpen ? "" : ", a record you can no longer open"}. ${row.reason}. ${fmt.relativeTime(row.at, now ? Date.parse(now) : Date.now())}.${more ? ` And ${more.count} more.` : ""}`;
  const open = (event: MouseEvent, background = event.metaKey || event.ctrlKey) => {
    if (!row.canOpen) return;
    if (row.unread) onSetRead([row.id], true);
    onOpen(row, { background });
  };
  const noun = (row.recordName ?? "record").split(" ")[0].toLowerCase();

  return (
    <li className={cx("pt-ntf-row", focused && "pt-ntf-row--focused", nested && "pt-ntf-row--nested", row.unread && "pt-ntf-row--unread")}>
      <span className="pt-ntf-row__dot" aria-hidden="true" />
      {!nested &&
        (row.actor ? (
          <Avatar name={row.actor.name} src={row.actor.avatarSrc} size="sm" tone="person" aria-hidden="true" />
        ) : (
          <span className={cx("pt-ntf-row__tile", TONE_CLASS[row.tone ?? "neutral"])} aria-hidden="true">
            <Icon name={row.icon ?? "bell"} size="sm" />
          </span>
        ))}
      <div className="pt-ntf-row__body">
        <button
          type="button"
          className="pt-ntf-row__main"
          data-ntf-row={row.id}
          disabled={!row.canOpen}
          onFocus={() => onFocusRow?.(row.id)}
          onClick={(e) => open(e)}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              open(e, true);
            }
          }}
        >
          <VisuallyHidden>{spoken}</VisuallyHidden>
          <span className="pt-ntf-row__sentence" aria-hidden="true">
            {lead ? (
              <>
                <strong>{lead}</strong>
                {row.sentence.slice(lead.length)}
              </>
            ) : (
              row.sentence
            )}
          </span>
          {row.context && (
            <span className="pt-ntf-row__context" aria-hidden="true">
              {row.context}
            </span>
          )}
          {!nested && (
            <span className="pt-ntf-row__meta" aria-hidden="true">
              {row.canOpen ? <span className="pt-ntf-row__record">{row.recordTitle}</span> : <em>You no longer have access to this record</em>}
              <span>·</span>
              <span className={cx("pt-ntf-row__reason", row.needsYou && "pt-ntf-row__reason--needs")}>{row.reason}</span>
            </span>
          )}
        </button>
        {more && (
          <button type="button" className="pt-ntf-row__more" aria-expanded={more.expanded} onClick={more.onToggle}>
            <Icon name="chevron-down" size="xs" className="pt-ntf-row__more-chevron" />
            {more.expanded ? "Hide" : `and ${more.count} more on this ${noun}`}
          </button>
        )}
      </div>
      <time dateTime={row.at} className="pt-ntf-row__time" aria-hidden="true">
        {time}
      </time>
      <div className="pt-ntf-row__actions">
        {row.canOpen && <IconButton icon="external-link" label="Open in background (Ctrl Enter)" variant="ghost" size="xs" onClick={() => (row.unread && onSetRead([row.id], true), onOpen(row, { background: true }))} />}
        <IconButton icon={row.unread ? "check" : "circle-dashed"} label={row.unread ? "Mark read (E)" : "Mark unread (E)"} variant="ghost" size="xs" onClick={() => onSetRead([row.id], row.unread)} />
        {row.canOpen && onCopyLink && <IconButton icon="link" label="Copy link" variant="ghost" size="xs" onClick={() => onCopyLink(row)} />}
        {row.canOpen && onMute && <IconButton icon="eye-off" label={`Mute ${row.recordName ?? "this record"} (M)`} variant="ghost" size="xs" onClick={() => onMute(row)} />}
      </div>
    </li>
  );
}

/**
 * The notifications inbox in a focused right Drawer (scrim, focus trapped, Esc / scrim click close).
 * Header (title, unread count, settings, close) · one control row (Unread / All · Filter · Mark all read) ·
 * module groups with "N need you" · rows (NotificationRow), same-record rows folded into "and N more" ·
 * key hints. Keys: J/K move, Enter open, Ctrl/⌘ Enter open in background, E mark read and next,
 * Shift E mark the group read, M mute (Undo strip). Designed loading, error and empty states.
 */
export function NotificationsDrawer(p: NotificationsDrawerProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [muted, setMuted] = useState<NotificationRowData | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const now = p.now;

  useEffect(() => {
    if (!muted) return;
    const t = window.setTimeout(() => setMuted(null), 8000);
    return () => window.clearTimeout(t);
  }, [muted]);

  useEffect(() => {
    if (!p.open) {
      setFocusId(null);
      setMuted(null);
    }
  }, [p.open]);

  const filtersOn = p.filters ? Object.values(p.filters.value).some((v) => v.length > 0) : false;
  const allRows = useMemo(() => p.groups.flatMap((g) => g.entries.flatMap((e) => [e.item, ...(e.more ?? [])])), [p.groups]);
  const byId = useMemo(() => new Map(allRows.map((r) => [r.id, r])), [allRows]);
  const order = p.groups.flatMap((g) => g.entries.flatMap((e) => (expanded.has(e.item.id) ? [e.item.id, ...(e.more ?? []).map((m) => m.id)] : [e.item.id])));
  const groupOf = (id: string) => p.groups.find((g) => g.entries.some((e) => e.item.id === id || e.more?.some((m) => m.id === id)));
  const anyUnread = allRows.some((r) => r.unread);

  const focusRow = (id: string | undefined) => {
    if (!id) return;
    setFocusId(id);
    requestAnimationFrame(() => bodyRef.current?.querySelector<HTMLElement>(`[data-ntf-row="${CSS.escape(id)}"]`)?.focus());
  };
  const mute = (row: NotificationRowData) => {
    p.onMute?.(row);
    setMuted(row);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isTyping(event.target) || event.altKey) return;
    const k = event.key.toLowerCase();
    const i = focusId ? order.indexOf(focusId) : -1;
    const cur = focusId ? byId.get(focusId) : undefined;
    if ((k === "j" || k === "k") && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      focusRow(order[Math.min(order.length - 1, Math.max(0, i + (k === "j" ? 1 : -1)))] ?? order[0]);
    } else if (event.key === "Enter" && cur?.canOpen && (event.target as HTMLElement).dataset?.ntfRow) {
      event.preventDefault();
      if (cur.unread) p.onSetRead([cur.id], true);
      p.onOpen(cur, { background: event.metaKey || event.ctrlKey });
    } else if (k === "e" && event.shiftKey && focusId) {
      event.preventDefault();
      const g = groupOf(focusId);
      if (g) p.onSetRead(g.entries.flatMap((e) => [e.item, ...(e.more ?? [])]).filter((r) => r.unread).map((r) => r.id), true);
    } else if (k === "e" && cur && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      p.onSetRead([cur.id], cur.unread);
      if (cur.unread) focusRow(order[i + 1] ?? order[i - 1]);
    } else if (k === "m" && cur?.canOpen && p.onMute && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      mute(cur);
    }
  };

  const rowProps = { now, onOpen: p.onOpen, onSetRead: p.onSetRead, onCopyLink: p.onCopyLink, onMute: p.onMute ? mute : undefined, onFocusRow: setFocusId };

  return (
    <Drawer open={p.open} onOpenChange={p.onOpenChange} label={`Notifications${p.unreadCount ? `, ${p.unreadCount} unread` : ""}`} onKeyDown={onKeyDown}>
      <div className="pt-ntf">
        <header className="pt-ntf__head">
          <h2 className="pt-ntf__title">Notifications</h2>
          <CountBadge count={p.unreadCount} tone="selected" hideZero />
          <span className="pt-ntf__head-actions">
            {p.onOpenSettings && <IconButton icon="settings" label="Notification settings" variant="ghost" size="sm" onClick={p.onOpenSettings} />}
            <IconButton icon="x" label="Close notifications (Esc)" variant="ghost" size="sm" onClick={() => p.onOpenChange(false)} />
          </span>
        </header>
        <div className="pt-ntf__controls">
          <SegmentedControl
            aria-label="Show notifications"
            size="sm"
            value={p.tab}
            onValueChange={(v) => p.onTabChange(v as NotificationsTab)}
            options={[
              { value: "unread", label: "Unread", count: p.unreadCount },
              { value: "all", label: "All" },
            ]}
          />
          {p.filters && <FilterMenu label="Filter" groups={p.filters.groups} value={p.filters.value} onValueChange={p.filters.onValueChange} />}
          {p.onMarkAllRead && (
            <span className="pt-ntf__mark-all">
              <Button variant="ghost" size="sm" leadingIcon="check-double" disabled={!anyUnread} onClick={p.onMarkAllRead}>
                Mark all read
              </Button>
            </span>
          )}
        </div>
        {p.filters && filtersOn && (
          <div className="pt-ntf__chips">
            <FilterChips groups={p.filters.groups} value={p.filters.value} onValueChange={p.filters.onValueChange} onClearAll={() => p.filters!.onValueChange({})} />
          </div>
        )}
        {muted && (
          <div className="pt-ntf__muted" role="status">
            <Icon name="eye-off" size="sm" />
            <span className="pt-ntf__muted-text">
              Muted <strong>{muted.recordName ?? "this record"}</strong>. You'll still hear if someone mentions you.
            </span>
            {p.onUnmute && (
              <Button variant="link" size="sm" onClick={() => (p.onUnmute?.(muted), setMuted(null))}>
                Undo
              </Button>
            )}
          </div>
        )}
        <div ref={bodyRef} className="pt-ntf__body" aria-busy={p.loading || undefined}>
          {p.loading ? (
            <ul className="pt-ntf__skeleton" aria-label="Loading notifications">
              {Array.from({ length: 7 }, (_, i) => (
                <li key={i} className="pt-ntf__skeleton-row">
                  <Skeleton width={26} height={26} radius="md" />
                  <span className="pt-ntf__skeleton-lines">
                    <Skeleton width={`${78 - (i % 3) * 12}%`} />
                    <Skeleton width="50%" height={10} />
                  </span>
                </li>
              ))}
            </ul>
          ) : p.error ? (
            <div className="pt-ntf__state">
              <EmptyState variant="error" size="sm" title="Couldn't load notifications" description="We'll try again in a minute. Nothing is lost." action={p.onRetry && <Button onClick={p.onRetry}>Retry</Button>} />
            </div>
          ) : p.groups.length === 0 ? (
            <div className="pt-ntf__state">
              {filtersOn ? (
                <EmptyState variant="no-results" size="sm" title="No notifications match these filters." action={<Button onClick={() => p.filters!.onValueChange({})}>Clear filters</Button>} />
              ) : p.tab === "unread" ? (
                <EmptyState variant="first-use" size="sm" icon="check-circle" title="You're all caught up." description="New notifications show up here and on the bell." action={<Button size="sm" onClick={() => p.onTabChange("all")}>Show all</Button>} />
              ) : (
                <EmptyState variant="first-use" size="sm" icon="bell" title="No notifications yet." description="You'll hear about records assigned to you, mentions and customer replies." />
              )}
            </div>
          ) : (
            <>
              {p.groups.map((g) => {
                const rows = g.entries.flatMap((e) => [e.item, ...(e.more ?? [])]);
                const needs = rows.filter((r) => r.needsYou && r.unread).length;
                const unread = rows.filter((r) => r.unread);
                return (
                  <section key={g.id} className="pt-ntf__group" aria-label={`${g.label}${needs ? `, ${needs} need you` : ""}`}>
                    <div className="pt-ntf__group-head">
                      {g.icon && <Icon name={g.icon} size="sm" className="pt-ntf__group-icon" />}
                      <h3 className="pt-ntf__group-title">{g.label}</h3>
                      {needs > 0 && <span className="pt-ntf__needs">{needs} {needs === 1 ? "needs" : "need"} you</span>}
                      {unread.length > 0 && (
                        <Tooltip content={`Mark ${g.label} read (Shift E)`}>
                          <button type="button" className="pt-ntf__group-read" onClick={() => p.onSetRead(unread.map((r) => r.id), true)}>
                            Mark read
                          </button>
                        </Tooltip>
                      )}
                    </div>
                    <ul className="pt-ntf__list">
                      {g.entries.map((e) => {
                        const open = expanded.has(e.item.id);
                        const toggle = () => setExpanded((s) => (s.has(e.item.id) ? new Set([...s].filter((x) => x !== e.item.id)) : new Set([...s, e.item.id])));
                        return [
                          <NotificationRow key={e.item.id} row={e.item} focused={focusId === e.item.id} more={e.more?.length ? { count: e.more.length, expanded: open, onToggle: toggle } : undefined} {...rowProps} />,
                          ...(open ? (e.more ?? []).map((m) => <NotificationRow key={m.id} row={m} nested focused={focusId === m.id} {...rowProps} />) : []),
                        ];
                      })}
                    </ul>
                  </section>
                );
              })}
              {p.onLoadMore && (
                <div className="pt-ntf__more">
                  <Button size="sm" onClick={p.onLoadMore}>
                    Load more
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        <footer className="pt-ntf__keys" aria-hidden="true">
          <span><Kbd>J</Kbd><Kbd>K</Kbd> move</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>Ctrl ↵</Kbd> background</span>
          <span><Kbd>E</Kbd> read</span>
          {p.onMute && <span><Kbd>M</Kbd> mute</span>}
        </footer>
      </div>
    </Drawer>
  );
}
