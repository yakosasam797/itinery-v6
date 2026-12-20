import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent, CSSProperties, HTMLAttributes, KeyboardEvent, MouseEvent } from "react";
import { Icon } from "../../icons";
import { IconButton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import { SeasonHeader } from "../SeasonHeader/SeasonHeader";
import { formatPercent, formatRate, pricingFormatters } from "../format";
import {
  changePercent,
  changedRateKeys,
  displayedAmount,
  flattenColumns,
  formatRatePaste,
  marginPercent,
  parseRateAmount,
  parseRatePaste,
  rateCellKey,
  sellOf,
  validateRateCell,
  type RateCellValue,
  type RateDisplay,
  type RateMatrixGroup,
  type RateMatrixMode,
  type RateMatrixRow,
  type RateMatrixValues,
} from "../model";

export interface RateMatrixProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onChange" | "onPaste" | "onCopy"> {
  /** Accessible name of the grid, e.g. "Room rates per night". Required. */
  "aria-label": string;
  /** Row axis: room types, vehicle types, activity slots. Rows sharing `group` get one group header. */
  rows: RateMatrixRow[];
  /** Column groups: seasons (with date ranges and blackouts), each with sub-columns (CP/MAP/AP, Single/Double…). */
  groups: RateMatrixGroup[];
  /** Cell values keyed by rateCellKey(rowId, groupId, columnId). */
  values: RateMatrixValues;
  /** Called with the whole next value map and the keys that changed (edit, paste, fill, clear). */
  onValuesChange?: (next: RateMatrixValues, changedKeys: string[]) => void;
  /** view (default) is read-only; edit enables typing, paste, clear and the row menu. */
  mode?: RateMatrixMode;
  /** Which price is shown and edited. sell adds a margin hint. Both are internal-only. */
  display?: RateDisplay;
  /** Derives sell from cost when a cell has no explicit sell. */
  markupPercent?: number;
  /** Saved values; cells that differ are highlighted as changed. */
  baseline?: RateMatrixValues;
  /** Previous version's values; view cells show ↑/↓ % against them (cost display). */
  previousValues?: RateMatrixValues;
  /** Name of the previous version for hints, e.g. "v3". */
  previousLabel?: string;
  /** Header of the row column. Default "Room type". */
  rowHeaderLabel?: string;
  /** Pricing basis, shown in the top-left corner and read as the grid's description, e.g. "Per room per night · double occupancy". */
  unit?: string;
  /** ISO 4217. Default INR. */
  currency?: string;
}

type Pos = { r: number; c: number };
type Editing = Pos & { draft: string; error?: string };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const isTypingKey = (e: KeyboardEvent) => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /[\d.\-₹]/.test(e.key);

/**
 * Spreadsheet-like price grid for rate cards: rows (room / vehicle / slot) × seasons × sub-columns
 * (meal plan / occupancy). role="grid" with a roving active cell: arrows move, Shift+arrows select,
 * Home/End, Ctrl+Home/End. In edit mode Enter/F2 or typing edits, Enter/Tab commit and move,
 * Escape cancels, Delete clears, Ctrl+V pastes tab-separated cells from a spreadsheet, Ctrl+C copies.
 * Sticky row column and header rows; horizontal scroll with faded edges. Internal pricing only.
 */
