import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Button, Icon, Sheet, type SheetProps } from "@paryatech/ui";
import type { CustomerMove, CustomerStay, CustomerTierView } from "../v4b/contracts";
import { isPdfRender, isVariantD } from "../variant";
import { compareMode } from "./compare-mode";
import { copy, journeyCopy } from "./customer-copy";
import type { CustomerItinerary } from "./customer-itinerary";
import { money } from "./customer-itinerary";
import { publicMediaUrl } from "./customer-data";
import "./compare-inline.css";

// V4 · D, exploration B (`?compare=b`): the stays and transfer cards follow the selected option, as on C.
// A card that differs in another option gets a small "In Premium: …" line; the line and a "Compare options"
// button in each section header open a full-height Sheet with the options side by side. Everything here is
// .cx-d-* and only renders on D with compare=b, so A, B, C and D's exploration A never see it.

/** True only on V4 · D with the inline-difference exploration selected. */
export function isCompareInline(params = new URLSearchParams(globalThis.location?.search)) {
  return isVariantD(params) && !isPdfRender(params) && compareMode(params) === "b";
}

export const compareCopy = {
  compare: "Compare options",
  inOption: (name: string) => `In ${name}:`,
  others: (count: number) => `${count} other options`,
  same: "Same in every option",
  sameShort: "Same",
  notIncluded: "Not included",
  onlyIn: (name: string) => `Only in ${name}`,
  yourChoice: "Your choice",
  ourPick: "Our pick",
  choose: (name: string) => `Choose ${name}`,
  keep: (name: string) => `Keep ${name}`,
  staysTitle: "Compare where you'll stay",
  movesTitle: "Compare getting around",
  stayTitle: (place: string) => place ? `Your stay in ${place}` : "Your stay",
  sideBySide: (names: string[]) => `${new Intl.ListFormat("en-IN").format(names)}, side by side.`,
  trip: "Trip price",
  pending: "Price coming soon",
};

type Kind = "stays" | "moves";
type Item = CustomerStay | CustomerMove;
type Cell = { tier: CustomerTierView; item?: Item };
type Row = { key: string; label: string; cells: Cell[]; same: boolean };

const isStay = (item: Item): item is CustomerStay => "startDay" in item;
const groupKey = (item: Item) => item.tierGroup ?? item.id;
const slotKey = (item: Item) => isStay(item) ? `stay-${item.startDay}` : `${item.type}-${item.day}`;
const signature = (item: Item) => isStay(item)
  ? [item.title, item.roomType, item.mealPlan, publicMediaUrl(item.photo) ?? ""].join("|")
  : [item.title, item.detail, item.vehicle?.type ?? "", publicMediaUrl(item.photo) ?? ""].join("|");
const itemsOf = (tier: CustomerTierView, kind: Kind): Item[] => kind === "stays" ? tier.stays : tier.transport;

/** The counterpart of an item in another option: the same service or its fork (`tierGroup`), else the same slot. */
function counterpart(item: Item, list: Item[]) {
  return list.find((other) => groupKey(other) === groupKey(item))
    ?? list.find((other) => other.id === item.id)
    ?? list.find((other) => slotKey(other) === slotKey(item));
}

function label(item: Item) {
  if (isStay(item)) return [item.location, `Days ${item.startDay}–${item.endDay}`].filter(Boolean).join(" · ");
  return [copy.day(item.day), item.time, item.title].filter(Boolean).join(" · ");
}

