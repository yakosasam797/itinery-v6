import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon, SegmentedControl } from "@paryatech/ui";
import type { CustomerMove, CustomerStay, CustomerTierView } from "../v4b/contracts";
import { isPdfRender, isVariantD, isVariantE, isVariantF } from "../variant";
import { compareMode } from "./compare-mode";
import { copy, journeyCopy, optionCopy } from "./customer-copy";
import { publicMediaUrl } from "./customer-data";
import { money, type CustomerItinerary } from "./customer-itinerary";
import { Fact, Photo, Placeholder, stayDates } from "./stays-transport-c";
import "./stays-transport-c.css";
import "./compare-columns.css";
import { StayRoomsE } from "./stay-rooms-e";
import { uniqueStayNights } from "./stay-nights";

// V4 · D, exploration A (`?compare=a`, the default): "Where you'll stay" and "Getting around" line the options up.
// A stay or transfer that differs between options is one row with a column per option; the option chosen at the
// top is highlighted. One that is the same everywhere is a single full-width C card marked "Same in both options".
// Phone frames (itinerary container ≤ 767px) turn each row into a swipe pair with a per-section switch.
// Classes are .cx-d-col* (plus the C card classes for shared cards); only D with compare=a renders them.

/** True only on V4 · D with the side-by-side exploration, when the proposal has more than one option.
 *  The V4 · F PDF (pdfRender) always prints this exploration, even when the page URL says compare=b. */
export function isCompareColumns(trip: CustomerItinerary, params = new URLSearchParams(globalThis.location?.search)) {
  return isVariantD(params) && (isPdfRender(params) || compareMode(params) === "a") && trip.options.length > 1 && Boolean(trip.selection?.tier);
}

export const columnsCopy = {
  same: (count: number) => count > 2 ? "Same in every option" : "Same in both options",
  yourChoice: "Your choice",
  notIncluded: (name: string) => `Not included in ${name}`,
  differ: (count: number, total: number) => count === total ? "Each option books its own" : `${count} of ${total} differ by option`,
  switchLabel: (section: string) => `Show an option in ${section}`,
  scroller: (label: string) => `${label}, options side by side`,
};

const format = createFormatters();
type Kind = "stays" | "moves";
type Item = CustomerStay | CustomerMove;
type Row<T extends Item> = { key: string; lead: T; cells: (T | undefined)[]; same: boolean };

const isStay = (item: Item): item is CustomerStay => "startDay" in item;
const groupKey = (item: Item) => item.tierGroup ?? item.id;
const slotKey = (item: Item) => isStay(item) ? `stay-${item.startDay}` : `${item.type}-${item.day}`;
const signature = (item: Item) => isStay(item)
  ? [item.title, item.roomType, item.mealPlan, publicMediaUrl(item.photo) ?? ""].join("|")
  : [item.title, item.detail, item.vehicle?.type ?? "", publicMediaUrl(item.photo) ?? ""].join("|");

/** The same service or its fork (`tierGroup`) in another option, else whatever sits in the same slot. */
function counterpart<T extends Item>(item: T, list: T[], taken: Set<T>) {
  const free = list.filter((other) => !taken.has(other));
  return free.find((other) => groupKey(other) === groupKey(item)) ?? free.find((other) => slotKey(other) === slotKey(item));
}

/** Rows in the chosen option's order; items only another option has follow at their own place. */
function rowsOf<T extends Item>(tiers: CustomerTierView[], selected: CustomerTierView, list: (tier: CustomerTierView) => T[]): Row<T>[] {
  const order = [selected, ...tiers.filter(({ id }) => id !== selected.id)];
  const taken = tiers.map(() => new Set<T>());
  const rows: Row<T>[] = [];
  for (const source of order) for (const item of list(source)) {
    if (taken[tiers.indexOf(source)].has(item)) continue;
    const cells = tiers.map((tier, index) => tier.id === source.id ? item : counterpart(item, list(tier), taken[index]));
    cells.forEach((cell, index) => cell && taken[index].add(cell));
    const present = cells.filter((cell): cell is T => Boolean(cell));
    rows.push({ key: groupKey(item), lead: item, cells,
      same: present.length === tiers.length && present.every((cell) => signature(cell) === signature(item)) });
  }
  const at = (item: Item) => isStay(item) ? item.startDay : item.day;
  return rows.sort((a, b) => at(a.lead) - at(b.lead));
}

