import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  closestCorners,
  getClientRect,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Announcements, CollisionDetection, DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { CountBadge, IconButton, Meter, Skeleton, Tooltip, useHeadingLevel } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { Money } from "../../content";
import { TabBar } from "../../shell";
import type { Noun } from "../../data";
import { cx } from "../../utils/cx";
import { StageLabel } from "../StageLabel/StageLabel";
import { captureKanbanCardDragGeometry } from "../KanbanCard/captureKanbanCardDragGeometry";
import type { KanbanCardDragGeometry } from "../KanbanCard/captureKanbanCardDragGeometry";
import { KanbanItemContext } from "../shared/itemContext";
import type { KanbanItemContextValue } from "../shared/itemContext";
import type { KanbanColumn, KanbanDropZone, KanbanMove, KanbanMoveResult } from "../shared/types";

export interface KanbanCardState {
  selected: boolean;
  /** Rendering the static copy that follows the pointer. */
  overlay: boolean;
  columnId: string;
}

/** Column header summary: count only · count + ₹ total · count, ₹ total, win probability bar and weighted value. */
export type KanbanColumnSummary = "count" | "total" | "forecast";

export interface KanbanBoardProps<T> extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onSelect"> {
  /** Region name, e.g. "Queries board". */
  label: string;
  /** Stages in order (columns). Closing stages usually go in `dropZones` instead. */
  columns: KanbanColumn[];
  /** Already searched / filtered / sorted (filterRows, searchRows, sortRows). */
  items: T[];
  getId: (item: T) => string;
  getColumn: (item: T) => string;
  /** Spoken name of a card: "query QRY-2118, Goa beach escape". */
  getItemLabel: (item: T) => string;
  /** Return a <KanbanCard/>. */
  renderCard: (item: T, state: KanbanCardState) => ReactNode;
  /**
   * Drag, keyboard drag or the card's "Move to" menu. Return false / Promise<false> to reject (the card goes back).
   * Required unless `readOnly` (without it every move is rejected).
   */
  onMove?: (move: KanbanMove) => KanbanMoveResult;
  /**
   * View-only board (people who may look but not change stages, closed periods, shared views): no drag and drop
   * (no drag affordance, keyboard pick-up or drag instructions), no "Move to" menu, no quick add, no Won/Lost drop
   * zones and no "Drop a card here" hint. Cards still open with a click or Enter (`onSelect`) and keep their own menu items.
   */
  readOnly?: boolean;
  /** Manual order inside a column. Default true; pass false while a SortMenu sort is active. */
  reorder?: boolean;
  /** Selected record: highlighted, aria-current. */
  selectedId?: string | null;
  /** Card click or Enter. */
  onSelect?: (item: T) => void;
  /** Money value of an item (major units) → column ₹ totals and drop-zone totals. */
  getValue?: (item: T) => number;
  /** Default "total" when `getValue` is set, else "count". "forecast" adds probability + weighted value. */
  columnSummary?: KanbanColumnSummary;
  /** Extra header content after the summary, e.g. a "3 stuck" warning. */
  columnMeta?: (column: KanbanColumn, items: T[]) => ReactNode;
  /** Header "…" menu. */
  columnActions?: (column: KanbanColumn) => MenuItem[];
  /** Header "+" → inline one-line create at the top of the column. Hidden on columns with `quickAdd: false`. */
  onQuickAdd?: (columnId: string, title: string) => void;
  /** Header "+" opens the app create surface. Takes precedence over inline quick add. */
  onColumnAdd?: (columnId: string) => void;
  /** Placeholder of the quick-add field. Default "Title". */
  quickAddPlaceholder?: string;
  /** Empty columns collapse to a narrow rail (still a drop target); click to expand. */
  collapseEmpty?: boolean;
  /** Won / Lost targets docked under the board. */
  dropZones?: KanbanDropZone[];
  /** Skeleton columns in the board layout. */
  loading?: boolean;
  /** Replaces the board when `items` is empty and not loading (<EmptyState/>: first use or no results). */
  empty?: ReactNode;
  /** Record noun for announcements and empty columns. Default { one: "card", other: "cards" }. */
  noun?: Noun;
  /**
   * Narrow board (< 640px): "snap" = columns snap one at a time with a stage tab row that follows the
   * scroll (default); "stage" = one column at a time, chosen from the stage tabs.
   */
  mobileLayout?: "snap" | "stage";
  /** Scroller spans the workspace edge to edge with --pt-page-pad padding (like DataTable). Default true. */
  bleed?: boolean;
  /** ISO 4217 for totals. Default INR. */
  currency?: string;
  /** Controlled saved-view IDs; undefined hides the lane. Pinning never changes stage. */
  pinnedIds?: readonly string[];
  /** Save pin metadata for the original item ID. Omit for a view-only saved lane. */
  onPinChange?: (id: string, pinned: boolean) => void;
  pinnedLabel?: string;
  /** Hide only the saved-lane header picker; card Pin/Unpin and drag-to-pin remain. Default true. */
  showPinnedAdd?: boolean;
}

type ContainerMap = Record<string, string[]>;

const DEFAULT_NOUN: Noun = { one: "card", other: "cards" };
const SKELETON_CARDS = [3, 2, 3, 1, 2, 2, 1];