/** Rows follow the selected option's order; anything only another option has is added after, by day. */
function rowsFor(tiers: CustomerTierView[], selected: CustomerTierView, kind: Kind): Row[] {
  const others = tiers.filter(({ id }) => id !== selected.id);
  const claimed = new Map(tiers.map(({ id }) => [id, new Set<string>()]));
  const row = (item: Item, owner: CustomerTierView): Row => {
    const cells = tiers.map((tier) => {
      const match = tier.id === owner.id ? item : counterpart(item, itemsOf(tier, kind).filter(({ id }) => !claimed.get(tier.id)!.has(id)));
      if (match) claimed.get(tier.id)!.add(match.id);
      return { tier, item: match };
    });
    const same = cells.every(({ item: other }) => other && signature(other) === signature(item));
    return { key: `${owner.id}-${item.id}`, label: label(item), cells, same };
  };
  const rows = itemsOf(selected, kind).map((item) => row(item, selected));
  for (const tier of others) for (const item of itemsOf(tier, kind)) {
    if (!claimed.get(tier.id)!.has(item.id)) rows.push(row(item, tier));
  }
  const day = (row: Row) => {
    const item = row.cells.find((cell) => cell.item)?.item;
    return item ? isStay(item) ? item.startDay : item.day : 0;
  };
  return rows.sort((a, b) => day(a) - day(b));
}

type View = { kind: Kind; key?: string };
type Context = {
  tiers: CustomerTierView[];
  selected: CustomerTierView;
  locked: boolean;
  rows: Record<Kind, Row[]>;
  open: (view: View, opener: HTMLElement) => void;
};

const CompareContext = createContext<Context | null>(null);

function Thumb({ item, kind }: { item?: Item; kind: Kind }) {
  const photo = item && (publicMediaUrl(item.photo) ?? (isStay(item) ? publicMediaUrl(item.image) : undefined));
  return <span className="cx-d-thumb" aria-hidden="true">
    <Icon name={kind === "stays" ? "hotel" : item && !isStay(item) && item.type === "Flight" ? "plane" : "car"} size="sm" />
    {photo && <img src={photo} alt="" loading="lazy" onError={({ currentTarget }) => { currentTarget.hidden = true; }} />}
  </span>;
}

const summary = (item: Item) => isStay(item)
  ? [item.title, item.roomType].filter(Boolean).join(" · ")
  : [item.vehicle?.type || item.detail, item.vehicle?.seats ? `${item.vehicle.seats} seats` : ""].filter(Boolean).join(" · ") || item.title;

/** The line at the foot of a stay or transfer card. Renders nothing outside exploration B or with one option. */
export function CompareLine({ id, kind }: { id: string; kind: Kind }) {
  const context = useContext(CompareContext);
  if (!context) return null;
  const row = context.rows[kind].find(({ cells }) => cells.some(({ tier, item }) => tier.id === context.selected.id && item?.id === id));
  if (!row) return null;
  if (row.same) return <p className="cx-d-same"><Icon name="check" size="sm" />{compareCopy.same}</p>;
  const different = row.cells.filter(({ tier, item }) => tier.id !== context.selected.id
    && (!item || signature(item) !== signature(row.cells.find(({ tier }) => tier.id === context.selected.id)!.item!)));
  const open = (event: { currentTarget: HTMLElement }) => context.open({ kind, key: row.key }, event.currentTarget);
  if (different.length > 2) return <div className="cx-d-alts">
    {/* paryatech-ignore-next-line no-native-control -- A compact agency-branded row inside the customer card opens the comparison. */}
    <button type="button" className="cx-d-alt" onClick={open} aria-haspopup="dialog">
      <span className="cx-d-thumbs">{different.slice(0, 3).map(({ tier, item }) => <Thumb key={tier.id} item={item} kind={kind} />)}</span>
      <span className="cx-d-alt-text"><strong>{compareCopy.others(different.length)}</strong></span>
      <Icon name="chevron-right" size="sm" />
    </button>
  </div>;
  return <div className="cx-d-alts">{different.map(({ tier, item }) =>
    // paryatech-ignore-next-line no-native-control -- A compact agency-branded row inside the customer card opens the comparison.
    <button key={tier.id} type="button" className="cx-d-alt" onClick={open} aria-haspopup="dialog">
      <Thumb item={item} kind={kind} />
      <span className="cx-d-alt-text"><span className="cx-d-alt-tier">{compareCopy.inOption(tier.name)}</span>{" "}
        <strong>{item ? summary(item) : compareCopy.notIncluded}</strong></span>
      <Icon name="chevron-right" size="sm" />
    </button>)}
  </div>;
}