function stayWhen(stay: CustomerStay) {
  return [`Days ${stay.startDay}–${stay.endDay}`, stayDates(stay), journeyCopy.nights(stay.nights)].filter(Boolean).join(" · ");
}
const moveWhen = (move: CustomerMove) =>
  [copy.day(move.day), move.date && format.dayLabel(move.date).replace(",", ""), move.time].filter(Boolean).join(" · ");

function StayBody({ stay }: { stay: CustomerStay }) {
  return <>
    {(stay.roomType || stay.mealPlan) && <ul className="cx-c-chips" aria-label="Room and meals">
      {stay.roomType && <Fact icon="bed">{stay.roomType}</Fact>}
      {stay.mealPlan && <Fact icon="utensils">{stay.mealPlan}</Fact>}
    </ul>}
  </>;
}

function MoveFacts({ move, named = true }: { move: CustomerMove; named?: boolean }) {
  const vehicle = move.vehicle;
  const flight = move.type === "Flight";
  return vehicle ? <ul className="cx-c-facts" aria-label="Vehicle">
    {named && <Fact icon={vehicle.seats > 6 ? "van" : "car"}>{vehicle.type}</Fact>}
    {vehicle.seats > 0 && <Fact icon="users">{`${vehicle.seats} seats`}</Fact>}
    {vehicle.bags > 0 && <Fact icon="luggage">{`${vehicle.bags} ${vehicle.bags === 1 ? "bag" : "bags"}`}</Fact>}
    {vehicle.ac && <Fact icon="snowflake">AC</Fact>}
  </ul> : move.detail ? <ul className="cx-c-facts"><Fact icon={flight ? "plane" : "car"}>{move.detail}</Fact></ul> : null;
}

function Media({ item, label }: { item: Item; label: string }) {
  const stay = isStay(item);
  const photo = stay ? publicMediaUrl(item.photo) ?? publicMediaUrl(item.image) : publicMediaUrl(item.photo);
  const icon = stay ? "hotel" : item.type === "Flight" ? "plane" : "car";
  return <div className="cx-c-media">
    <Placeholder icon={icon} label={label} />
    {photo && <Photo src={photo} />}
  </div>;
}