export function RateMatrix({
  "aria-label": ariaLabel,
  rows,
  groups,
  values,
  onValuesChange,
  mode = "view",
  display = "cost",
  markupPercent,
  baseline,
  previousValues,
  previousLabel,
  rowHeaderLabel = "Room type",
  unit,
  currency,
  className,
  ...rest
}: RateMatrixProps) {
  const id = useId();
  const editable = mode === "edit" && Boolean(onValuesChange);
  const columns = useMemo(() => flattenColumns(groups), [groups]);
  const colCount = columns.length + 1; // + row header
  const [active, setActive] = useState<Pos>({ r: 0, c: 1 });
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 1 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [menuRow, setMenuRow] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [overflow, setOverflow] = useState({ start: false, end: false });
  const scrollRef = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<string, HTMLElement>());
  const pendingFocus = useRef(false);
  const dragging = useRef(false);
  const wasActive = useRef(false);
  // Mirrors `editing` so blur-after-commit (the input unmounting) never commits twice.
  const editRef = useRef<Editing | null>(null);
  editRef.current = editing;

  const changed = useMemo(() => new Set(baseline ? changedRateKeys(values, baseline) : []), [values, baseline]);

  // Keep the active cell inside the grid when rows/columns change.
  useEffect(() => {
    setActive((p) => ({ r: clamp(p.r, 0, Math.max(0, rows.length - 1)), c: clamp(p.c, 0, colCount - 1) }));
    setAnchor((p) => ({ r: clamp(p.r, 0, Math.max(0, rows.length - 1)), c: clamp(p.c, 0, colCount - 1) }));
  }, [rows.length, colCount]);

  useEffect(() => {
    if (!editable) setEditing(null);
  }, [editable]);

  // ---------- overflow (fade edges + sticky column shadow)
  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setOverflow((prev) => {
      const next = { start: el.scrollLeft > 1, end: max - el.scrollLeft > 1 };
      return prev.start === next.start && prev.end === next.end ? prev : next;
    });
  }, []);
  useLayoutEffect(() => {
    measure();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, colCount]);

  // ---------- geometry helpers
  const keyAt = (p: Pos) => {
    const row = rows[p.r];
    const col = columns[p.c - 1];
    return row && col ? rateCellKey(row.id, col.group.id, col.column.id) : "";
  };
  const cellId = (p: Pos) => `${id}-r${p.r}-c${p.c}`;
  const range = useMemo(() => {
    if (anchor.c === 0 || active.c === 0) return { r0: active.r, r1: active.r, c0: active.c, c1: active.c };
    return { r0: Math.min(anchor.r, active.r), r1: Math.max(anchor.r, active.r), c0: Math.min(anchor.c, active.c), c1: Math.max(anchor.c, active.c) };
  }, [anchor, active]);
  const inRange = (r: number, c: number) => c > 0 && r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1;
  const multi = range.r1 > range.r0 || range.c1 > range.c0;

  const ensureVisible = (p: Pos) => {
    const scroller = scrollRef.current;
    const el = cells.current.get(cellId(p));
    if (!scroller || !el) return;
    const sticky = scroller.querySelector<HTMLElement>("[data-sticky-col]")?.offsetWidth ?? 0;
    if (p.c > 0) {
      const left = el.offsetLeft - sticky;
      const right = el.offsetLeft + el.offsetWidth - scroller.clientWidth;
      if (scroller.scrollLeft > left) scroller.scrollLeft = left;
      else if (scroller.scrollLeft < right) scroller.scrollLeft = right;
    }
    el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  useEffect(() => {
    if (!pendingFocus.current || editing) return;
    pendingFocus.current = false;
    const el = cells.current.get(cellId(active));
    el?.focus({ preventScroll: true });
    ensureVisible(active);
  });

  const moveTo = (p: Pos, extend = false) => {
    const next = { r: clamp(p.r, 0, rows.length - 1), c: clamp(p.c, 0, colCount - 1) };
    setActive(next);
    if (!extend) setAnchor(next);
    pendingFocus.current = true;
  };

  // ---------- value changes
  const amountOf = (key: string) => displayedAmount(values[key], display, markupPercent);
  const apply = (updates: { key: string; amount: number | null }[], message?: string) => {
    if (!onValuesChange) return 0;
    const next: Record<string, RateCellValue> = { ...values };
    const keys: string[] = [];
    for (const { key, amount } of updates) {
      if (!key || amountOf(key) === amount) continue;
      const cell = values[key] ?? { cost: null };
      next[key] = display === "cost" ? { ...cell, cost: amount } : { ...cell, sell: amount };
      keys.push(key);
    }
    if (keys.length) onValuesChange(next, keys);
    if (message) setAnnouncement(message);
    return keys.length;
  };

  const startEdit = (p: Pos, draft?: string) => {
    if (!editable || p.c === 0) return;
    const amount = amountOf(keyAt(p));
    setEditing({ ...p, draft: draft ?? (amount == null ? "" : String(amount)) });
  };

  const commit = (edit: Editing, move?: { dr: number; dc: number }) => {
    const parsed = parseRateAmount(edit.draft);
    if (parsed === undefined) {
      setEditing({ ...edit, error: "Enter an amount in rupees, e.g. 5200" });
      return;
    }
    editRef.current = null;
    apply([{ key: keyAt(edit), amount: parsed }]);
    setEditing(null);
    let next: Pos = { r: edit.r, c: edit.c };
    if (move) {
      next = { r: edit.r + move.dr, c: edit.c + move.dc };
      if (next.c > colCount - 1 && next.r < rows.length - 1) next = { r: next.r + 1, c: 1 };
      if (next.c < 1 && next.r > 0) next = { r: next.r - 1, c: colCount - 1 };
      next = { r: clamp(next.r, 0, rows.length - 1), c: clamp(next.c, 1, colCount - 1) };
    }
    moveTo(next);
  };

  const cancel = () => {
    editRef.current = null;
    setEditing(null);
    pendingFocus.current = true;
  };

  const rangeKeys = () => {
    const out: string[] = [];
    for (let r = range.r0; r <= range.r1; r++) for (let c = Math.max(1, range.c0); c <= range.c1; c++) out.push(keyAt({ r, c }));
    return out;
  };

  const plural = (n: number, one: string, other: string) => `${pricingFormatters().number(n)} ${n === 1 ? one : other}`;

  // ---------- keyboard
  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (editing) return; // the editor input handles its own keys
    const mod = e.ctrlKey || e.metaKey;
    const { r, c } = active;
    const extend = e.shiftKey && c > 0;
    const go = (p: Pos) => {
      e.preventDefault();
      moveTo(extend ? { r: p.r, c: Math.max(1, p.c) } : p, extend);
    };
    switch (e.key) {
      case "ArrowUp": return go({ r: r - 1, c });
      case "ArrowDown": return go({ r: r + 1, c });
      case "ArrowLeft": return go({ r, c: c - 1 });
      case "ArrowRight": return go({ r, c: c + 1 });
      case "Home": return go(mod ? { r: 0, c: 0 } : { r, c: 0 });
      case "End": return go(mod ? { r: rows.length - 1, c: colCount - 1 } : { r, c: colCount - 1 });
      case "PageUp": return go({ r: 0, c });
      case "PageDown": return go({ r: rows.length - 1, c });
      case "Escape":
        if (multi) { e.preventDefault(); setAnchor(active); }
        return;
      case "Enter":
      case "F2":
        if (!editable) return;
        e.preventDefault();
        if (c === 0) setMenuRow(rows[r]?.id ?? null);
        else startEdit(active);
        return;
      case "Delete":
      case "Backspace": {
        if (!editable || c === 0) return;
        e.preventDefault();
        const n = apply(rangeKeys().map((key) => ({ key, amount: null })));
        setAnnouncement(n ? `Cleared ${plural(n, "price", "prices")}` : "");
        return;
      }
      case "a":
      case "A":
        if (!mod) break;
        e.preventDefault();
        setAnchor({ r: 0, c: 1 });
        setActive({ r: rows.length - 1, c: colCount - 1 });
        pendingFocus.current = true;
        return;
    }
    if (editable && c > 0 && isTypingKey(e)) {
      e.preventDefault();
      startEdit(active, e.key);
    }
  };

  const onEditorKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!editing) return;
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); commit(editing, { dr: e.shiftKey ? -1 : 1, dc: 0 }); }
    else if (e.key === "Tab") {
      const last = editing.r === rows.length - 1 && editing.c === colCount - 1;
      const first = editing.r === 0 && editing.c === 1;
      if ((!e.shiftKey && last) || (e.shiftKey && first)) { commit(editing); return; }
      e.preventDefault();
      commit(editing, { dr: 0, dc: e.shiftKey ? -1 : 1 });
    } else if (e.key === "Escape") { e.preventDefault(); cancel(); }
  };

  // ---------- clipboard
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (editing || !editable || active.c === 0) return;
    const grid = parseRatePaste(e.clipboardData.getData("text/plain"));
    if (grid.length === 0) return;
    e.preventDefault();
    const updates: { key: string; amount: number | null }[] = [];
    let skipped = 0;
    const single = grid.length === 1 && grid[0].length === 1;
    const push = (r: number, c: number, raw: string) => {
      const amount = parseRateAmount(raw);
      if (amount === undefined) { skipped++; return; }
      updates.push({ key: keyAt({ r, c }), amount });
    };
    let end: Pos;
    if (single && multi) {
      for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) push(r, c, grid[0][0]);
      end = { r: range.r1, c: range.c1 };
    } else {
      const top = range.r0;
      const left = Math.max(1, range.c0);
      const height = Math.min(grid.length, rows.length - top);
      const width = Math.min(Math.max(...grid.map((line) => line.length)), colCount - left);
      for (let i = 0; i < height; i++) for (let j = 0; j < width; j++) {
        const raw = grid[i][j];
        if (raw !== undefined) push(top + i, left + j, raw);
      }
      end = { r: top + height - 1, c: left + width - 1 };
      setAnchor({ r: top, c: left });
    }
    const n = apply(updates);
    setActive(end);
    pendingFocus.current = true;
    setAnnouncement(`Pasted ${plural(n, "price", "prices")}${skipped ? `, skipped ${plural(skipped, "value that is not an amount", "values that are not amounts")}` : ""}`);
  };

  const onCopy = (e: ClipboardEvent<HTMLDivElement>) => {
    if (editing || active.c === 0) return;
    const out: (number | null)[][] = [];
    for (let r = range.r0; r <= range.r1; r++) {
      const line: (number | null)[] = [];
      for (let c = Math.max(1, range.c0); c <= range.c1; c++) line.push(amountOf(keyAt({ r, c })));
      out.push(line);
    }
    e.preventDefault();
    e.clipboardData.setData("text/plain", formatRatePaste(out));
    setAnnouncement(`Copied ${plural(out.length * (out[0]?.length ?? 0), "price", "prices")}`);
  };

  // ---------- mouse
  useEffect(() => {
    const up = () => { dragging.current = false; };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  const onCellMouseDown = (p: Pos) => (e: MouseEvent) => {
    if (editing && editing.r === p.r && editing.c === p.c) return;
    if ((e.target as HTMLElement).closest("button")) return;
    // A second click on the focused active cell edits it (the first click only selects).
    const grid = e.currentTarget.closest('[role="grid"]');
    wasActive.current = active.r === p.r && active.c === p.c && !multi && Boolean(grid?.contains(document.activeElement));
    if (e.shiftKey && p.c > 0 && active.c > 0) {
      e.preventDefault();
      setActive(p);
    } else {
      setActive(p);
      setAnchor(p);
      dragging.current = p.c > 0;
    }
    pendingFocus.current = true;
  };
  const onCellMouseEnter = (p: Pos) => () => {
    if (dragging.current && p.c > 0) setActive(p);
  };
  const onCellClick = (p: Pos) => () => {
    if (wasActive.current && editable && p.c > 0 && !editing) startEdit(p);
    wasActive.current = false;
  };

  // ---------- row menu
  const rowAmounts = (rowId: string) => columns.map(({ group, column }) => amountOf(rateCellKey(rowId, group.id, column.id)));
  const rowMenu = (row: RateMatrixRow): MenuItem[] => {
    const first = groups[0];
    const items: MenuItem[] = [];
    if (first && groups.length > 1) {
      items.push({
        id: "fill-right",
        label: `Copy ${first.name} rates to all seasons`,
        icon: "duplicate",
        onSelect: () => {
          const updates: { key: string; amount: number | null }[] = [];
          groups.slice(1).forEach((g) => g.columns.forEach((col, i) => {
            const source = first.columns.find((fc) => fc.id === col.id) ?? first.columns[i];
            if (source) updates.push({ key: rateCellKey(row.id, g.id, col.id), amount: amountOf(rateCellKey(row.id, first.id, source.id)) });
          }));
          const n = apply(updates);
          setAnnouncement(`${row.label}: filled ${plural(n, "price", "prices")} from ${first.name}`);
        },
      });
    }
    items.push(
      {
        id: "copy-row",
        label: "Copy row",
        icon: "copy",
        onSelect: () => {
          void navigator.clipboard?.writeText(formatRatePaste([rowAmounts(row.id)])).catch(() => undefined);
          setAnnouncement(`${row.label} copied. Select a cell and paste.`);
        },
      },
      {
        id: "clear-row",
        label: "Clear row",
        icon: "trash",
        destructive: true,
        onSelect: () => {
          const n = apply(columns.map(({ group, column }) => ({ key: rateCellKey(row.id, group.id, column.id), amount: null })));
          setAnnouncement(`${row.label}: cleared ${plural(n, "price", "prices")}`);
        },
      },
    );
    return items;
  };

  // ---------- render
  const style = { "--pt-rate-matrix-count": columns.length } as CSSProperties;
  const register = (p: Pos) => (el: HTMLElement | null) => {
    if (el) cells.current.set(cellId(p), el);
    else cells.current.delete(cellId(p));
  };

  let rowIndex = 2; // aria-rowindex: two header rows
  let lastGroup: string | undefined;

  return (
    <div
      className={cx("pt-rate-matrix", className)}
      data-mode={mode}
      data-display={display}
      data-overflow-start={overflow.start || undefined}
      data-overflow-end={overflow.end || undefined}
      {...rest}
    >
      <div ref={scrollRef} className="pt-rate-matrix__scroll" onScroll={measure}>
        <div
          role="grid"
          aria-label={ariaLabel}
          aria-rowcount={2 + rows.length + new Set(rows.map((r) => r.group).filter(Boolean)).size}
          aria-colcount={colCount}
          aria-describedby={unit ? `${id}-unit` : undefined}
          aria-readonly={!editable || undefined}
          aria-multiselectable="true"
          className="pt-rate-matrix__grid"
          style={style}
          onKeyDown={onGridKeyDown}
          onPaste={onPaste}
          onCopy={onCopy}
        >
          <div role="rowgroup" className="pt-rate-matrix__head">
            <div role="row" aria-rowindex={1} className="pt-rate-matrix__row pt-rate-matrix__row--seasons">
              <div className="pt-rate-matrix__corner pt-rate-matrix__corner--unit" data-sticky-col aria-hidden="true">
                {unit && <span id={`${id}-unit`} className="pt-rate-matrix__unit">{unit}</span>}
              </div>
              {groups.map((group, gi) => {
                const start = 2 + columns.findIndex((col) => col.groupIndex === gi);
                return (
                  <div
                    key={group.id}
                    role="columnheader"
                    aria-colindex={start}
                    aria-colspan={group.columns.length}
                    className="pt-rate-matrix__season"
                    style={{ "--pt-rate-matrix-span": group.columns.length } as CSSProperties}
                  >
                    <SeasonHeader name={group.name} ranges={group.ranges} blackouts={group.blackouts} tone={group.tone} />
                  </div>
                );
              })}
            </div>
            <div role="row" aria-rowindex={2} className="pt-rate-matrix__row pt-rate-matrix__row--columns">
              <div role="columnheader" aria-colindex={1} className="pt-rate-matrix__corner pt-rate-matrix__corner--label" data-sticky-col>
                {rowHeaderLabel}
              </div>
              {columns.map(({ group, column, first }, i) => (
                <div
                  key={`${group.id}-${column.id}`}
                  role="columnheader"
                  aria-colindex={i + 2}
                  className="pt-rate-matrix__col"
                  data-group-start={first || undefined}
                >
                  <VisuallyHidden>{group.name} </VisuallyHidden>
                  <span className="pt-rate-matrix__col-label">{column.label}</span>
                  {column.description && <span className="pt-rate-matrix__col-description">{column.description}</span>}
                </div>
              ))}
            </div>
          </div>

          <div role="rowgroup" className="pt-rate-matrix__body">
            {rows.map((row, r) => {
              const groupHeader = row.group && row.group !== lastGroup ? row.group : null;
              lastGroup = row.group;
              if (groupHeader) rowIndex++;
              rowIndex++;
              const headerPos = { r, c: 0 };
              const headerActive = active.r === r && active.c === 0;
              return (
                <Fragment key={row.id}>
                  {groupHeader && (
                    <div role="row" aria-rowindex={rowIndex - 1} className="pt-rate-matrix__row pt-rate-matrix__row--group">
                      <div role="rowheader" aria-colindex={1} aria-colspan={colCount} className="pt-rate-matrix__group">
                        <span className="pt-rate-matrix__group-label">{groupHeader}</span>
                      </div>
                    </div>
                  )}
                  <div role="row" aria-rowindex={rowIndex} className="pt-rate-matrix__row" data-active-row={active.r === r || undefined}>
                    <div
                      ref={register(headerPos)}
                      id={cellId(headerPos)}
                      role="rowheader"
                      aria-colindex={1}
                      tabIndex={headerActive ? 0 : -1}
                      className="pt-rate-matrix__cell pt-rate-matrix__rowhead"
                      data-sticky-col
                      onMouseDown={onCellMouseDown(headerPos)}
                    >
                      {row.icon && <Icon name={row.icon} size="md" className="pt-rate-matrix__row-icon" />}
                      <span className="pt-rate-matrix__row-text">
                        <span className="pt-rate-matrix__row-label">{row.label}</span>
                        {row.description && <span className="pt-rate-matrix__row-description">{row.description}</span>}
                      </span>
                      {editable && (
                        <Menu
                          open={menuRow === row.id}
                          onOpenChange={(open) => {
                            setMenuRow(open ? row.id : null);
                            if (!open) {
                              setActive(headerPos);
                              setAnchor(headerPos);
                              window.setTimeout(() => cells.current.get(cellId(headerPos))?.focus({ preventScroll: true }), 0);
                            }
                          }}
                          aria-label={`Actions for ${row.label}`}
                          trigger={
                            <IconButton
                              icon="more-horizontal"
                              label={`Actions for ${row.label}`}
                              variant="ghost"
                              size="xs"
                              tabIndex={-1}
                              tooltip={false}
                              className="pt-rate-matrix__row-menu"
                              onKeyDown={(e) => {
                                // Arrow keys navigate the grid, they do not open the menu.
                                if (e.key.startsWith("Arrow")) e.preventDefault();
                              }}
                            />
                          }
                          items={rowMenu(row)}
                        />
                      )}
                    </div>
                    {columns.map(({ group, column, first }, i) => {
                      const p = { r, c: i + 1 };
                      const key = rateCellKey(row.id, group.id, column.id);
                      const cell = values[key];
                      const amount = displayedAmount(cell, display, markupPercent);
                      const issues = validateRateCell(cell, display, markupPercent);
                      const issue = issues.find((x) => x.level === "error") ?? issues[0];
                      const isActive = active.r === r && active.c === p.c;
                      const isEditing = editing && editing.r === r && editing.c === p.c;
                      const isChanged = changed.has(key);
                      const hint = cellHint(cell, amount, display, markupPercent, previousValues?.[key], previousLabel);
                      const errorId = `${cellId(p)}-error`;
                      return (
                        <div
                          key={key}
                          ref={register(p)}
                          id={cellId(p)}
                          role="gridcell"
                          aria-colindex={i + 2}
                          aria-selected={inRange(r, p.c)}
                          aria-invalid={issue?.level === "error" || undefined}
                          tabIndex={isActive && !isEditing ? 0 : -1}
                          className="pt-rate-matrix__cell pt-rate-matrix__price"
                          data-group-start={first || undefined}
                          data-active={isActive || undefined}
                          data-in-range={(multi && inRange(r, p.c)) || undefined}
                          data-changed={isChanged || undefined}
                          data-issue={issue?.level}
                          data-empty={amount == null || undefined}
                          onMouseDown={onCellMouseDown(p)}
                          onMouseEnter={onCellMouseEnter(p)}
                          onClick={onCellClick(p)}
                          onDoubleClick={() => startEdit(p)}
                        >
                          {isEditing ? (
                            <>
                              <input
                                autoFocus
                                className="pt-rate-matrix__input"
                                inputMode="decimal"
                                autoComplete="off"
                                aria-label={`${row.label}, ${group.name} ${column.label}, ${display}`}
                                aria-invalid={Boolean(editing.error) || undefined}
                                aria-describedby={editing.error ? errorId : undefined}
                                value={editing.draft}
                                onFocus={(e) => {
                                  // Typed-to-start keeps the caret after the first character; Enter/F2 selects the value.
                                  const input = e.currentTarget;
                                  if (editing.draft.length === 1) input.setSelectionRange(1, 1);
                                  else input.select();
                                }}
                                onChange={(e) => setEditing({ ...editing, draft: e.target.value, error: undefined })}
                                onKeyDown={onEditorKeyDown}
                                onBlur={() => {
                                  // Clicking away commits a valid draft and drops an invalid one; focus stays where the user clicked.
                                  const edit = editRef.current;
                                  if (!edit) return;
                                  editRef.current = null;
                                  const parsed = parseRateAmount(edit.draft);
                                  if (parsed !== undefined) apply([{ key: keyAt(edit), amount: parsed }]);
                                  setEditing(null);
                                }}
                              />
                              {editing.error && (
                                <span id={errorId} role="alert" className="pt-rate-matrix__editor-error">
                                  {editing.error}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="pt-rate-matrix__amount">{amount == null ? "—" : formatRate(amount, currency)}</span>
                              {amount == null && <VisuallyHidden>Not priced</VisuallyHidden>}
                              {hint && (
                                <span className="pt-rate-matrix__hint" data-tone={hint.tone}>
                                  {hint.icon && <Icon name={hint.icon} size="xs" />}
                                  <span aria-hidden="true">{hint.text}</span>
                                  <VisuallyHidden>{hint.sr}</VisuallyHidden>
                                </span>
                              )}
                              {isChanged && <VisuallyHidden>, changed</VisuallyHidden>}
                              {issue && (
                                <span className="pt-rate-matrix__issue" data-level={issue.level}>
                                  <Icon name={issue.level === "error" ? "alert-circle" : "alert-triangle"} size="xs" />
                                  <VisuallyHidden>, {issue.message}</VisuallyHidden>
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
      <VisuallyHidden as="div" aria-live="polite">
        {announcement}
      </VisuallyHidden>
    </div>
  );
}

function cellHint(
  cell: RateCellValue | undefined,
  amount: number | null,
  display: RateDisplay,
  markupPercent: number | undefined,
  previous: RateCellValue | undefined,
  previousLabel: string | undefined,
): { text: string; sr: string; tone: "muted" | "override" | "up" | "down"; icon?: "arrow-up" | "arrow-down" } | null {
  if (amount == null || !cell) return null;
  if (display === "sell") {
    const margin = marginPercent(cell.cost, sellOf(cell, markupPercent));
    if (margin == null) return null;
    // A negotiated sell (explicit, not cost + markup) stands out so overrides are easy to scan.
    const override = cell.sell != null && markupPercent != null;
    return {
      text: `${formatPercent(margin)} margin`,
      sr: `, ${formatPercent(margin)} margin${override ? ", sell override" : ""}`,
      tone: override ? "override" : "muted",
    };
  }
  if (!previous) return null;
  const pct = changePercent(amount, previous.cost);
  if (pct == null || pct === 0) return null;
  const up = pct > 0;
  return {
    text: formatPercent(pct, true),
    sr: `, ${up ? "up" : "down"} ${formatPercent(pct, true)}${previousLabel ? ` from ${previousLabel}` : ""}`,
    tone: up ? "up" : "down",
    icon: up ? "arrow-up" : "arrow-down",
  };
}