const INSTRUCTIONS =
  "Press Enter to open the card. To move it, press Space to pick it up, use the arrow keys to change stage and position, then Space to drop or Escape to cancel. The card's actions menu also has Move to.";

// Prefer the card under the pointer, then the column/zone under it; keyboard (no pointer) → closest corners.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length > 0) {
    const cards = hits.filter((hit) => args.droppableContainers.find((c) => c.id === hit.id)?.data.current?.type === "card");
    return cards.length > 0 ? cards : hits;
  }
  return closestCorners(args);
};

function isPromise(value: unknown): value is Promise<boolean | void> {
  return typeof value === "object" && value !== null && typeof (value as Promise<unknown>).then === "function";
}

// `CSS` is dnd-kit's helper here; use the platform's CSS.escape for attribute selectors.
const cssEscape = (value: string) => (typeof globalThis.CSS?.escape === "function" ? globalThis.CSS.escape(value) : value.replace(/"/g, '\\"'));

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Workflow board: stages as columns of cards with drag and drop (pointer, touch and keyboard, with
 * screen-reader announcements), a "Move to" menu on every card, column totals, quick add, collapsed
 * empty stages, Won/Lost drop zones, loading and empty states, and a snap/stage-tab layout on narrow screens.
 */
export function KanbanBoard<T>({
  label,
  columns,
  items,
  getId,
  getColumn,
  getItemLabel,
  renderCard,
  onMove,
  readOnly = false,
  reorder = true,
  selectedId = null,
  onSelect,
  getValue,
  columnSummary,
  columnMeta,
  columnActions,
  onQuickAdd,
  onColumnAdd,
  quickAddPlaceholder = "Title",
  collapseEmpty = false,
  dropZones = [],
  loading = false,
  empty,
  noun = DEFAULT_NOUN,
  mobileLayout = "snap",
  bleed = true,
  currency,
  pinnedIds,
  onPinChange,
  pinnedLabel = "Pinned",
  showPinnedAdd = true,
  className,
  ...rest
}: KanbanBoardProps<T>) {
  const summary: KanbanColumnSummary = columnSummary ?? (getValue ? "total" : "count");
  const headingLevel = useHeadingLevel(2);
  const idBase = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [motion, setMotion] = useState({ duration: 0, easing: "linear" });
  useEffect(() => {
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference?.matches ?? false);
    update(); preference?.addEventListener?.("change", update);
    const style = rootRef.current ? getComputedStyle(rootRef.current) : null;
    const duration = style?.getPropertyValue("--pt-motion-base").trim() ?? "";
    const parsed = Number.parseFloat(duration);
    setMotion({ duration: Number.isFinite(parsed) ? parsed * (duration.endsWith("ms") ? 1 : 1000) : 0, easing: style?.getPropertyValue("--pt-motion-ease").trim() || "linear" });
    return () => preference?.removeEventListener?.("change", update);
  }, []);
  const byId = useMemo(() => new Map(items.map((item) => [getId(item), item])), [items, getId]);
  const containerIds = useMemo(() => [...columns.map((c) => c.id), ...dropZones.map((z) => z.id)], [columns, dropZones]);

  const pinnedLaneId = `${idBase}-pinned`;
  const pinnedSet = useMemo(() => new Set(pinnedIds ?? []), [pinnedIds]);
  const pinnedItems = items.filter((item) => pinnedSet.has(getId(item)));
  const pinAliases = new Map<string, string>();
  for (const item of pinnedItems) {
    const original = getId(item);
    let alias = `${idBase}-pinned-card-${original}`;
    while (byId.has(alias) || containerIds.includes(alias)) alias += "-copy";
    pinAliases.set(alias, original);
  }
  const sourceId = (id: UniqueIdentifier) => pinAliases.get(String(id)) ?? String(id);
  const pinAlias = (id: string) => [...pinAliases].find(([, original]) => original === id)?.[0] ?? id;
  const pinnedTarget = (id: UniqueIdentifier) => String(id) === pinnedLaneId || pinAliases.has(String(id));

  const base = useMemo<ContainerMap>(() => {
    const map: ContainerMap = Object.fromEntries(containerIds.map((id) => [id, [] as string[]]));
    for (const item of items) map[getColumn(item)]?.push(getId(item));
    return map;
  }, [items, containerIds, getColumn, getId]);

  const [draft, setDraft] = useState<ContainerMap | null>(null);
  const moveLocked = useRef(false);
  const [pending, setPending] = useState<{ map: ContainerMap; id: string } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragGeometry, setDragGeometry] = useState<KanbanCardDragGeometry | null>(null);
  // The current presentation may be midway through intrinsic title expansion at pickup.
  const dragSnapshot = useRef<{ id: string; geometry: KanbanCardDragGeometry } | null>(null);
  useEffect(() => () => { dragSnapshot.current = null; }, []);
  const measureDraggable = useCallback((node: HTMLElement) => {
    const snapshot = dragSnapshot.current;
    if (snapshot && node.closest<HTMLElement>("[data-kanban-id]")?.dataset.kanbanId === snapshot.id) {
      const { left, top, width, height } = snapshot.geometry.slotRect;
      return { left, top, width, height, right: left + width, bottom: top + height };
    }
    return getClientRect(node, { ignoreTransform: true });
  }, []);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState<string | null>(null);
  const [activeStage, setActiveStage] = useState(pinnedIds == null ? columns[0]?.id ?? "" : pinnedLaneId);
  const origin = useRef<string | null>(null);
  // Kept after the drag ends so the cancel announcement (which runs after onDragCancel) can name it.
  const lastOrigin = useRef<string | null>(null);
  const source = useRef<KanbanMove["source"]>("drag");
  const dropAt = useRef(0);
  const current = draft ?? pending?.map ?? base;
  const currentRef = useRef(current);
  currentRef.current = current;

  useEffect(() => {
    if (!(pinnedIds != null && activeStage === pinnedLaneId) && !columns.some((c) => c.id === activeStage)) setActiveStage(columns[0]?.id ?? "");
  }, [columns, activeStage, pinnedIds, pinnedLaneId]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    // Enter opens the card, so only Space picks it up.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: reducedMotion ? "auto" : "smooth",
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const containerLabel = useCallback(
    (id: string) => columns.find((c) => c.id === id)?.label ?? dropZones.find((z) => z.id === id)?.label ?? id,
    [columns, dropZones],
  );
  const itemLabel = (id: string) => {
    const item = byId.get(sourceId(id));
    return item ? getItemLabel(item) : id;
  };

  const containerOf = (id: UniqueIdentifier, map: ContainerMap = currentRef.current): string | null => {
    const key = sourceId(id);
    if (key in map) return key;
    return Object.keys(map).find((c) => map[c]!.includes(key)) ?? null;
  };

  const position = (id: string, map: ContainerMap) => {
    const c = containerOf(id, map);
    if (!c) return "";
    const list = map[c]!;
    const index = list.indexOf(sourceId(id));
    const isZone = dropZones.some((z) => z.id === c);
    return index < 0 || isZone ? containerLabel(c) : `${containerLabel(c)}, position ${index + 1} of ${list.length}`;
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${itemLabel(String(active.id))}. In ${position(String(active.id), currentRef.current)}.`,
    onDragOver: ({ active, over }) => {
      if (!over) return `${itemLabel(String(active.id))} is no longer over a stage.`;
      if (pinnedTarget(over.id)) return onPinChange ? `${itemLabel(String(active.id))} is over ${pinnedLabel}; drop to save it without changing stage.` : `${pinnedLabel} is a saved view. Drop in a workflow stage to move the card.`;
      const c = containerOf(over.id);
      return c ? `${itemLabel(String(active.id))} is over ${containerLabel(c)}.` : undefined;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${itemLabel(String(active.id))} in ${position(String(active.id), currentRef.current)}.`
        : `Dropped ${itemLabel(String(active.id))}. It stays where it was.`,
    onDragCancel: ({ active }) =>
      `Move cancelled. ${itemLabel(String(active.id))} is back in ${lastOrigin.current ? containerLabel(lastOrigin.current) : "its stage"}.`,
  };

  const focusCard = (id: string) => {
    window.requestAnimationFrame(() => {
      const el = rootRef.current?.querySelector<HTMLElement>(`[data-kanban-id="${cssEscape(id)}"] .pt-kanban-card`);
      el?.focus({ preventScroll: false });
    });
  };

  /** Hand a move to the consumer; keep an optimistic placement while a Promise is pending. */
  const commit = (move: KanbanMove, placement: ContainerMap) => {
    if (moveLocked.current) { setMessage("Wait for the current move to finish."); return; }
    moveLocked.current = true;
    const name = itemLabel(move.id);
    const stays = `${name} stays in ${containerLabel(move.from)}.`;
    const moved = `Moved ${name} to ${containerLabel(move.to)}.`;
    let result: KanbanMoveResult;
    try {
      result = onMove ? onMove(move) : false;
    } catch {
      result = false;
    }
    if (isPromise(result)) {
      setPending({ map: placement, id: move.id });
      result.then(
        (ok) => {
          moveLocked.current = false;
          setPending(null);
          setMessage(ok === false ? stays : move.source === "menu" ? moved : "");
        },
        () => {
          moveLocked.current = false;
          setPending(null);
          setMessage(stays);
        },
      );
    } else if (result === false) {
      moveLocked.current = false;
      setMessage(stays);
    } else if (move.source === "menu") {
      setMessage(moved);
    }
    if (!isPromise(result)) moveLocked.current = false;
    if (move.source === "menu") focusCard(move.id);
  };

  const changePin = (id: string, pinned: boolean) => {
    if (readOnly || !onPinChange) return;
    if (moveLocked.current) { setMessage("Wait for the current move to finish."); return; }
    try {
      onPinChange(id, pinned);
      setMessage(`${pinned ? "Pinned" : "Unpinned"} ${itemLabel(id)}. Its stage stays ${containerLabel(getColumn(byId.get(id)!))}.`);
      focusCard(id);
    } catch { setMessage(`Could not ${pinned ? "pin" : "unpin"} ${itemLabel(id)}. Its stage is unchanged.`); }
  };
  const moveViaMenu = (id: string, to: string) => {
    if (moveLocked.current) { setMessage("Wait for the current move to finish."); return; }
    const from = containerOf(id, base);
    if (!from || from === to) return;
    const placement: ContainerMap = { ...base, [from]: base[from]!.filter((x) => x !== id), [to]: [...(base[to] ?? []).filter((x) => x !== id), id] };
    commit({ id, from, to, beforeId: null, source: "menu" }, placement);
  };

  const onDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    if (moveLocked.current) return;
    // Read the live DOM before Board or dnd-kit changes dragging/expanded state.
    const slot = rootRef.current?.querySelector<HTMLElement>(`[data-kanban-id="${cssEscape(String(active.id))}"]`);
    const geometry = slot ? captureKanbanCardDragGeometry(slot) : null;
    dragSnapshot.current = geometry ? { id: String(active.id), geometry } : null;
    setDragGeometry(geometry);
    const map = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, [...v]]));
    origin.current = containerOf(active.id, map);
    lastOrigin.current = origin.current;
    source.current = activatorEvent instanceof KeyboardEvent ? "keyboard" : "drag";
    setMessage("");
    setDraft(map);
    setActiveId(String(active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || moveLocked.current || pinnedTarget(over.id)) return;
    const activeSourceId = sourceId(active.id);
    const from = containerOf(active.id);
    const to = containerOf(over.id);
    if (!from || !to || from === to) return;
    setDraft((prev) => {
      const map = prev ?? base;
      const sourceList = map[from]!.filter((id) => id !== activeSourceId);
      const target = map[to]!.filter((id) => id !== activeSourceId);
      let index = target.length;
      if (!(String(over.id) in map)) {
        const overIndex = target.indexOf(sourceId(over.id));
        const translated = active.rect.current.translated;
        const below = translated != null && translated.top > over.rect.top + over.rect.height / 2;
        index = overIndex < 0 ? target.length : overIndex + (below ? 1 : 0);
      }
      target.splice(index, 0, activeSourceId);
      return { ...map, [from]: sourceList, [to]: target };
    });
  };

  const finish = () => {
    dragSnapshot.current = null;
    setDragGeometry(null);
    setActiveId(null);
    setDraft(null);
    origin.current = null;
    dropAt.current = Date.now();
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = sourceId(active.id);
    const from = origin.current;
    if (!over || !from || moveLocked.current) return finish();
    if (pinnedTarget(over.id)) { finish(); if (!pinnedSet.has(id)) changePin(id, true); return; }
    let map = currentRef.current;
    const to = containerOf(id, map);
    if (!to) return finish();
    const overContainer = containerOf(over.id, map);
    if (reorder && overContainer === to && sourceId(over.id) !== id && !(String(over.id) in map)) {
      const list = map[to]!;
      map = { ...map, [to]: arrayMove(list, list.indexOf(id), list.indexOf(sourceId(over.id))) };
    }
    const list = map[to]!;
    const beforeId = list[list.indexOf(id) + 1] ?? null;
    const originalList = base[from] ?? [];
    const originalBefore = originalList[originalList.indexOf(id) + 1] ?? null;
    finish();
    if (to !== from || (reorder && beforeId !== originalBefore)) commit({ id, from, to, beforeId, source: source.current }, map);
  };

  // ------------------------------------------------------------ narrow layout: stage tabs follow the scroll
  const onScroll = () => {
    if (mobileLayout !== "snap") return;
    const el = scrollerRef.current;
    if (!el) return;
    const left = el.getBoundingClientRect().left;
    let best: HTMLElement | undefined;
    let bestDistance = Infinity;
    for (const col of el.querySelectorAll<HTMLElement>("[data-column]")) {
      const distance = Math.abs(col.getBoundingClientRect().left - left);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = col;
      }
    }
    if (best?.dataset.column && best.dataset.column !== activeStage) setActiveStage(best.dataset.column);
  };

  const selectStage = (id: string) => {
    if (activeId) return;
    setActiveStage(id);
    if (mobileLayout === "snap") {
      scrollerRef.current?.querySelector<HTMLElement>(`[data-column="${cssEscape(id)}"]`)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", inline: "start", block: "nearest" });
    }
  };

  const rootClass = cx("pt-kanban", bleed && "pt-kanban--bleed", className);

  if (loading) {
    return (
      <div ref={rootRef} className={rootClass} role="region" aria-label={label} aria-busy="true" data-mobile={mobileLayout} {...rest}>
        <div className="pt-kanban__scroller">
          {(pinnedIds == null ? columns : [{ id: pinnedLaneId, label: pinnedLabel }, ...columns]).map((column, i) => (
            <div key={column.id} className={cx("pt-kanban__column", column.id === pinnedLaneId && "pt-kanban__column--pinned")} data-column={column.id} data-active={column.id === activeStage || undefined}>
              <div className="pt-kanban__head">
                <BoardStageLabel stage={column} pinned={column.id === pinnedLaneId} />
              </div>
              <div className="pt-kanban__list">
                {Array.from({ length: SKELETON_CARDS[i % SKELETON_CARDS.length]! }, (_, n) => (
                  <div key={n} className="pt-kanban__skeleton" aria-hidden="true">
                    <Skeleton width="32%" height={10} />
                    <Skeleton width="88%" height={14} />
                    <Skeleton width="58%" height={10} />
                    <Skeleton width="44%" height={18} radius="pill" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {dropZones.length > 0 && !readOnly ? (
          <div className="pt-kanban__zones" aria-hidden="true">
            {dropZones.map((zone) => (
              <div key={zone.id} className="pt-kanban__zone" data-tone={zone.tone}>
                <Icon name={zone.icon} size="md" />
                <span className="pt-kanban__zone-label">{zone.label}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (items.length === 0 && empty != null) {
    return (
      <div ref={rootRef} className={cx(rootClass, "pt-kanban--empty")} role="region" aria-label={label} {...rest}>
        {empty}
      </div>
    );
  }

  const itemsIn = (id: string) => (current[id] ?? []).map((x) => byId.get(x)).filter((x): x is T => x !== undefined);
  const baseItemsIn = (id: string) => (base[id] ?? []).map((x) => byId.get(x)).filter((x): x is T => x !== undefined);
  const moveTargets = readOnly ? [] : [...columns.map((c) => ({ value: c.id, label: c.label })), ...dropZones.map((z) => ({ value: z.id, label: z.label }))];
  const justDropped = () => Date.now() - dropAt.current < 300;
  const Heading = `h${headingLevel}` as "h2";

  const renderItem = (id: string, columnId: string, savedView = false) => {
    const renderId = savedView ? pinAlias(id) : id;
    const item = byId.get(id);
    if (!item) return null;
    if (readOnly) {
      return (
        <StaticSlot key={renderId} id={renderId} columnId={columnId} label={getItemLabel(item)} selected={id === selectedId} onOpen={onSelect ? () => onSelect(item) : undefined}>
          {renderCard(item, { selected: id === selectedId, overlay: false, columnId })}
        </StaticSlot>
      );
    }
    return (
      <SortableSlot
        key={renderId}
        id={renderId}
        sourceId={id}
        locked={pending != null}
        dragGeometry={activeId === renderId ? dragGeometry ?? undefined : undefined}
        motion={reducedMotion ? { ...motion, duration: 0 } : motion}
        pinned={pinnedSet.has(id)}
        onTogglePin={!readOnly && onPinChange ? () => changePin(id, !pinnedSet.has(id)) : undefined}
        columnId={columnId}
        label={getItemLabel(item)}
        selected={id === selectedId}
        pending={pending?.id === id}
        moveTargets={moveTargets}
        onMoveTo={(to) => moveViaMenu(id, to)}
        onOpen={onSelect ? () => { if (!justDropped()) onSelect(item); } : undefined}
      >
        {renderCard(item, { selected: id === selectedId, overlay: false, columnId })}
      </SortableSlot>
    );
  };

  const activeItem = activeId ? byId.get(sourceId(activeId)) : undefined;
  const overlayContext: KanbanItemContextValue | null = activeItem
    ? {
        id: sourceId(activeId!),
        columnId: getColumn(activeItem),
        label: getItemLabel(activeItem),
        overlay: true,
        dragGeometry: dragGeometry ?? undefined,
        selected: false,
        pending: false,
        dragging: false,
        setActivatorRef: () => {},
        moveTargets: [],
        moveTo: () => {},
      }
    : null;

  const List = readOnly ? StaticList : DroppableList;

  const pinPicker = items.filter((item) => !pinnedSet.has(getId(item))).map((item) => ({ id: getId(item), label: getItemLabel(item), onSelect: () => changePin(getId(item), true) }));
  const PinnedList = readOnly ? StaticList : DroppableList;
  const pinnedLane = pinnedIds == null ? null : (
    <section className="pt-kanban__column pt-kanban__column--pinned" data-column={pinnedLaneId} data-active={activeStage === pinnedLaneId || undefined} aria-labelledby={`${pinnedLaneId}-heading`}>
      <header className="pt-kanban__head">
        <Heading id={`${pinnedLaneId}-heading`} className="pt-kanban__title"><Icon name="pin" size="md" className="pt-kanban__pin-icon" />{pinnedLabel}</Heading>
        <BoardCount count={pinnedItems.length} noun={noun} pinned />
        {!readOnly && onPinChange && showPinnedAdd && <span className="pt-kanban__tools"><Menu align="end" items={pinPicker} trigger={<IconButton icon="plus" size="xs" variant="ghost" label="Pin a card" tooltip={false} disabled={pinPicker.length === 0 || pending != null} />} /></span>}
      </header>
      <PinnedList id={pinnedLaneId} label={`${pinnedLabel} ${noun.other}`} ids={[...pinAliases.keys()]} target={activeId != null}>
        {pinnedItems.length === 0 && <div role="listitem" className="pt-kanban__column-empty"><Icon name="pin" size="md" /><span>No pinned {noun.other}</span>{!readOnly && onPinChange && <span className="pt-kanban__column-empty-hint">Pin an existing card to save it here</span>}</div>}
        {pinnedItems.map((item) => renderItem(getId(item), getColumn(item), true))}
      </PinnedList>
    </section>
  );
  const scroller = (
    <div ref={scrollerRef} className="pt-kanban__scroller" onScroll={onScroll}>
      {pinnedLane}
      {columns.map((column) => {
        const ids = current[column.id] ?? [];
        const columnItems = itemsIn(column.id);
        const count = ids.length;
        const over = column.wipLimit != null && count > column.wipLimit;
        const collapsed = collapseEmpty && count === 0 && !expanded.has(column.id) && adding !== column.id;
        if (collapsed) {
          const expand = () => setExpanded((s) => new Set(s).add(column.id));
          return readOnly ? (
            <CollapsedColumnView key={column.id} column={column} dragging={false} active={column.id === activeStage} onExpand={expand} />
          ) : (
            <CollapsedColumn key={column.id} column={column} dragging={activeId != null} active={column.id === activeStage} onExpand={expand} />
          );
        }
        const headingId = `${idBase}-${column.id}`;
        const total = getValue ? sum(baseItemsIn(column.id).map(getValue)) : 0;
        const probability = column.probability ?? 0;
        const canAdd = !readOnly && (onColumnAdd != null || onQuickAdd != null) && column.quickAdd !== false;
        const menuItems = columnActions?.(column) ?? [];
        const isTarget = activeId != null && origin.current !== column.id && ids.includes(sourceId(activeId));
        return (
          <section
            key={column.id}
            className="pt-kanban__column"
            data-column={column.id}
            data-active={column.id === activeStage || undefined}
            data-wip-over={over || undefined}
            aria-labelledby={headingId}
          >
            <header className="pt-kanban__head">
              <Heading id={headingId} className="pt-kanban__title">
                <BoardStageLabel stage={column} />
              </Heading>
              <BoardCount count={count} noun={noun} over={over} />
              {getValue && summary === "total" ? (
                <span className="pt-kanban__total">
                  <Money value={total} notation="compact" currency={currency} />
                </span>
              ) : null}
              {columnMeta ? <span className="pt-kanban__meta">{columnMeta(column, columnItems)}</span> : null}
              {canAdd || menuItems.length > 0 ? (
                <span className="pt-kanban__tools">
                  {canAdd ? (
                    <IconButton icon="plus" label={`Add to ${column.label}`} size="xs" variant="ghost" onClick={() => onColumnAdd ? onColumnAdd(column.id) : setAdding(column.id)} />
                  ) : null}
                  {menuItems.length > 0 ? (
                    <Menu
                      align="end"
                      items={menuItems}
                      trigger={<IconButton icon="more-horizontal" label={`${column.label} options`} size="xs" variant="ghost" />}
                    />
                  ) : null}
                </span>
              ) : null}
            </header>
            {getValue && summary === "forecast" ? (
              <div className="pt-kanban__forecast">
                <Money value={total} notation="compact" currency={currency} className="pt-kanban__forecast-total" />
                <Meter value={probability} max={100} size="sm" tone="primary" aria-label={`${column.label} win probability ${probability}%`} className="pt-kanban__forecast-meter" />
                <span className="pt-kanban__forecast-meta">
                  {probability}% · weighted <Money value={Math.round((total * probability) / 100)} notation="compact" currency={currency} />
                </span>
              </div>
            ) : null}
            {column.wipLimit != null ? (
              <p className="pt-kanban__wip" data-over={over || undefined}>
                <Icon name={over ? "alert-triangle" : "info"} size="xs" />
                {over ? `Over the limit of ${column.wipLimit} by ${count - column.wipLimit}` : `Limit ${column.wipLimit}`}
              </p>
            ) : null}
            <List id={column.id} label={`${column.label} ${noun.other}`} ids={ids} target={isTarget}>
              {canAdd && !onColumnAdd && adding === column.id ? (
                <div role="listitem" className="pt-kanban__adder">
                  <QuickAdd
                    label={`Add to ${column.label}`}
                    placeholder={quickAddPlaceholder}
                    onAdd={(title) => onQuickAdd?.(column.id, title)}
                    onClose={() => setAdding(null)}
                  />
                </div>
              ) : null}
              {ids.length === 0 && !(canAdd && !onColumnAdd && adding === column.id) ? (
                <div role="listitem" className="pt-kanban__column-empty">
                  <Icon name="inbox" size="md" />
                  <span>No {noun.other}</span>
                  {readOnly ? null : <span className="pt-kanban__column-empty-hint">Drop a card here</span>}
                </div>
              ) : null}
              {ids.map((id) => renderItem(id, column.id))}
            </List>
          </section>
        );
      })}
    </div>
  );

  const stages = (
    <div className="pt-kanban__stages">
      <TabBar
        variant="secondary"
        aria-label={`${label} stages`}
        idPrefix={`${idBase}-stage`}
        items={[...(pinnedIds == null ? [] : [{ value: pinnedLaneId, label: pinnedLabel, count: pinnedItems.length, disabled: activeId != null }]), ...columns.map((c) => ({ value: c.id, label: c.label, count: current[c.id]?.length ?? 0, disabled: activeId != null }))]}
        value={activeStage}
        onValueChange={selectStage}
      />
    </div>
  );

  const status = (
    <VisuallyHidden as="div" role="status" aria-live="polite">
      {message}
    </VisuallyHidden>
  );

  if (readOnly) {
    // No DndContext: no sensors, drop targets, drag instructions or overlay — just columns of openable cards.
    return (
      <div ref={rootRef} className={rootClass} role="region" aria-label={label} data-mobile={mobileLayout} data-readonly="true" {...rest}>
        {stages}
        {scroller}
        {status}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={rootClass} role="region" aria-label={label} data-mobile={mobileLayout} data-dragging={activeId ? "true" : undefined} {...rest}>
      {stages}
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ draggable: { measure: measureDraggable }, droppable: { strategy: MeasuringStrategy.Always } }}
        // Scroll the board and its columns while dragging, never the page behind them.
        autoScroll={{ canScroll: (element) => element.tagName !== "MAIN" && element !== document.scrollingElement }}
        accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCTIONS } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={finish}
      >
        {scroller}
        {dropZones.length > 0 ? (
          <div className="pt-kanban__zones" role="group" aria-label={`Close ${noun.other}`}>
            {dropZones.map((zone) => {
              const zoneItems = baseItemsIn(zone.id);
              return (
                <DropZone
                  key={zone.id}
                  zone={zone}
                  count={zoneItems.length}
                  total={getValue ? sum(zoneItems.map(getValue)) : undefined}
                  currency={currency}
                  dragging={activeId != null}
                  targeted={activeId != null && (current[zone.id] ?? []).includes(sourceId(activeId))}
                  noun={noun}
                />
              );
            })}
          </div>
        ) : null}
        <DragOverlay dropAnimation={reducedMotion ? null : motion}>
          {activeItem && overlayContext ? (
            <div className="pt-kanban__overlay" style={dragGeometry ? {
              "--pt-kanban-overlay-width": `${dragGeometry.cardWidth}px`,
              "--pt-kanban-overlay-height": `${dragGeometry.cardHeight}px`,
            } as CSSProperties : undefined}>
              <KanbanItemContext.Provider value={overlayContext}>
                {renderCard(activeItem, { selected: false, overlay: true, columnId: overlayContext.columnId })}
              </KanbanItemContext.Provider>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {status}
    </div>
  );
}

// ---------------------------------------------------------------- internals

// Board headers own their compact uppercase presentation; shared StageLabel remains unchanged elsewhere.
function BoardStageLabel({ stage, pinned = false }: { stage: Pick<KanbanColumn, "label" | "tone">; pinned?: boolean }) {
  return <span className="pt-kanban__stage" data-tone={stage.tone ?? "neutral"}>
    {pinned ? <Icon name="pin" size="md" className="pt-kanban__pin-icon" /> : <span className="pt-kanban__stage-dot" aria-hidden="true" />}
    <span className="pt-kanban__stage-label">{stage.label}</span>
  </span>;
}

const boardFormatters = createFormatters();
function BoardCount({ count, noun, pinned = false, over = false }: { count: number; noun: Noun; pinned?: boolean; over?: boolean }) {
  return <span className="pt-kanban__count" data-pinned={pinned || undefined} data-over={over || undefined}
    >
    <span aria-hidden="true">{boardFormatters.number(count)}</span>
    <VisuallyHidden>{boardFormatters.number(count)} {count === 1 ? noun.one : noun.other}</VisuallyHidden>
  </span>;
}


function DroppableList({ id, label, ids, target, children }: { id: string; label: string; ids: string[]; target: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id, data: { type: "container" } });
  return (
    <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}>
      <div ref={setNodeRef} role="list" aria-label={label} className="pt-kanban__list" data-drop-target={target || undefined}>
        {children}
      </div>
    </SortableContext>
  );
}

function StaticList({ label, children }: { id: string; label: string; ids: string[]; target: boolean; children: ReactNode }) {
  return (
    <div role="list" aria-label={label} className="pt-kanban__list">
      {children}
    </div>
  );
}

/** Read-only slot: the card opens (click / Enter) but is not a drag activator and has no Move to targets. */
function StaticSlot({ id, columnId, label, selected, onOpen, children }: { id: string; columnId: string; label: string; selected: boolean; onOpen?: () => void; children: ReactNode }) {
  const context: KanbanItemContextValue = {
    id,
    columnId,
    label,
    overlay: false,
    selected,
    pending: false,
    dragging: false,
    readOnly: true,
    setActivatorRef: () => {},
    open: onOpen,
    moveTargets: [],
    moveTo: () => {},
  };
  return (
    <div role="listitem" className="pt-kanban__slot" data-kanban-id={id}>
      <KanbanItemContext.Provider value={context}>{children}</KanbanItemContext.Provider>
    </div>
  );
}

interface SortableSlotProps {
  id: string;
  sourceId: string;
  locked: boolean;
  motion: { duration: number; easing: string };
  dragGeometry?: KanbanCardDragGeometry;
  pinned: boolean;
  onTogglePin?: () => void;
  columnId: string;
  label: string;
  selected: boolean;
  pending: boolean;
  moveTargets: { value: string; label: string }[];
  onMoveTo: (to: string) => void;
  onOpen?: () => void;
  children: ReactNode;
}

function SortableSlot({ id, sourceId, locked, motion, dragGeometry, pinned, onTogglePin, columnId, label, selected, pending, moveTargets, onMoveTo, onOpen, children }: SortableSlotProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: locked, transition: motion, data: { type: "card", sourceId } });
  // Pointer/touch drag from anywhere on the slot; the keyboard activator is the card itself.
  const { onKeyDown, ...pointer } = (listeners ?? {}) as Record<string, (event: unknown) => void>;
  // dnd-kit moves the card with a transform — passed as custom properties, not inline visuals.
  const vars = {
    "--pt-kanban-drag-transform": CSS.Translate.toString(transform) ?? "none",
    "--pt-kanban-drag-transition": isDragging ? "none" : transition ?? "none",
    ...(isDragging && dragGeometry ? {
      "--pt-kanban-slot-width": `${dragGeometry.slotRect.width}px`,
      "--pt-kanban-slot-height": `${dragGeometry.slotRect.height}px`,
    } : {}),
  } as CSSProperties;
  const context: KanbanItemContextValue = {
    id,
    columnId,
    label,
    overlay: false,
    selected,
    pending,
    pinned,
    togglePin: onTogglePin,
    dragging: isDragging,
    dragGeometry: isDragging ? dragGeometry : undefined,
    setActivatorRef: setActivatorNodeRef,
    describedBy: attributes["aria-describedby"],
    onActivatorKeyDown: onKeyDown as ((event: KeyboardEvent<HTMLElement>) => void) | undefined,
    open: onOpen,
    moveTargets,
    moveTo: onMoveTo,
  };
  return (
    <div ref={setNodeRef} role="listitem" className="pt-kanban__slot" data-kanban-id={id} data-dragging={isDragging || undefined} style={vars} {...pointer}>
      <KanbanItemContext.Provider value={context}>{children}</KanbanItemContext.Provider>
    </div>
  );
}

interface CollapsedColumnProps {
  column: KanbanColumn;
  dragging: boolean;
  active: boolean;
  onExpand: () => void;
}

function CollapsedColumn(props: CollapsedColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: props.column.id, data: { type: "container" } });
  return <CollapsedColumnView {...props} dropRef={setNodeRef} isOver={isOver} />;
}

function CollapsedColumnView({
  column,
  dragging,
  active,
  onExpand,
  dropRef,
  isOver = false,
}: CollapsedColumnProps & { dropRef?: (element: HTMLElement | null) => void; isOver?: boolean }) {
  return (
    <section
      ref={dropRef}
      className="pt-kanban__column pt-kanban__column--collapsed"
      data-column={column.id}
      data-active={active || undefined}
      data-drop-target={(dragging && isOver) || undefined}
      aria-label={`${column.label}, empty`}
    >
      <Tooltip content={`Expand ${column.label}`} side="right">
        <button type="button" className="pt-kanban__expand" onClick={onExpand} aria-label={`Expand ${column.label} (empty)`}>
          <Icon name="chevrons-right" size="sm" />
          <span className="pt-kanban__vertical">
            <StageLabel stage={column} size="sm" />
          </span>
          <CountBadge count={0} />
        </button>
      </Tooltip>
      {dragging ? <span className="pt-kanban__drop-hint">Drop</span> : null}
    </section>
  );
}

interface DropZoneProps {
  zone: KanbanDropZone;
  count: number;
  total?: number;
  currency?: string;
  dragging: boolean;
  targeted: boolean;
  noun: Noun;
}

function DropZone({ zone, count, total, currency, dragging, targeted, noun }: DropZoneProps) {
  const { setNodeRef, isOver } = useDroppable({ id: zone.id, data: { type: "container" } });
  return (
    <div
      ref={setNodeRef}
      className="pt-kanban__zone"
      data-tone={zone.tone}
      data-dragging={dragging || undefined}
      data-drop-target={(dragging && (isOver || targeted)) || undefined}
      aria-label={`${zone.label}: ${count} ${count === 1 ? noun.one : noun.other}`}
      role="group"
    >
      <Icon name={zone.icon} size="md" />
      <span className="pt-kanban__zone-label">{dragging ? (zone.hint ?? "Drop here") : zone.label}</span>
      {!dragging ? (
        <>
          <CountBadge count={count} />
          {total != null ? <Money value={total} notation="compact" currency={currency} className="pt-kanban__zone-total" /> : null}
        </>
      ) : null}
    </div>
  );
}

function QuickAdd({ label, placeholder, onAdd, onClose }: { label: string; placeholder: string; onAdd: (title: string) => void; onClose: () => void }) {
  const [value, setValue] = useState("");
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const title = value.trim();
    if (!title) return;
    onAdd(title);
    setValue("");
  };
  return (
    <form className="pt-kanban__quick-add" onSubmit={submit} data-card-click-ignore>
      <label htmlFor={id} className="pt-visually-hidden">
        {label}
      </label>
      <input
        id={id}
        className="pt-kanban__quick-add-input"
        value={value}
        placeholder={placeholder}
        // The user asked for the field by pressing "+": move focus into it.
        autoFocus
        autoComplete="off"
        data-pt-owns-escape="true"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
        onBlur={(event) => {
          if (!value.trim() && !event.currentTarget.form?.contains(event.relatedTarget as Node | null)) onClose();
        }}
      />
      <IconButton icon="check" label="Add" size="xs" variant="ghost" type="submit" tooltip={false} />
    </form>
  );
}
