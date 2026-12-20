/**
 * V4 · M "Add a place to stay": L's panel (`v4l/l-stay-panel.tsx`, unchanged for L) with the designer's 2026-11-28
 * changes. The stay step leads with the picked hotel big (photo across the panel, area, name, rating, class, city),
 * Contact hotel, and the proposal's Requirement — what staff read while on the phone with the hotel — then check-in,
 * nights, Booked? and Additional details as before. Q puts booking controls with the hotel and shows its saved cost.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, ChoiceChips, DateField, EmptyState, FormGrid, Icon, IconButton, Modal, Pagination,
  Popover, QuantityField, SearchField, SegmentedControl, SelectField,
  Money, MoneyField, Tag, TextArea, TextField, TextLink,
} from "@paryatech/ui";
import { dateAt } from "../direction-model";
import { usePhoneViewport } from "../../brand/brand-switch";
import type { SupplyData } from "../../supply";
import { addDays, daysBetween } from "../../supply/dates";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { MediaInventory } from "../media-inventory";
import type { MealPlanCode } from "../v4g";
import { dayDateLabel } from "../v4-itinerary";
import type { LBooking } from "../v4l/l-proposal";
import { ResultSkeleton } from "../v4l/l-add-panel";
import { SidePanel } from "../v4l/l-side-panel.gap";
import { useDemoSearch } from "../v4l/l-search-source";
import { defaultStayFilter, lStays, regionOf, searchStays, staysElsewhere, type LStay, type StayFilter, type StayWhere } from "../v4l/stays";
import type { StayChoice as BaseStayChoice, StayEdit } from "../v4l/l-stay-panel";
import { RequirementList, StayContact, StayHero } from "./m-stay-facts";
import { describeStayMealPlan, type CommercialManualQuote, type CommercialRateCandidate } from "../v4o/commercial";
import { availableRooms, otherStayAssignments, roomSetupIssue, stayInquiryRooms } from "../v4p/stay-rooms";
import { StayRoomFields } from "../v4p/stay-room-fields";
import { applyLParty, lPartyFromProposal, planRooms } from "../v4l/l-travellers-model";
import { isRouteFirst, isVariantAL, isVariantQ, isVariantR } from "../variant";
import { SupplierAmountField } from "../v4r/supplier-amount";
import { stayRoomLabels } from "../v4r/rooming";
import { qRajasthanHotels, qRajasthanHotelRoomTypes } from "../v4q/hotels";
import { hotelRoomTypes } from "../v4q/catalogue";
import { QStayRoomFields } from "../v4q/stay-room-fields";
import { StayQuoteFields, stayChargeDraftsFromRooming, stayQuoteDrafts } from "../v4q/stay-quote-fields";
import { buildStayCharges, stayChargesTotal, type StayChargeDraft } from "../v4q/supplier-stay-charges";
import type { JHotel } from "../v4j/hotel-directory";
import type { stayWindow } from "../route-first/model";
import { StaffQuoteFields, staffQuoteDraft, staffQuoteIssue, staffQuoteValue } from "../route-first/staff-quote";

type RouteStay = NonNullable<ReturnType<typeof stayWindow>>;
type StayDates = Pick<RouteStay, "checkIn" | "checkOut">;

function datesInWindow(dates: StayDates, window: RouteStay) {
  return dates.checkIn >= window.checkIn && dates.checkOut <= window.checkOut && dates.checkIn < dates.checkOut;
}

export type { StayEdit };
export type StayChoice = BaseStayChoice & { roomPlan?: StayRoomChoice[] };
type RoomSetup = { tierId: string; serviceId?: string; plan?: StayRoomChoice[]; supply?: SupplyData };
export interface StayPricingChoice { rateCard?: boolean; manual?: CommercialManualQuote; clearManual?: boolean }
export type StaySaveIntent = { openCosting?: boolean; quoteInputsUnchanged?: boolean };
type StayRateCandidate = (choice: StayChoice) => CommercialRateCandidate;
type QuoteService = (choice: StayChoice) => { proposal: OperationalProposal; service: Service };
type SaveStay = (choice: StayChoice, pricing?: StayPricingChoice, intent?: StaySaveIntent) => void;
type StayPriceSummary = { amount: number; example: boolean };
type StayPanelMode = "panel" | "inline" | "modal";

// The builder restores focus after closing the workflow. Intermediate steps keep focus in the next dialog.
const keepWorkflowFocus = (event: Event) => event.preventDefault();

const mealPlans: { value: MealPlanCode; label: string }[] = [
  { value: "EPAI", label: "Room only" }, { value: "CPAI", label: "Breakfast" }, { value: "MAPAI", label: "Half board" }, { value: "APAI", label: "All meals" },
];
const format = createFormatters();
const count = { format: (n: number) => format.number(n) };

/** Nights in this place from the day: the days after it with the same place, at least one, never past the last day. */
function nightsHere(p: OperationalProposal, dayId: string) {
  const index = p.days.findIndex(({ id }) => id === dayId);
  const place = p.days[index]?.location.trim().toLowerCase();
  let nights = 1;
  while (index + nights < p.days.length - 1 && p.days[index + nights].location.trim().toLowerCase() === place) nights++;
  return nights;
}

function directoryStay(hotel: JHotel, known?: LStay, near = ""): LStay {
  const star = Number(hotel.category.match(/^[345]/)?.[0]);
  const city = /^(Alappuzha|Alleppey)$/i.test(hotel.city) && /^(Alappuzha|Alleppey)$/i.test(near) ? near : hotel.city;
  return {
    key: hotel.key, name: hotel.name, area: known?.area ?? "", city, region: hotel.region,
    stars: known?.stars ?? (star === 3 || star === 4 || star === 5 ? star : 0),
    rating: known?.rating ?? 0, reviews: known?.reviews ?? 0, image: known?.image,
    kind: known?.custom ? hotel.category : known?.kind ?? hotel.category, directoryHotel: hotel,
  };
}

function hotelListKey(stay: { name: string; city: string; custom?: boolean; key: string }, practical: boolean) {
  const name = stay.name.trim().toLowerCase();
  if (!practical) return name;
  if (stay.custom) return stay.key;
  return `${name}:${stay.city.trim().toLowerCase().replace(/^alleppey$/, "alappuzha")}`;
}

/** Guest rating as five dots, filled to the rating (half dots for .3–.7). */
function RatingDots({ rating, reviews }: { rating: number; reviews: number }) {
  return <span className="ls-rating" aria-label={`Rated ${rating} out of 5 from ${count.format(reviews)} reviews`}>
    <span className="ls-rating-value" aria-hidden="true">{rating.toFixed(1)}</span>
    <span className="ls-dots" aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => {
      const fill = rating - n >= 0.75 ? "full" : rating - n >= 0.25 ? "half" : "empty";
      return <span key={n} className="ls-dot" data-fill={fill} />;
    })}</span>
    <span className="ls-reviews" aria-hidden="true">({count.format(reviews)})</span>
  </span>;
}

function StayCard({ stay, selected, onSelect, compact = false }: { stay: LStay; selected?: boolean; onSelect?: () => void; compact?: boolean }) {
  const body = <>
    <span className="ls-photo">{stay.image ? <img src={stay.image} alt="" loading="lazy" /> : <Icon name="bed" size="lg" />}</span>
    <span className="ls-text">
      {stay.area && <span className="ls-area">{stay.area}</span>}
      <strong className="ls-name">{stay.name}</strong>
      {stay.custom && <span className="ls-new">Added by you</span>}
      {!stay.custom && stay.rating > 0 && <RatingDots rating={stay.rating} reviews={stay.reviews} />}
      <span className="ls-facts">
        <span><Icon name="bed" size="xs" />{stay.stars ? `${stay.stars}-star ${stay.kind.toLowerCase()}` : stay.kind}</span>
        <span><Icon name="map-pin" size="xs" />{stay.city}</span>
      </span>
    </span>
    {onSelect && <span className="ls-check" aria-hidden="true">{selected && <Icon name="check" size="sm" />}</span>}
  </>;
  return onSelect
    ? <button type="button" className="ls-card" aria-pressed={selected} onClick={onSelect} data-compact={compact || undefined}>{body}</button>
    : <div className="ls-card" data-compact={compact || undefined}>{body}</div>;
}