/** "Compare options" in the section header; shown only when something in the section differs. */
export function CompareSectionButton({ kind }: { kind: Kind }) {
  const context = useContext(CompareContext);
  if (!context || context.rows[kind].every(({ same }) => same)) return null;
  return <Button className="cx-control cx-d-compare-button" variant="secondary" size="sm" leadingIcon="columns" aria-haspopup="dialog"
    onClick={(event) => context.open({ kind }, event.currentTarget)}>{compareCopy.compare}</Button>;
}

/** CSS variables the portaled Sheet needs to look like the template it opened from. */
const themeVariables = ["--cx-page", "--cx-surface", "--cx-surface-tint", "--cx-surface-warm", "--cx-ink", "--cx-muted", "--cx-rule",
  "--cx-rule-strong", "--cx-action", "--cx-on-action", "--cx-action-hover", "--cx-link", "--cx-accent", "--cx-accent-text",
  "--cx-secondary", "--cx-secondary-text", "--cx-focus", "--cx-font-display", "--cx-font-body", "--cx-display-weight",
  "--cx-templated-weight", "--cx-display-word-spacing", "--cx-day-marker", "--cx-arch", "--cx-target"];

function themeOf(opener: HTMLElement) {
  const root = opener.closest<HTMLElement>(".cx-itinerary");
  const computed = getComputedStyle(opener.closest(".cx-section") ?? root ?? opener);
  const style = Object.fromEntries(themeVariables.flatMap((name) => {
    const value = computed.getPropertyValue(name).trim();
    return value ? [[name, value]] : [];
  })) as SheetProps["style"];
  // The builder's Mobile frame is narrow inside a wide window, so the itinerary width decides full screen, not the viewport.
  // Phone-width: the Sheet covers the itinerary's own column (the whole screen on a phone, the frame in the builder).
  const frame = root?.getBoundingClientRect();
  const narrow = (frame?.width ?? innerWidth) < 600;
  if (narrow && frame) Object.assign(style!, { "--cx-d-frame-start": `${Math.max(0, frame.left)}px`, "--cx-d-frame-width": `${Math.min(frame.width, innerWidth)}px` });
  return { style, template: root?.dataset.customerTemplate, narrow };
}