/** A single C card for an item every option shares, labelled so the customer knows it doesn't change. */
function SameCard({ item, index, familyCount, tierCount, filtered, stays = [] }: {
  item: Item; index: number; familyCount: number; tierCount: number; filtered: boolean; stays?: readonly CustomerStay[];
}) {
  const tag = <p className="cx-d-col-same"><Icon name="check" size="sm" />{columnsCopy.same(tierCount)}</p>;
  if (isStay(item)) {
    const rooms = item.familyRooms.filter((family) => family.rooms > 0);
    return <article id={item.anchor} tabIndex={-1} className="cx-c-stay cx-d-col-shared" aria-labelledby={item.anchor + "-title"}
      data-filtered={filtered || undefined} aria-hidden={filtered || undefined}>
      <Media item={item} label={item.location || item.title} />
      <div className="cx-c-body">
        <span className="cx-c-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        {tag}
        {item.location && <p className="cx-c-place"><Icon name="map-pin" size="sm" />{item.location}</p>}
        {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
        <h3 id={item.anchor + "-title"}>{item.title}</h3>
        <p className="cx-c-when">{stayWhen(item)}</p>
        <StayBody stay={item} />
        {isVariantE() && item.roomsByFamily?.length ? <StayRoomsE stay={item} stays={stays} />
        : familyCount > 1 && rooms.length > 0 && <ul className="cx-c-rooms" aria-label="Rooms">
          {rooms.map(({ familyId, name, rooms }) => <li key={familyId}><Icon name="users" size="sm" />
            <span><strong>{name}</strong>{` · ${journeyCopy.rooms(rooms)}`}</span></li>)}
        </ul>}
      </div>
    </article>;
  }
  const note = item.description || (item.type === "Flight" && !item.time ? journeyCopy.flightTimes : "");
  return <li className="cx-c-move cx-d-col-shared" data-flight={item.type === "Flight" || undefined}
    data-filtered={filtered || undefined} aria-hidden={filtered || undefined}>
    <Media item={item} label={item.vehicle?.type || item.detail || "Private car"} />
    <div className="cx-c-body">
      <p className="cx-c-when">{moveWhen(item)}</p>
      {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
      <h3>{item.title}</h3>
      <MoveFacts move={item} />
      <div className="cx-c-note">{tag}{note && <p>{note}</p>}{item.participants && <p>{item.participants}</p>}</div>
    </div>
  </li>;
}

function Column({ tier, item, chosen, kind }: { tier: CustomerTierView; item?: Item; chosen: boolean; kind: Kind }) {
  // V4 · F paper: each option's trip price next to its name, as the cover's option picker shows it on screen.
  const price = isVariantF() && <span className="cx-d-col-price cx-paper">
    {tier.priceBreakdown.status === "ready" ? money(tier.quote.total) : optionCopy.pending}</span>;
  const head = <header className="cx-d-col-head">
    <span className="cx-d-col-option">{tier.name}{price}</span>
    {chosen && <span className="cx-d-col-choice"><Icon name="check" size="sm" />{columnsCopy.yourChoice}</span>}
  </header>;
  if (!item) return <article className="cx-d-col" data-chosen={chosen || undefined} data-empty aria-label={columnsCopy.notIncluded(tier.name)}>
    {head}<p className="cx-d-col-none">{columnsCopy.notIncluded(tier.name)}</p>
  </article>;
  const stay = isStay(item);
  const name = stay ? item.title : item.vehicle?.type || item.detail || item.title;
  return <article className="cx-d-col" data-chosen={chosen || undefined} data-kind={kind}
    aria-label={`${tier.name}${chosen ? `, ${columnsCopy.yourChoice.toLowerCase()}` : ""}: ${name}`}>
    {head}
    <Media item={item} label={stay ? item.location || item.title : name} />
    <div className="cx-d-col-body">
      {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
      <h4>{name}</h4>
      {stay ? <><StayBody stay={item} />{isVariantE() && <StayRoomsE stay={item} stays={tier.stays} compact />}</> : <>
        <MoveFacts move={item} named={!item.vehicle} />
        {item.detail && item.vehicle && <p className="cx-d-col-detail">{item.detail}</p>}
      </>}
    </div>
  </article>;
}

function RowHead({ item, index, familyCount }: { item: Item; index: number; familyCount: number }) {
  const number = <span className="cx-c-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>;
  if (isStay(item)) return <div className="cx-d-col-row-head">
    {number}
    {item.location && <p className="cx-c-place"><Icon name="map-pin" size="sm" />{item.location}</p>}
    <p className="cx-c-when">{stayWhen(item)}</p>
    {!isVariantE() && familyCount > 1 && item.familyRooms.some(({ rooms }) => rooms > 0) && <ul className="cx-c-rooms" aria-label="Rooms">
      {item.familyRooms.filter(({ rooms }) => rooms > 0).map(({ familyId, name, rooms }) => <li key={familyId}>
        <Icon name="users" size="sm" /><span><strong>{name}</strong>{` · ${journeyCopy.rooms(rooms)}`}</span></li>)}
    </ul>}
  </div>;
  return <div className="cx-d-col-row-head">
    <p className="cx-c-when">{moveWhen(item)}</p>
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h3>{item.title}</h3>
    {item.description && <p className="cx-d-col-note">{item.description}</p>}
  </div>;
}

/** Phone: every pair in the section scrolls together, driven by the switch or by a swipe on any row. */
function usePairScroll(selectedIndex: number) {
  const section = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(selectedIndex);
  const settling = useRef(0);
  const scrollers = () => [...(section.current?.querySelectorAll<HTMLElement>(".cx-d-col-scroll") ?? [])];
  const scrollTo = (index: number, behavior: ScrollBehavior) => {
    setShown(index);
    settling.current = performance.now();
    for (const scroller of scrollers()) {
      const column = scroller.children[index] as HTMLElement | undefined;
      if (column && scroller.scrollWidth > scroller.clientWidth)
        scroller.scrollTo({ left: column.offsetLeft - (scroller.children[0] as HTMLElement).offsetLeft, behavior });
    }
  };
  useLayoutEffect(() => { scrollTo(selectedIndex, "instant"); }, []);
  useEffect(() => { scrollTo(selectedIndex, "smooth"); }, [selectedIndex]);
  const onScroll = (scroller: HTMLElement) => {
    if (performance.now() - settling.current < 600) return;
    const columns = [...scroller.children] as HTMLElement[];
    const left = scroller.scrollLeft;
    const index = columns.reduce((best, column, at) =>
      Math.abs(column.offsetLeft - columns[0].offsetLeft - left) < Math.abs(columns[best].offsetLeft - columns[0].offsetLeft - left) ? at : best, 0);
    if (index === shown) return;
    setShown(index);
    for (const other of scrollers()) if (other !== scroller) {
      const column = other.children[index] as HTMLElement | undefined;
      if (column) other.scrollTo({ left: column.offsetLeft - (other.children[0] as HTMLElement).offsetLeft, behavior: "smooth" });
    }
  };
  return { section, shown, scrollTo, onScroll };
}

function CompareSection<T extends Item>({ kind, trip, selectedDay }: { kind: Kind; trip: CustomerItinerary; selectedDay?: number }) {
  const tiers = trip.options;
  const selected = trip.selection!.tier!;
  const list = (tier: CustomerTierView) => (kind === "stays" ? tier.stays : tier.transport) as T[];
  const rows = rowsOf(tiers, selected, list);
  const selectedIndex = Math.max(0, tiers.findIndex(({ id }) => id === selected.id));
  const { section, shown, scrollTo, onScroll } = usePairScroll(selectedIndex);
  if (!rows.length) return null;
  const mine = list(selected);
  const differ = rows.filter(({ same }) => !same).length;
  const headingId = kind === "stays" ? "cx-stays-heading" : "cx-transport-heading";
  const title = kind === "stays" ? journeyCopy.stays : journeyCopy.moves;
  const summary = kind === "stays"
    ? [`${mine.length} ${mine.length === 1 ? "stay" : "stays"}`, journeyCopy.nights(uniqueStayNights(mine as CustomerStay[]))]
    : (() => {
      const transfers = mine.filter((move) => !isStay(move) && move.type === "Transfer").length;
      const flights = mine.length - transfers;
      return [transfers ? `${transfers} private ${transfers === 1 ? "transfer" : "transfers"}` : "",
        flights ? `${flights} ${flights === 1 ? "flight" : "flights"}` : ""];
    })();
  const filteredRow = (item: Item) => Boolean(selectedDay && (isStay(item)
    ? selectedDay < item.startDay || selectedDay >= item.endDay : item.day !== selectedDay));
  let stayIndex = -1;
  const body = rows.map(({ key, lead, cells, same }) => {
    stayIndex += 1;
    const chosen = cells[selectedIndex] ?? lead;
    const filtered = filteredRow(chosen);
    if (same) return <SameCard key={key} item={chosen} index={stayIndex} familyCount={trip.families.length} tierCount={tiers.length} filtered={filtered}
      stays={selected.stays} />;
    const anchor = isStay(chosen) ? chosen.anchor : undefined;
    const Wrapper = kind === "stays" ? "article" : "li";
    const label = isStay(chosen) ? [chosen.location, stayWhen(chosen)].filter(Boolean).join(", ") : `${moveWhen(chosen)}, ${chosen.title}`;
    return <Wrapper key={key} id={anchor} tabIndex={anchor ? -1 : undefined} className="cx-d-col-row" data-kind={kind}
      data-count={tiers.length} aria-label={label} data-filtered={filtered || undefined} aria-hidden={filtered || undefined}>
      <RowHead item={chosen} index={stayIndex} familyCount={trip.families.length} />
      <div className="cx-d-col-scroll" role="group" aria-label={columnsCopy.scroller(label)}
        onScroll={({ currentTarget }) => onScroll(currentTarget)}>
        {tiers.map((tier, index) => <Column key={tier.id} tier={tier} item={cells[index]} chosen={tier.id === selected.id} kind={kind} />)}
      </div>
    </Wrapper>;
  });
  return <section ref={section} id={kind === "stays" ? "stays" : "transport"}
    className={`${kind === "stays" ? "cx-b-stays cx-c-stays" : "cx-b-transport cx-c-transport"} cx-d-cols cx-section cx-bound`}
    data-options={tiers.length}
    aria-labelledby={headingId}>
    <header className="cx-c-heading">
      {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
      <h2 id={headingId}>{title}</h2>
      <p>{[...summary, differ ? columnsCopy.differ(differ, rows.length) : columnsCopy.same(tiers.length)].filter(Boolean).join(" · ")}</p>
    </header>
    {differ > 0 && <div className="cx-d-col-switch cx-screen">
      <SegmentedControl size="sm" aria-label={columnsCopy.switchLabel(title)} value={tiers[shown]?.id ?? selected.id}
        options={tiers.map(({ id, name }) => ({ value: id, label: name }))}
        onValueChange={(id) => scrollTo(Math.max(0, tiers.findIndex((tier) => tier.id === id)), "smooth")} />
    </div>}
    {kind === "stays" ? <div className="cx-c-stay-list cx-d-col-list">{body}</div> : <ol className="cx-c-moves cx-d-col-list">{body}</ol>}
  </section>;
}

/** Exploration A: both logistics sections with the options side by side. */
export function CompareColumns({ trip, selectedDay }: { trip: CustomerItinerary; selectedDay?: number }) {
  return <>
    <CompareSection kind="stays" trip={trip} selectedDay={selectedDay} />
    <CompareSection kind="moves" trip={trip} selectedDay={selectedDay} />
  </>;
}