export function MStayPanel({ proposal: p, dayId, near, mode, onAdd, onClose, edit, pricingCandidate, roomSetup, canOpenCosting, onEditExisting, savedPrice, savedQuote, routeStay, directory, quoteService, showCost = true, compactWorksheet }: {
  proposal: OperationalProposal;
  dayId: string;
  near: string;
  mode: StayPanelMode;
  onAdd: SaveStay;
  onClose: () => void;
  edit?: StayEdit;
  pricingCandidate?: StayRateCandidate;
  roomSetup?: RoomSetup;
  canOpenCosting?: boolean;
  onEditExisting?: (serviceId: string) => void;
  savedPrice?: StayPriceSummary;
  savedQuote?: CommercialManualQuote;
  routeStay?: RouteStay;
  quoteService?: QuoteService;
  directory?: readonly JHotel[];
  showCost?: boolean;
  compactWorksheet?: boolean;
}) {
  const practical = isVariantAL() && Boolean(routeStay);
  const directChange = compactWorksheet && !practical && edit;
  const modal = mode === "modal";
  const compactResults = directChange || modal;
  const phone = usePhoneViewport();
  const [step, setStep] = useState<"search" | "own" | "details">(edit && (!compactWorksheet || practical) ? "details" : "search");
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [resultPage, setResultPage] = useState(1);
  const [swapError, setSwapError] = useState("");
  const scopeCity = routeStay?.city ?? near;
  const defaultFilter = practical && scopeCity ? { ...defaultStayFilter, where: "city" as const } : defaultStayFilter;
  const [filter, setFilter] = useState<StayFilter>(defaultFilter);
  const [own, setOwn] = useState<LStay[]>(() => edit?.stay.custom ? [edit.stay] : []);
  const initialStay = (() => {
    if (!practical || !edit) return edit?.stay;
    const hotelKey = roomSetup?.serviceId ? p.jHotels?.[roomSetup.serviceId]?.hotelKey : undefined;
    if (hotelKey?.startsWith("ls:own:")) return { ...edit.stay, key: hotelKey, custom: true };
    const hotel = directory?.find(({ key }) => key === hotelKey) ?? directory?.find(({ name, city }) =>
      name.trim().toLowerCase() === edit.stay.name.trim().toLowerCase()
      && city.trim().toLowerCase() === edit.stay.city.trim().toLowerCase());
    return hotel ? directoryStay(hotel, edit.stay, scopeCity) : edit.stay;
  })();
  const [picked, setPicked] = useState<LStay | null>(directChange ? null : initialStay ?? null);
  const [openedStay, setOpenedStay] = useState<LStay | null>(practical ? initialStay ?? null : null);
  const [restorePickerFocus, setRestorePickerFocus] = useState(false);
  const q = isVariantQ();
  const all = useMemo(() => {
    if (!q) return [...own, ...lStays];
    const byName = new Map([...lStays, ...qRajasthanHotels, ...own].map((stay) => [hotelListKey(stay, practical), stay]));
    for (const hotel of directory ?? []) {
      if (hotel.name.includes("·")) continue;
      const key = hotelListKey(hotel, practical);
      const known = byName.get(key);
      byName.set(key, directoryStay(hotel, known, scopeCity));
    }
    return [...byName.values()];
  }, [own, q, directory, scopeCity, practical]);
  const search = useDemoSearch("hotels", JSON.stringify([query, scopeCity, filter, all.length, own.length]), () => searchStays(all, query, scopeCity, filter));
  const results = search.state.results ?? [];
  const pageSize = practical && !phone ? 4 : 2;
  const pageCount = Math.ceil(results.length / pageSize);
  const page = Math.min(resultPage, Math.max(1, pageCount));
  const shownResults = compactResults ? results.slice((page - 1) * pageSize, page * pageSize) : results;
  const changeSearch = (nextQuery: string, nextFilter: StayFilter) => {
    setQuery(nextQuery);
    setFilter(nextFilter);
    setResultPage(1);
    if (directChange || (modal && picked && !searchStays([picked], nextQuery, scopeCity, nextFilter).length)) setPicked(null);
  };
  const changeQuery = (value: string) => changeSearch(value, filter);
  const changeFilter = (value: StayFilter) => changeSearch(query, value);
  const pending = search.state.status === "loading";
  const canAdvance = Boolean(picked && (!modal || (!pending && shownResults.some(({ key }) => key === picked.key))));
  const filters = filter.stars.length + Number(filter.where !== defaultFilter.where);
  const region = regionOf(scopeCity);
  const elsewhere = search.state.status === "ready" ? staysElsewhere(all, query, scopeCity, filter) : 0;
  const whereOptions: { value: StayWhere; label: string }[] = [
    ...(scopeCity ? [{ value: "city" as const, label: scopeCity }] : []),
    ...(region ? [{ value: "region" as const, label: region }] : []),
    { value: "all", label: "Everywhere" },
  ];
  const scopeName = filter.where === "city" ? scopeCity : filter.where === "region" ? region ?? "" : "";
  useEffect(() => {
    if (!modal || step !== "search") return;
    const focusSearch = () => {
      const input = searchInput.current;
      const dialog = input?.closest('[role="dialog"]');
      if (input && dialog && (!dialog.contains(document.activeElement) || document.activeElement === dialog)) {
        input.focus({ preventScroll: true });
      }
    };
    let frame = requestAnimationFrame(focusSearch);
    // The destination menu can return focus to the worksheet after the chooser has mounted.
    const restoreAfterMenu = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest(".journey-worksheet")) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(focusSearch);
    };
    document.addEventListener("focusin", restoreAfterMenu);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", restoreAfterMenu);
    };
  }, [modal, step]);

  const changeHotel = (stay: LStay) => {
    if (!directChange) return;
    if (stay.key === directChange.stay.key || stay.name === directChange.stay.name) { onClose(); return; }
    try {
      onAdd({ ...directChange.form, stay, booking: { booked: false }, note: "", roomPlan: roomSetup?.plan });
    } catch (cause) {
      setSwapError(cause instanceof Error ? cause.message : "This hotel could not be changed.");
      setStep("search");
    }
  };
  const openDetails = (stay: LStay) => {
    if (practical) setOpenedStay(stay);
    setRestorePickerFocus(false);
    setStep("details");
  };
  const closePicker = () => {
    if (practical && openedStay) {
      setPicked(openedStay);
      setRestorePickerFocus(true);
      setStep("details");
    } else onClose();
  };
  const detailsHotel = practical ? openedStay : picked;
  const replacing = edit && initialStay?.key !== detailsHotel?.key;
  const detailsPanel = detailsHotel && (step === "details" || practical) && <StayDetails key={detailsHotel.key}
    p={p} dayId={dayId} stay={detailsHotel} mode={mode} visible={step === "details"} restorePickerFocus={restorePickerFocus}
    onBack={() => { setPicked(detailsHotel); setStep("search"); }} onClose={onClose} onAdd={onAdd}
    canOpenCosting={canOpenCosting} onEditExisting={onEditExisting} replacing={replacing} savedPrice={savedPrice} routeStay={routeStay}
    savedQuote={savedQuote} quoteService={quoteService} showCost={showCost} compactWorksheet={compactWorksheet}
    practical={practical} directory={directory}
    initial={(pricingCandidate || q) && edit && replacing
      ? { ...edit.form, booking: { booked: false }, note: "", ...(q && { roomTypeName: "" }) } : edit?.form}
    pricingCandidate={pricingCandidate}
    roomSetup={roomSetup && replacing ? {
      ...roomSetup, plan: roomSetup.plan?.map((room) => ({ ...room, roomTypeName: "", roomTypeId: undefined })),
    } : roomSetup} />;
  const workflow = (panel: ReactNode) => <>{detailsPanel}{panel}</>;
  if (step === "own") return workflow(<OwnStay near={scopeCity} mode={mode} initialName={query} compactWorksheet={compactWorksheet} inModal={Boolean(directChange || modal)}
    nextLabel={directChange ? "Change hotel" : undefined} onClose={closePicker} onBack={() => setStep("search")}
    onNext={(stay) => {
      setOwn((list) => [stay, ...list]);
      setPicked(stay);
      if (directChange) changeHotel(stay);
      else openDetails(stay);
    }} />);
  if (step === "details" && detailsHotel) return workflow(null);

  const footer = <div className={modal ? "lb-panel-actions ls-foot ms-stay-modal-footer" : "lb-panel-actions ls-foot"}>
    <div className="ms-stay-picker-actions">
      {practical && openedStay && <Button variant="secondary" onClick={closePicker}>Back to hotel details</Button>}
      <Button variant="ghost" leadingIcon="pencil" onClick={() => setStep("own")}>Add manually</Button>
    </div>
      <Button variant="primary" disabled={!canAdvance} onClick={() => {
        if (!picked) return;
        if (directChange) changeHotel(picked);
        else openDetails(picked);
      }}>{directChange ? "Change hotel" : "Next"}</Button>
    </div>;
  const picker = <>
    <div className="lb-search ls-search">
      <SearchField ref={searchInput} value={query} onValueChange={changeQuery} placeholder="Search hotels by name or area" shortcut="" autoFocus
        clearLabel={compactWorksheet ? "Clear hotel search" : undefined}
        onKeyDown={compactWorksheet && !directChange && !modal ? (event) => {
          if (event.key !== "Escape" || query) return;
          event.preventDefault();
          onClose();
        } : undefined} />
      <Popover title="Filter hotels" width="sm" align="end"
        trigger={<IconButton icon="filter" variant={filters ? "primary" : "outline"} label={filters ? `Filters, ${filters} on` : "Filters"} />}
        footer={<Button size="sm" variant="ghost" disabled={!filters} onClick={() => changeFilter(defaultFilter)}>Clear filters</Button>}>
        <div className="ls-filter">
          <span className="lb-label" id="ls-stars">Star class</span>
          <ChoiceChips aria-labelledby="ls-stars" value={filter.stars.map(String)}
            options={[{ value: "3", label: "3 star" }, { value: "4", label: "4 star" }, { value: "5", label: "5 star" }]}
            onValueChange={(value) => changeFilter({ ...filter, stars: value.map(Number) as StayFilter["stars"] })} />
          {whereOptions.length > 1 && <>
            <span className="lb-label" id="ls-where">Where</span>
            <SegmentedControl aria-labelledby="ls-where" size="sm" value={whereOptions.some(({ value }) => value === filter.where) ? filter.where : "all"}
              options={whereOptions} onValueChange={(value) => changeFilter({ ...filter, where: value as StayWhere })} />
          </>}
        </div>
      </Popover>
    </div>
    {swapError && <p className="lb-error" role="alert">{swapError}</p>}
    {search.state.status === "error"
      ? <EmptyState variant="error" size="sm" title="Hotels didn’t load"
        description="Check your connection and try again."
        action={<Button variant="secondary" leadingIcon="rotate-ccw" onClick={search.retry}>Try again</Button>} />
      : pending && !search.state.results ? <ResultSkeleton label="Searching hotels" rows={3} shape={compactWorksheet ? "row" : "card"} />
      : results.length === 0
      ? <EmptyState variant="no-results" size="sm" title={query ? `No hotel called “${query}”${scopeName ? ` in ${scopeName}` : ""}` : "No hotel matches these filters"}
        description={compactWorksheet ? undefined : elsewhere ? `${elsewhere} ${elsewhere === 1 ? "hotel matches" : "hotels match"} in other places.` : "Change the search or the filters, or add the hotel yourself."}
        action={elsewhere ? <Button variant="secondary" leadingIcon="globe" onClick={() => changeFilter({ ...filter, where: "all" })}>Search everywhere</Button>
          : compactWorksheet ? (query || filters) && <Button variant="secondary" onClick={() => changeSearch("", defaultFilter)}>
            {filters ? "Clear search and filters" : "Clear search"}
          </Button>
          : <Button variant="secondary" leadingIcon="pencil" onClick={() => setStep("own")}>Add manually</Button>} />
      : <ul className="ls-list" aria-label="Hotels" aria-busy={pending || undefined} data-pending={pending || undefined}>
        {shownResults.map((stay) => <li key={stay.key}>
          <StayCard stay={stay} compact={Boolean(compactResults)} selected={picked?.key === stay.key} onSelect={() => setPicked(picked?.key === stay.key ? null : stay)} />
        </li>)}
      </ul>}
    {compactResults && pageCount > 1 && <Pagination page={page} pageCount={pageCount} onPageChange={setResultPage} aria-label="Hotel results pages" />}
    {results.length > 0 && elsewhere > 0 && <p className="ls-elsewhere">
      {!compactWorksheet && <span>{elsewhere} more {elsewhere === 1 ? "hotel" : "hotels"} outside {scopeName}.</span>}
      <TextLink onClick={() => changeFilter({ ...filter, where: "all" })}>Show everywhere</TextLink>
    </p>}
  </>;
  if (directChange) return <Modal open title="Choose another hotel" size="md" description={`Replace ${directChange.stay.name} in ${scopeCity}.`}
    onOpenChange={(open) => { if (!open) onClose(); }} footer={footer}><div className="worksheet-hotel-picker">{picker}</div></Modal>;
  if (modal) return workflow(<Modal open title={practical && edit ? "Choose another hotel" : "Add hotel"} size={practical ? "lg" : "md"}
    description={scopeCity ? practical ? scopeCity : `Choose a hotel for ${scopeCity}.` : undefined}
    onOpenChange={(open) => { if (!open) closePicker(); }} onCloseAutoFocus={keepWorkflowFocus}
    footer={footer}><div className="worksheet-hotel-picker ms-stay-modal-picker" data-practical-stay={practical || undefined}>{picker}</div></Modal>);
  return <SidePanel mode={mode} title={edit ? "Choose another hotel" : routeStay ? "Add hotel" : "Add a place to stay"} onClose={onClose} onBack={edit && !compactWorksheet ? () => {
    if (q) setPicked(edit.stay);
    setStep("details");
  } : undefined} footer={footer}>{picker}</SidePanel>;
}