export function CompareInline({ trip, children }: { trip: CustomerItinerary; children: ReactNode }) {
  const [view, setView] = useState<View & ReturnType<typeof themeOf>>();
  const opener = useRef<HTMLElement | null>(null);
  const selected = trip.selection?.tier;
  const tiers = trip.options;
  if (!selected || !trip.selection || tiers.length < 2) return <>{children}</>;
  const { onTierSelect, locked } = trip.selection;
  const rows = { stays: rowsFor(tiers, selected, "stays"), moves: rowsFor(tiers, selected, "moves") };
  const context: Context = { tiers, selected, locked, rows,
    open: (next, element) => { opener.current = element; setView({ ...next, ...themeOf(element) }); } };
  const shown = view && (view.key ? rows[view.kind].filter(({ key }) => key === view.key) : rows[view.kind]);
  const focusRow = shown?.length === 1 ? shown[0] : undefined;
  const focusItem = focusRow?.cells.find(({ item }) => item)?.item;
  const title = !view ? "" : focusItem
    ? isStay(focusItem) ? compareCopy.stayTitle(focusItem.location) : focusItem.title
    : view.kind === "stays" ? compareCopy.staysTitle : compareCopy.movesTitle;
  const ready = (tier: CustomerTierView) => tier.priceBreakdown.status !== "pending";
  const others = tiers.filter(({ id }) => id !== selected.id);
  const choose = (tier: CustomerTierView) => {
    onTierSelect(tier.id);
    setView(undefined);
  };
  const two = tiers.length === 2;
  const footer = !locked && two && ready(others[0]) ? <>
    <Button onClick={() => setView(undefined)}>{compareCopy.keep(selected.name)}</Button>
    <Button variant="primary" onClick={() => choose(others[0])}>{compareCopy.choose(others[0].name)}</Button>
  </> : undefined;
  return <CompareContext.Provider value={context}>
    {children}
    {view && shown && <Sheet open size="md" title={title} data-theme="light" data-customer-template={view.template}
      className="cx-d-sheet" data-narrow={view.narrow || undefined} data-count={tiers.length} style={view.style}
      description={[focusItem && !isStay(focusItem) ? [copy.day(focusItem.day), focusItem.time].filter(Boolean).join(" · ") : focusRow?.label,
        compareCopy.sideBySide(tiers.map(({ name }) => name))].filter(Boolean).join(" · ")}
      onOpenChange={(open) => { if (!open) setView(undefined); }} footer={footer}>
      <div className="cx-d-compare" data-kind={view.kind}>
        <div className="cx-d-head">{tiers.map((tier) => <div key={tier.id} className="cx-d-col-head"
          data-selected={tier.id === selected.id || undefined}>
          <span className="cx-d-tags">
            {tier.id === selected.id && <span className="cx-d-tag" data-tone="choice"><Icon name="check" size="sm" />{compareCopy.yourChoice}</span>}
            {tier.recommended && <span className="cx-d-tag">{compareCopy.ourPick}</span>}
          </span>
          <strong className="cx-d-col-name">{tier.name}</strong>
          <span className="cx-d-col-price">{ready(tier) ? <data value={tier.quote.total}>{money(tier.quote.total)}</data> : compareCopy.pending}</span>
          {!locked && !two && tier.id !== selected.id && ready(tier) &&
            <Button size="sm" className="cx-control" onClick={() => choose(tier)}>{compareCopy.choose(tier.name)}</Button>}
        </div>)}</div>
        {shown.map((row) => <section key={row.key} className="cx-d-row" aria-label={row.label} data-same={row.same || undefined}>
          {!focusRow && <p className="cx-d-row-label"><span>{row.label}</span>
            {row.same && <span className="cx-d-same-chip"><Icon name="check" size="sm" />{compareCopy.sameShort}</span>}</p>}
          <div className="cx-d-cells">{row.cells.map(({ tier, item }) =>
            <div key={tier.id} className="cx-d-cell" data-selected={tier.id === selected.id || undefined} data-empty={!item || undefined}>
              <span className="cx-visually-hidden">{tier.id === selected.id ? `${tier.name}, ${compareCopy.yourChoice}: ` : `${tier.name}: `}</span>
              {item ? <CompareCard item={item} kind={view.kind} /> : <p className="cx-d-none">{compareCopy.notIncluded}</p>}
            </div>)}</div>
        </section>)}
      </div>
    </Sheet>}
  </CompareContext.Provider>;
}

function CompareCard({ item, kind }: { item: Item; kind: Kind }) {
  const photo = publicMediaUrl(item.photo) ?? (isStay(item) ? publicMediaUrl(item.image) : undefined);
  const facts = isStay(item)
    ? [item.roomType, item.mealPlan, journeyCopy.nights(item.nights)]
    : item.vehicle ? [item.vehicle.seats ? `${item.vehicle.seats} seats` : "", item.vehicle.bags ? `${item.vehicle.bags} bags` : "", item.vehicle.ac ? "AC" : "", item.detail]
      : [];
  return <div className="cx-d-card">
    <span className="cx-d-card-media" aria-hidden="true">
      <span className="cx-d-card-mark"><Icon name={kind === "stays" ? "hotel" : "car"} /></span>
      {photo && <img src={photo} alt="" loading="lazy" onError={({ currentTarget }) => { currentTarget.hidden = true; }} />}
    </span>
    {/* A transfer is compared by its car; the transfer itself is named in the row label or the Sheet title. */}
    <strong className="cx-d-card-title">{isStay(item) ? item.title : item.vehicle?.type || item.detail || item.title}</strong>
    <ul className="cx-d-card-facts">{facts.filter(Boolean).map((fact) => <li key={fact}>{fact}</li>)}</ul>
  </div>;
}