function StayDetails({ p, dayId, stay, mode, visible, restorePickerFocus, onBack, onClose, onAdd, initial, pricingCandidate, roomSetup, canOpenCosting, onEditExisting, replacing, savedPrice, savedQuote, routeStay, quoteService: quoteForStay, showCost, compactWorksheet, practical, directory }: {
  p: OperationalProposal; dayId: string; stay: LStay; mode: StayPanelMode;
  onBack: () => void; onClose: () => void; onAdd: SaveStay;
  visible: boolean;
  restorePickerFocus: boolean;
  initial?: Omit<StayChoice, "stay">;
  pricingCandidate?: StayRateCandidate;
  roomSetup?: RoomSetup;
  canOpenCosting?: boolean;
  onEditExisting?: (serviceId: string) => void;
  replacing?: boolean;
  savedPrice?: StayPriceSummary;
  savedQuote?: CommercialManualQuote;
  routeStay?: RouteStay;
  quoteService?: QuoteService;
  showCost: boolean;
  compactWorksheet?: boolean;
  practical?: boolean;
  directory?: readonly JHotel[];
}) {
  const quoteService = !practical || showCost ? quoteForStay : undefined;
  const fallbackCost = practical && showCost && !replacing && !savedQuote && savedPrice && !savedPrice.example ? savedPrice.amount : undefined;
  const fresh = () => ({ dayId: routeStay?.dayId ?? dayId, nights: routeStay?.nights ?? nightsHere(p, dayId), booking: { booked: false } as LBooking, roomTypeName: "", mealPlan: "CPAI" as MealPlanCode, note: "" });
  const [form, setForm] = useState(() => initial ? { ...initial } : fresh());
  const startDates = () => {
    const priorIndex = initial ? p.days.findIndex(({ id }) => id === initial.dayId) : -1;
    if (routeStay && initial && priorIndex >= 0) {
      const previous = { checkIn: dateAt(p.start, priorIndex), checkOut: dateAt(p.start, priorIndex + initial.nights) };
      if (datesInWindow(previous, routeStay)) return previous;
    }
    const requestedIndex = routeStay ? p.days.findIndex(({ id }) => id === dayId) : -1;
    const requestedDates = { checkIn: requestedIndex < 0 ? "" : dateAt(p.start, requestedIndex), checkOut: routeStay?.checkOut ?? "" };
    return routeStay && datesInWindow(requestedDates, routeStay)
      ? requestedDates
      : { checkIn: routeStay?.checkIn ?? "", checkOut: routeStay?.checkOut ?? "" };
  };
  const [dates, setDates] = useState(startDates);
  const quotedDates = useRef(dates);
  const [more, setMore] = useState(!isVariantQ() && !!initial && Boolean(initial.roomTypeName || initial.note));
  const [pricing, setPricing] = useState<StayPricingChoice>({});
  const [pricingError, setPricingError] = useState("");
  const [manual, setManual] = useState(() => {
    const draft = staffQuoteDraft(replacing || (practical && !showCost) ? undefined : savedQuote, stay.name);
    if (fallbackCost !== undefined) draft.amount = fallbackCost;
    return draft;
  });
  const [storedCharges, setStoredCharges] = useState(replacing || (practical && !showCost) ? undefined : savedQuote?.stayCharges);
  const [itemized, setItemized] = useState(Boolean(storedCharges?.length));
  const [charges, setCharges] = useState<StayChargeDraft[]>();
  const [quoteChanged, setQuoteChanged] = useState(false);
  const enteredTotal = useRef(false);
  const [rateFields, setRateFields] = useState(false);
  const [roomRateDraft, setRoomRateDraft] = useState<StayChargeDraft[]>();
  const [triedQuote, setTriedQuote] = useState(false);
  const [roomPlan, setRoomPlan] = useState(roomSetup?.plan);
  const [roomFields, setRoomFields] = useState(false);
  const roomAssignmentsId = useId();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const scheduleButton = useRef<HTMLButtonElement>(null);
  const scheduleStep = useRef<HTMLDivElement>(null);
  const rateStep = useRef<HTMLDivElement>(null);
  const rateButton = useRef<HTMLButtonElement>(null);
  const roomStep = useRef<HTMLDivElement>(null);
  const roomButton = useRef<HTMLButtonElement>(null);
  const returningFromRooms = useRef(false);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const modal = mode === "modal";
  const inlineRoomAssignments = practical && modal;
  useEffect(() => {
    if (!visible || !restorePickerFocus) return;
    const frame = requestAnimationFrame(() => pickerButton.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [restorePickerFocus, visible]);
  useEffect(() => {
    if (!modal || inlineRoomAssignments || (!roomFields && !returningFromRooms.current)) return;
    const frame = requestAnimationFrame(() => {
      if (roomFields) roomStep.current?.focus();
      else {
        roomButton.current?.focus();
        returningFromRooms.current = false;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [modal, inlineRoomAssignments, roomFields]);
  if (!visible) return null;
  const q = isVariantQ();
  const r = isVariantR();
  const inRange = routeStay && datesInWindow(dates, routeStay);
  const pickedDay = inRange ? p.days.find((_, dayIndex) => dateAt(p.start, dayIndex) === dates.checkIn) : undefined;
  const dateError = routeStay && !pickedDay ? "Choose check-in and check-out dates within this stop." : undefined;
  const selectedDayId = pickedDay?.id ?? form.dayId;
  const index = p.days.findIndex(({ id }) => id === selectedDayId);
  const maxNights = Math.max(1, p.days.length - 1 - Math.max(0, index));
  const nights = pickedDay ? daysBetween(dates.checkIn, dates.checkOut) : Math.min(form.nights, maxNights);
  const checkOut = dateAt(p.start, index + nights);
  const overlapping = roomSetup
    ? otherStayAssignments(p, roomSetup.tierId, roomSetup.serviceId, dateAt(p.start, index), checkOut) : [];
  const unavailable = new Set(overlapping.flatMap(({ travellerIds }) => travellerIds));
  const party = lPartyFromProposal(p);
  const roomSource = roomSetup && !party.roomsPlanned ? applyLParty(p, planRooms(party)) : p;
  const travellers = roomSource.l?.travellers ?? [];
  const allGuestsAssigned = q && travellers.length > 0 && travellers.every(({ id }) => unavailable.has(id));
  const suggestedPlan = roomSetup && roomSource.l?.travellers.length
    ? availableRooms(roomSource, unavailable).map((room) => ({ ...room, roomTypeName: form.roomTypeName }))
    : undefined;
  const usablePlan = roomPlan ?? (q || unavailable.size > 0 ? suggestedPlan : undefined);
  const shownPlan = usablePlan ?? suggestedPlan;
  const roomCount = shownPlan?.length ?? roomSource.l?.rooms.length ?? roomSource.rooms;
  const roomTypes = practical
    ? stay.custom ? [] : hotelRoomTypes({ name: stay.name, city: stay.city, hotelKey: stay.key }, roomSetup?.supply, directory)
    : q ? [
      ...qRajasthanHotelRoomTypes(stay.name),
      ...(roomSetup?.supply?.suppliers.flatMap((supplier) => supplier.kind === "stay"
        && supplier.name.trim().toLowerCase() === stay.name.trim().toLowerCase() ? supplier.roomTypes.map(({ name }) => name) : []) ?? []),
    ] : [];
  const resetQuoteRates = () => {
    setCharges(undefined);
    setStoredCharges(undefined);
    setItemized(false);
    if (!practical || itemized || !enteredTotal.current)
      setManual((previous) => ({ ...previous, amount: null, amountInINR: null }));
    if (practical) setQuoteChanged(true);
  };
  const changeDate = (field: keyof typeof dates, value: string) => {
    if (dates[field] === value) return;
    const next = { ...dates, [field]: value };
    setDates(next);
    if (quoteService && routeStay && datesInWindow(next, routeStay)
      && (next.checkIn !== quotedDates.current.checkIn || next.checkOut !== quotedDates.current.checkOut)) {
      resetQuoteRates();
      quotedDates.current = next;
    }
    setPricingError("");
  };
  const patch = (value: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...value }));
    if ("dayId" in value || "nights" in value || "roomTypeName" in value || "mealPlan" in value) {
      setPricing({});
      if (quoteService) resetQuoteRates();
    }
    if (q) setPricingError("");
  };
  const ask = { dayId: selectedDayId, nights, city: stay.city, roomTypeName: form.roomTypeName,
    mealPlan: form.mealPlan, rooms: shownPlan && stayInquiryRooms(p, shownPlan),
    roomLabels: r && roomSetup ? stayRoomLabels(p, shownPlan ?? []) : undefined,
    stayOnly: Boolean(roomSetup), compactRooms: q };
  const choice: StayChoice = { stay, ...form, dayId: selectedDayId, nights: ask.nights, roomPlan: usablePlan };
  const roomError = usablePlan && roomSetupIssue(p, usablePlan, unavailable, r && (!practical || stay.custom || roomTypes.length > 0));
  const quoteInputsUnchanged = q && Boolean(initial && !replacing
    && initial.dayId === choice.dayId && initial.nights === choice.nights
    && initial.roomTypeName === choice.roomTypeName && initial.mealPlan === choice.mealPlan
    && JSON.stringify(roomPlan) === JSON.stringify(roomSetup?.plan));
  const quoteContext = quoteService && (itemized || rateFields) && (!practical || rateFields || quoteChanged)
    && index >= 0 && !dateError && !roomError && !allGuestsAssigned ? quoteService(choice) : undefined;
  const quoteRows = charges ?? (quoteContext ? storedCharges
    ? stayQuoteDrafts(quoteContext.proposal, quoteContext.service, storedCharges)
    : stayChargeDraftsFromRooming(quoteContext.proposal, quoteContext.service) : []);
  const save = (openCosting = false) => {
    if (allGuestsAssigned) return;
    if (roomError) { setPricingError(roomError); setRoomFields(true); return; }
    if (dateError) { setPricingError(dateError); return; }
    let nextPricing = pricingCandidate && !q ? pricing : undefined;
    if (quoteService && (!practical || quoteChanged)
      && (fallbackCost === undefined || enteredTotal.current || itemized || manual.amount === null)) {
      setTriedQuote(true);
      const lines = itemized ? buildStayCharges(quoteRows) : null;
      const amount = itemized ? lines && stayChargesTotal(lines, nights) : manual.amount;
      const error = itemized && amount === null ? "Complete the room and charge rates, or switch to a quoted total." : staffQuoteIssue(manual, amount);
      if (error) { setPricingError(error); return; }
      const quote = staffQuoteValue(manual, amount);
      nextPricing = quote ? { manual: { ...quote, ...(lines && { stayCharges: lines }) } }
        : savedQuote || (practical && savedPrice && !savedPrice.example) ? { clearManual: true } : undefined;
    }
    try { onAdd(choice, nextPricing, { openCosting, quoteInputsUnchanged }); }
    catch (error) { setPricingError(error instanceof Error ? error.message : q ? "Could not save the stay." : "Could not save the stay price."); }
  };
  const changeRoomPlan = (rooms: StayRoomChoice[]) => {
    setRoomPlan(rooms);
    setPricing({});
    setPricingError("");
    if (quoteService) resetQuoteRates();
  };
  const quickTypes = routeStay ? [...new Set(roomTypes)] : [];
  const sharedType = shownPlan?.[0]?.roomTypeName ?? (practical ? form.roomTypeName : "");
  const applyRoomType = (name: string) => {
    if (!shownPlan) {
      if (practical) patch({ roomTypeName: name });
      return;
    }
    if (practical) setForm((current) => ({ ...current, roomTypeName: name }));
    changeRoomPlan(shownPlan.map((room) => ({ ...room, roomTypeName: name, roomTypeId: undefined })));
  };
  const roomEditor = q ? <QStayRoomFields p={p} rooms={usablePlan ?? []} unavailable={unavailable}
    roomTypes={roomTypes} catalogueOnly={practical && !stay.custom} onChange={changeRoomPlan} showBeddingOnDemand={modal}
    inlineFields={inlineRoomAssignments} initialRoomId={inlineRoomAssignments ? usablePlan?.[0]?.id : undefined} />
    : <StayRoomFields p={p} rooms={usablePlan ?? []} unavailable={unavailable} onChange={changeRoomPlan} />;
  const toggleRoomFields = () => {
    if (!roomFields && !usablePlan) setRoomPlan(suggestedPlan ?? []);
    setRoomFields(!roomFields);
  };
  const roomsPanel = roomSetup && (allGuestsAssigned ? <EmptyState size="sm" variant="no-results" icon="bed"
    title={travellers.length === 1 ? "This traveller is already assigned for these dates." : `All ${travellers.length} travellers are already assigned for these dates.`}
    description={routeStay ? "Open an existing stay to change the hotel or room assignments." : "Change the check-in or nights, or open an existing stay to choose a different hotel."}
    action={<div className="q-stay-conflict-actions">
      {overlapping.map(({ service }) => onEditExisting
        ? <Button key={service.id} size="sm" variant="secondary" onClick={() => onEditExisting(service.id)}>Edit {service.title}</Button>
        : <span key={service.id}>{service.title}</span>)}
    </div>} /> : <>
    <button ref={roomButton} type="button" className="ls-more" aria-expanded={!modal || inlineRoomAssignments ? roomFields : undefined}
      aria-controls={inlineRoomAssignments && roomFields ? roomAssignmentsId : undefined} onClick={toggleRoomFields}>
      {routeStay ? "Edit room assignments" : "Rooms at this hotel"} <Icon name={modal && !inlineRoomAssignments ? "chevron-right" : roomFields ? "chevron-up" : "chevron-down"} size="sm" />
    </button>
    {!modal && roomFields && roomEditor}
    {inlineRoomAssignments && roomFields && <section id={roomAssignmentsId} className="ms-practical-room-assignments" aria-label="Room assignments">
      {roomEditor}
    </section>}
    {q && roomError && <p className="q-stay-room-help" role="status">{roomError}</p>}
  </>);
  const invalid = allGuestsAssigned || Boolean(dateError) || (q && Boolean(roomError));
  const clear = () => {
    quotedDates.current = startDates();
    setForm(fresh()); setDates(quotedDates.current); setMore(false); setPricing({}); setPricingError(""); setRoomPlan(undefined); setRoomFields(false);
    enteredTotal.current = false;
    resetQuoteRates();
  };
  const saveLabel = initial ? "Save changes" : routeStay ? "Add hotel" : "Add to itinerary";
  const openCostingLabel = initial ? "Save and open Costing" : "Add and open Costing";
  const bookingChoice = <ChoiceChips {...(q ? { "aria-label": "Booking status (staff only)" } : { "aria-labelledby": "ls-booked" })}
    multiple={false} value={[form.booking.booked ? "yes" : "no"]}
    options={[{ value: "yes", label: q ? "Booked" : "Yes" }, { value: "no", label: q ? "Not booked" : "No" }]}
    onValueChange={(value) => { if (value[0]) patch({ booking: { ...form.booking, booked: value[0] === "yes" } }); }} />;
  const confirmation = form.booking.booked && <TextField label="Confirmation number" optional value={form.booking.confirmation ?? ""} maxLength={40}
    placeholder="e.g. RJ-48213" onValueChange={(confirmation) => patch({ booking: { ...form.booking, confirmation } })} />;
  const price = showCost && !quoteService && quoteInputsUnchanged ? savedPrice : undefined;
  const showBooking = !compactWorksheet && (isRouteFirst() || !r);
  const pricePending = showCost && !quoteService && ((showBooking && form.booking.booked) || (!replacing && Boolean(savedPrice)));
  const bookingControls = q && (showBooking || price || pricePending) && <div className="q-stay-booking">
    {showBooking && bookingChoice}
    {(price || pricePending) && <p className="q-stay-price" aria-live="polite">
      {price ? <><span>{price.example ? "Example cost" : "Supplier cost"}</span><Money value={price.amount} /></>
        : "Price pending"}
    </p>}
  </div>;
  const mealField = <div className="ls-field">
    <span className="lb-label" id="ls-meals">Meal plan</span>
    {q ? <ChoiceChips aria-labelledby="ls-meals" multiple={false} value={[form.mealPlan]} options={mealPlans}
      onValueChange={([value]) => { if (value) patch({ mealPlan: value as MealPlanCode }); }} />
      : <SegmentedControl aria-labelledby="ls-meals" size="sm" value={form.mealPlan} options={mealPlans}
        onValueChange={(value) => patch({ mealPlan: value as MealPlanCode })} />}
  </div>;
  const routeDates = routeStay && <section className="ls-route-dates" aria-label="Stay dates">
    <div className="ls-row">
      <DateField label="Check-in" autoFocus={modal && !practical && !returningFromRooms.current} required value={dates.checkIn}
        min={routeStay.checkIn} max={addDays(routeStay.checkOut, -1)} onValueChange={(value) => changeDate("checkIn", value)} />
      <DateField label="Check-out" required value={dates.checkOut} min={addDays(routeStay.checkIn, 1)} max={routeStay.checkOut}
        onValueChange={(value) => changeDate("checkOut", value)} />
    </div>
    {dateError ? <p className="lb-error" role="alert">{dateError}</p> : !compactWorksheet && <p>{routeStay.city} · {nights} {nights === 1 ? "night" : "nights"}</p>}
  </section>;
  const footer = q && canOpenCosting && !quoteService ? <div className="lb-panel-actions ls-foot q-stay-footer">
    <Button size="sm" variant="ghost" onClick={initial ? onClose : clear}>{initial ? "Cancel" : "Clear"}</Button>
    <div className="q-stay-footer-actions">
      <Button size="sm" variant="secondary" disabled={invalid} onClick={() => save(true)}>{openCostingLabel}</Button>
      <Button size="sm" variant="primary" disabled={invalid} onClick={() => save()}>{saveLabel}</Button>
    </div>
  </div> : <div className="lb-panel-actions ls-foot">
    <Button variant={initial ? undefined : "ghost"} onClick={initial ? onClose : clear}>{initial ? "Cancel" : "Clear"}</Button>
    <Button variant="primary" leadingIcon={initial ? "check" : undefined} disabled={invalid} onClick={() => save()}>{saveLabel}</Button>
  </div>;
  const meal = describeStayMealPlan(form.mealPlan);
  const updateQuote = (next: typeof manual) => {
    setManual(next);
    setPricingError("");
    if (practical) setQuoteChanged(true);
  };
  const rateRows = roomRateDraft ?? quoteRows;
  const finishRoomRates = () => {
    const lines = buildStayCharges(rateRows);
    const total = lines && stayChargesTotal(lines, nights);
    if (total === null) {
      setTriedQuote(true);
      setPricingError("Complete the room and charge rates.");
      return;
    }
    setCharges(rateRows);
    setItemized(true);
    updateQuote({ ...manual, amount: total, amountInINR: null });
    setRateFields(false);
    requestAnimationFrame(() => rateButton.current?.focus());
  };
  const savedRoomTotal = itemized ? manual.amount : null;
  const quoteCurrency = /^[A-Z]{3}$/.test(manual.currency) ? manual.currency : "INR";
  const selectedRoomType = !shownPlan || shownPlan.every(({ roomTypeName }) => roomTypeName === sharedType) ? sharedType : "";
  const mixedRoomTypes = new Set(shownPlan?.map(({ roomTypeName }) => roomTypeName).filter(Boolean)).size > 1;
  const practicalRoomType = stay.custom
    ? <TextField label="Room type" placeholder="Enter the hotel's room type" value={selectedRoomType} onValueChange={applyRoomType} />
    : <SelectField label="Room type" value={selectedRoomType} disabled={!quickTypes.length}
      placeholder={mixedRoomTypes ? "Mixed room types" : quickTypes.length ? "Select a room type" : "No room types listed"}
      options={[...quickTypes.map((value) => ({ value, label: value })),
        ...(selectedRoomType && !quickTypes.includes(selectedRoomType) ? [{ value: selectedRoomType, label: selectedRoomType, disabled: true }] : [])]}
      onValueChange={applyRoomType} />;
  const title = routeStay ? (initial ? "Edit hotel" : "Add hotel") : (initial ? "Edit stay" : "Add a place to stay");
  const details = (
    <div className={q ? "ls-details ms-details q-stay-details" : "ls-details ms-details"} data-route-stay={routeStay ? "" : undefined}
      data-practical-stay={practical || undefined}>
      <StayHero stay={stay} controls={bookingControls}>
        {q && showBooking && confirmation}
        <div className="ms-hero-actions">
          <StayContact p={p} stay={stay} ask={ask} />
          {initial && (!q || practical) && <Button ref={pickerButton} size="sm" variant="ghost" leadingIcon="search" onClick={onBack}>Choose another hotel</Button>}
        </div>
      </StayHero>
      {practical && modal ? <>
        <div className="ms-practical-stay-schedule">{routeDates}{mealField}</div>
        <div className="ms-practical-stay-schedule-collapsed">
          <span>{dateError ? "Review stay dates" : format.dateRange(dates.checkIn, dates.checkOut)} · {mealPlans.find(({ value }) => value === form.mealPlan)?.label}</span>
          <Button ref={scheduleButton} type="button" size="sm" variant="tertiary" leadingIcon="pencil" onClick={() => {
            setScheduleOpen(true);
            requestAnimationFrame(() => scheduleStep.current?.querySelector("input")?.focus());
          }}>Edit dates and meals</Button>
        </div>
      </> : routeStay ? routeDates : <>
        <RequirementList p={p} ask={ask} />
        <hr className="ms-rule" />
        <div className="ls-row">
        <SelectField label="Check-in" value={form.dayId} onValueChange={(value) => patch({ dayId: value, nights: Math.min(form.nights, Math.max(1, p.days.length - 1 - p.days.findIndex(({ id }) => id === value))) })}
          options={p.days.slice(0, Math.max(1, p.days.length - 1)).map((d, n) => ({ value: d.id, label: `Day ${n + 1} · ${dayDateLabel(dateAt(p.start, n) ?? "", " ")}${d.location ? ` · ${d.location}` : ""}` }))} />
        <QuantityField label="Nights" value={Math.min(form.nights, maxNights)} min={1} max={maxNights} unit={{ one: "night", other: "nights" }}
          hint={checkOut ? `Check-out ${dayDateLabel(checkOut, " ")}` : undefined} onValueChange={(nights) => patch({ nights })} />
        </div>
      </>}
      {q && (!practical || !modal) && mealField}
      {practical && !allGuestsAssigned ? <div className="ms-practical-stay-fields">
        <div className="ms-practical-stay-room">{practicalRoomType}{q && !inlineRoomAssignments && roomsPanel}</div>
        {quoteService && <div className="ms-practical-stay-quote">
          {itemized && savedRoomTotal !== null
            ? <div className="ms-practical-stay-total"><span>Total supplier cost for this stay</span><Money currency={quoteCurrency} value={savedRoomTotal} /></div>
            : <SupplierAmountField label="Total supplier cost for this stay" value={manual.amount} currency={quoteCurrency}
              placeholder="Price pending" hint={`${roomCount} ${roomCount === 1 ? "room" : "rooms"} · ${nights} ${nights === 1 ? "night" : "nights"}`}
              onValueChange={(amount) => {
                enteredTotal.current = true;
                updateQuote({ ...manual, amount, amountInINR: null });
              }} />}
          <div className="ms-practical-stay-rates">
            {modal && <Button ref={rateButton} variant="tertiary" size="sm" disabled={invalid} onClick={() => {
              setRoomRateDraft(undefined);
              setTriedQuote(false);
              setPricingError("");
              setRateFields(true);
              requestAnimationFrame(() => rateStep.current?.focus());
            }}>Room rates</Button>}
            {itemized && <Button variant="tertiary" size="sm" onClick={() => {
              setItemized(false);
              setQuoteChanged(true);
            }}>Use a single total</Button>}
          </div>
          {(fallbackCost === undefined || enteredTotal.current || itemized) && <details className="journey-staff-quote__details" open={manual.currency !== "INR" || undefined}>
            <summary>Quote details</summary>
            <FormGrid columns={2}>
              <TextField label="Currency code" value={manual.currency} maxLength={3}
                onValueChange={(currency) => updateQuote({ ...manual, currency: currency.toUpperCase().trim(), amountInINR: null })} />
              {quoteCurrency !== "INR" && <SupplierAmountField label="INR equivalent" optional value={manual.amountInINR}
                onValueChange={(amountInINR) => updateQuote({ ...manual, amountInINR })} />}
              <TextField label="Quote reference" optional value={manual.reference} maxLength={120}
                onValueChange={(reference) => updateQuote({ ...manual, reference })} />
            </FormGrid>
          </details>}
        </div>}
        {q && inlineRoomAssignments && roomSetup && <div className="ms-practical-stay-room-control">{roomsPanel}</div>}
      </div> : routeStay && !allGuestsAssigned && shownPlan?.length ? (quickTypes.length
        ? <SelectField label="Room type for all rooms" value={shownPlan.every(({ roomTypeName }) => roomTypeName === sharedType) ? sharedType : ""}
          placeholder="Choose a room type" options={quickTypes.map((value) => ({ value, label: value }))} onValueChange={applyRoomType} />
        : <TextField label="Room type for all rooms" placeholder="e.g. Deluxe" value={sharedType} onValueChange={applyRoomType} />) : null}
      {q && (!practical || allGuestsAssigned) && roomsPanel}
      {quoteService && !practical && !allGuestsAssigned && <>
        <SelectField label="Quote method" value={itemized ? "itemized" : "total"}
          options={[{ value: "total", label: "Quoted total" }, { value: "itemized", label: "Room and extra charges" }]}
          onValueChange={(value) => { setItemized(value === "itemized"); setPricingError(""); }} />
        <StaffQuoteFields draft={manual} onChange={updateQuote} hideAmount={itemized}
          amountHint={`${roomCount} ${roomCount === 1 ? "room" : "rooms"} · ${nights} ${nights === 1 ? "night" : "nights"}`} />
        {quoteContext && <StayQuoteFields p={quoteContext.proposal} service={quoteContext.service} nights={nights}
          currency={/^[A-Z]{3}$/.test(manual.currency) ? manual.currency : "INR"}
          mealSupplementLabel={meal && !meal.roomOnly ? meal.label : undefined}
          rows={quoteRows} attempted={triedQuote} disabled={false} illustrative={false} showRooming={false}
          onChange={(next) => { setCharges(next); updateQuote({ ...manual, amountInINR: null }); }} />}
      </>}
      {routeStay && !compactWorksheet && <details className="journey-staff-quote__details">
        <summary>Trip requirements</summary>
        <RequirementList p={p} ask={ask} />
      </details>}
      {!q && <div className="ls-field">
        <span className="lb-label" id="ls-booked">Booked? <span className="lb-muted-inline">(staff only)</span></span>
        {bookingChoice}
        {confirmation}
      </div>}
      <button type="button" className="ls-more" aria-expanded={more} onClick={() => setMore(!more)}>
        {q ? "Notes" : "Additional details"}<Icon name={more ? "chevron-up" : "chevron-down"} size="sm" />
      </button>
      {more && <div className="ls-more-body">
        {!practical && !usablePlan && <TextField label="Room type" optional value={form.roomTypeName} placeholder="e.g. Deluxe Room" maxLength={60} onValueChange={(roomTypeName) => patch({ roomTypeName })} />}
        {!q && mealField}
        <TextArea label="Note" optional rows={2} value={form.note} maxLength={200} placeholder="e.g. Ask for lake-view rooms" onValueChange={(note) => patch({ note })} />
      </div>}
      {!q && roomsPanel}
      {pricingCandidate && !q && <StayPricing candidate={() => roomError ? { quote: null, reason: roomError } : pricingCandidate(choice)} name={stay.name}
        stayScope={roomSetup ? `${roomCount} ${roomCount === 1 ? "room" : "rooms"} · ${ask.nights} ${ask.nights === 1 ? "night" : "nights"}` : undefined}
        value={pricing} onChange={(next) => { setPricing(next); setPricingError(""); }} />}
      {pricingError && <p role="alert">{pricingError}</p>}
    </div>
  );
  if (modal) {
    const editingRooms = !inlineRoomAssignments && roomFields && Boolean(roomSetup) && !allGuestsAssigned;
    const editingRates = rateFields && quoteContext;
    const backFromRooms = () => {
      returningFromRooms.current = true;
      setRoomFields(false);
    };
    const backFromSchedule = () => {
      setScheduleOpen(false);
      requestAnimationFrame(() => scheduleButton.current?.focus());
    };
    const backFromRates = () => {
      setRateFields(false);
      setTriedQuote(false);
      setPricingError("");
      requestAnimationFrame(() => rateButton.current?.focus());
    };
    return <Modal open title={scheduleOpen ? "Stay dates and meals" : editingRates ? "Room rates" : editingRooms ? "Room assignments" : "Hotel details"}
      description={editingRates || editingRooms ? stay.name : undefined}
      size={practical ? editingRates ? "lg" : "form" : "md"}
      onOpenChange={(open) => {
        if (open) return;
        if (scheduleOpen) backFromSchedule();
        else if (editingRates) backFromRates();
        else onClose();
      }} onCloseAutoFocus={keepWorkflowFocus}
      onSubmit={practical && !scheduleOpen && !editingRooms && !editingRates ? () => save() : undefined}
      footer={scheduleOpen ? <Button variant="primary" disabled={Boolean(dateError)} onClick={backFromSchedule}>Done</Button> : editingRates ? <>
        <Button variant="secondary" onClick={backFromRates}>Back to hotel details</Button>
        <Button variant="primary" onClick={finishRoomRates}>Done</Button>
      </> : editingRooms ? <Button variant="primary" onClick={backFromRooms}>Done</Button> : <>
        <Button ref={initial ? undefined : pickerButton} variant="secondary" onClick={practical && initial && !replacing ? onClose : onBack}>
          {practical && initial && !replacing ? "Cancel" : "Back to hotels"}
        </Button>
        <Button variant="primary" type={practical ? "submit" : "button"} disabled={invalid} onClick={practical ? undefined : () => save()}>{saveLabel}</Button>
      </>}>
      {scheduleOpen ? <div ref={scheduleStep} className="ms-practical-stay-schedule-step">{routeDates}{mealField}</div>
        : editingRates ? <div ref={rateStep} className="ms-stay-modal-rooms" tabIndex={-1} role="region" aria-label="Room rates">
        <StayQuoteFields p={editingRates.proposal} service={editingRates.service} nights={nights} currency={quoteCurrency}
          mealSupplementLabel={meal && !meal.roomOnly ? meal.label : undefined} rows={rateRows}
          attempted={triedQuote} disabled={false} illustrative={false} showRooming={false} compact
          onChange={(next) => { setRoomRateDraft(next); setPricingError(""); }} />
        {pricingError && <p className="lb-error" role="alert">{pricingError}</p>}
      </div> : editingRooms ? <div ref={roomStep} className="ms-stay-modal-rooms" tabIndex={-1} role="region" aria-label="Room assignments">
        {roomEditor}
        {roomError && <p className="q-stay-room-help" role="status">{roomError}</p>}
      </div> : <div className="ms-stay-modal-details">{details}</div>}
    </Modal>;
  }
  return <SidePanel mode={mode} title={title} onBack={initial && !q ? undefined : onBack} onClose={onClose}
    footer={footer}>{details}</SidePanel>;
}

function StayPricing({ candidate, name, value, onChange, stayScope }: {
  candidate: () => CommercialRateCandidate; name: string; value: StayPricingChoice; onChange: (value: StayPricingChoice) => void;
  stayScope?: string;
}) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [supplier, setSupplier] = useState(name);
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState("INR");
  const [amountInINR, setAmountInINR] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const resolved = open ? candidate() : undefined;
  const validCurrency = /^[A-Z]{3}$/.test(currency);
  return <>
    <button type="button" className="ls-more" aria-expanded={open} onClick={() => setOpen(!open)}>
      Supplier pricing <span className="lb-muted-inline">(optional)</span>
      <Icon name={open ? "chevron-up" : "chevron-down"} size="sm" />
    </button>
    {open && <div className="ls-more-body">
      <Button variant="secondary" size="sm" leadingIcon="file-check" disabled={!resolved?.quote}
        onClick={() => onChange({ rateCard: true })}>Bring price from rate card</Button>
      {resolved?.quote
        ? <p className="lb-muted-inline">{value.rateCard ? "Rate card selected" : resolved.quote.cardName} · <Money value={resolved.quote.amount} currency={resolved.quote.currency} /></p>
        : <p className="lb-muted-inline">{resolved?.reason ?? "No applicable rate card available."}</p>}
      {stayScope && resolved?.quote && <details>
        <summary>See rate calculation</summary>
        <ul>{resolved.quote.lines.map((line, index) => <li key={index}>{line.label} {line.amount != null && <Money value={line.amount} currency={resolved.quote!.currency} />}</li>)}</ul>
      </details>}
      <Button size="sm" variant="tertiary" leadingIcon="pencil" aria-expanded={manual}
        onClick={() => setManual(!manual)}>Enter supplier quote manually</Button>
      {manual && <>
        <TextField label="Supplier or vendor" required value={supplier} onValueChange={setSupplier} />
        <div className="ls-row">
          <MoneyField label={stayScope ? "Total supplier cost for this stay" : "Supplier amount"} hint={stayScope}
            currency={validCurrency ? currency : "INR"} value={amount} onValueChange={setAmount} />
          <TextField label="Currency code" value={currency} maxLength={3} onValueChange={(code) => setCurrency(code.toUpperCase())} />
        </div>
        {validCurrency && currency !== "INR" && <MoneyField label="INR equivalent" optional value={amountInINR} onValueChange={setAmountInINR} />}
        <TextArea label="Quote note or reference" optional rows={2} value={note} onValueChange={setNote} />
        <Button size="sm" variant="secondary" disabled={!supplier.trim() || !validCurrency || amount === null || amount < 0}
          onClick={() => {
            if (amount !== null) onChange({ ...value, manual: { supplier, amount, currency, note, amountInINR: amountInINR ?? undefined } });
            setManual(false);
          }}>Use manual quote</Button>
      </>}
      {value.manual && <p className="lb-muted-inline">Manual quote selected · <Money value={value.manual.amount} currency={value.manual.currency} /></p>}
      {(value.manual || value.rateCard) && <Button size="sm" variant="tertiary" onClick={() => onChange({})}>Price later</Button>}
    </div>}
  </>;
}

function OwnStay({ near, mode, initialName, onBack, onClose, onNext, compactWorksheet, inModal, nextLabel = "Next" }: {
  near: string; mode: StayPanelMode; initialName: string; onBack: () => void; onClose: () => void; onNext: (stay: LStay) => void;
  compactWorksheet?: boolean;
  inModal?: boolean;
  nextLabel?: string;
}) {
  const [name, setName] = useState(initialName);
  const [area, setArea] = useState("");
  const [city, setCity] = useState(near);
  const [stars, setStars] = useState("4");
  const [image, setImage] = useState("");
  const [tried, setTried] = useState(false);
  const [media, setMedia] = useState(false);
  const error = tried && !name.trim() ? "Enter the hotel's name." : undefined;
  const next = () => {
    if (!name.trim()) { setTried(true); return; }
    onNext({ key: `ls:own:${Date.now().toString(36)}`, name: name.trim(), area: area.trim() || city.trim() || "Added by you", city: city.trim() || near,
      stars: Number(stars) as LStay["stars"], rating: 0, reviews: 0, image: image || undefined, kind: "hotel", custom: true });
  };
  const footer = <div className="lb-panel-actions ls-foot">
      <Button onClick={onBack}>Back to search</Button>
      <Button variant="primary" onClick={next}>{nextLabel}</Button>
    </div>;
  const fields = <>
    <form className="ls-details" noValidate onSubmit={(event) => { event.preventDefault(); next(); }}>
      <TextField label="Hotel name" required value={name} error={error} maxLength={80} placeholder="e.g. Lakeview Haveli" onValueChange={setName} autoFocus />
      <div className="ls-row">
        <TextField label="Area" optional value={area} maxLength={40} placeholder="e.g. Old City" onValueChange={setArea} />
        <TextField label="City" optional value={city} maxLength={40} placeholder="e.g. Udaipur" onValueChange={setCity} />
      </div>
      <div className="ls-field">
        <span className="lb-label" id="ls-own-stars">Star class</span>
        <SegmentedControl aria-labelledby="ls-own-stars" size="sm" value={stars} onValueChange={setStars}
          options={[{ value: "3", label: "3 star" }, { value: "4", label: "4 star" }, { value: "5", label: "5 star" }]} />
      </div>
      <div className="ls-field">
        <span className="lb-label">Photo <span className="lb-muted-inline">(optional)</span></span>
        <div className="lb-manual-photo-row">
          <span className="lb-manual-thumb">{image ? <img src={image} alt="" /> : <Icon name="image" size="md" />}</span>
          <Button size="sm" leadingIcon="image" onClick={() => setMedia(true)}>{image ? "Change photo" : "Choose a photo"}</Button>
        </div>
      </div>
      {!inModal && name.trim() && <div className="ls-field"><span className="lb-label">Preview</span>
        <StayCard compact stay={{ key: "preview", name: name.trim(), area: area.trim() || city.trim() || "Area", city: city.trim() || near || "City",
          stars: Number(stars) as LStay["stars"], rating: 0, reviews: 0, image: image || undefined, kind: "hotel", custom: true }} />
        {!compactWorksheet && <Tag size="sm" icon="info">Priced on request, like every stay in this version</Tag>}
      </div>}
    </form>
    {media && <Modal open title="Choose a photo" description="Upload a photo or choose one from your media."
      onOpenChange={(open) => { if (!open) setMedia(false); }} footer={<Button onClick={() => setMedia(false)}>Close</Button>}>
      <MediaInventory label="Hotel photo" value="" onChange={(src) => { if (src) setImage(src); setMedia(false); }} />
    </Modal>}
  </>;
  if (inModal || mode === "modal") return <Modal open title="Add a hotel manually" size="md"
    onOpenChange={(open) => { if (!open) onClose(); }} onCloseAutoFocus={mode === "modal" ? keepWorkflowFocus : undefined}
    footer={footer}>{fields}</Modal>;
  return <SidePanel mode={mode} title="Add a hotel manually" onBack={onBack} onClose={onClose} footer={footer}>{fields}</SidePanel>;
}
