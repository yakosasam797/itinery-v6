/**
 * V4 · J "Add hotel": a medium modal that never scrolls. Step 1 searches every hotel by name (the day's city first,
 * paged in a fixed-height list). Step 2 sets nights, room type, meal plan and option, shows the rate-card price
 * (staff only) or "Price on request", and adds the stay as "Not asked". "Match by rooms instead" opens G's full
 * Find a stay for the day.
 */
import { useMemo, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, EmptyState, Icon, Modal, MoneyField, Pagination, QuantityField, SearchField, SegmentedControl, SelectField,
  StatusChip, Tag, TextArea, TextField, TextLink,
} from "@paryatech/ui";
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { CandidateOffer, MealPlanCode } from "../v4g";
import type { Service } from "../model";
import { stayDates } from "../v4g-ui/requirement";
import { tiersOf } from "../v4b/tiers-model";
import { gCards } from "../../vendors/g-hotels";
import { useSupply } from "../../supply";
import { isVariantK } from "../variant";
import { childBedLines } from "../v4k/travellers-model";
import { addJHotel, maxNightsFrom, offerRoomTypes, pricedOnRequest, quoteHotel, roomsDraft, roomsLine, type HotelPick } from "./add-hotel";
import { hotelDirectory, isInCity, mealPlanShort, searchHotels, type JHotel } from "./hotel-directory";
import { HotelContactButton } from "./hotel-contact";
import type { Enquiry } from "./enquiry";
import type { LBooking } from "../v4l/l-proposal";
import "./v4j.css";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
const PAGE = 6;

export interface AddHotelModalProps {
  proposal: OperationalProposal;
  /** The day the stay starts (check-in). */
  dayId: string;
  onClose: () => void;
  onSave: (proposal: OperationalProposal, message: string, serviceId: string, booking?: LBooking) => void;
  /** V4 · L: ask "Booked? Yes / No" (staff only) and, while rooms are not decided, say how the rooms were suggested. */
  askBooked?: { initial?: LBooking; roomsNote?: string };
  /** Opens G's full "Find a stay" (rooms and requirements) for the day. */
  onMatchByRooms?: (dayId: string) => void;
  /** Replaces the details step's "Edit rooms" (V4 · K: Edit travellers and rooms). Defaults to onMatchByRooms. */
  onEditRooms?: () => void;
  /** The option staff are looking at; the default for "Add to" when the proposal has several. */
  selectedOptionId?: string;
  /** Replace this stay (e.g. after "Make different in Premium"); "Add to" keeps its options. */
  replaceId?: string;
  /** Overrides the directory (tests, stories). Defaults to the rate-card hotels plus Vendors stays. */
  hotels?: JHotel[];
  /** Open on step 2 with this hotel. */
  initialHotelKey?: string;
  /** Where focus goes when the modal closes (defaults to the opener). */
  onCloseAutoFocus?: (event: Event) => void;
}

/** Hotels from the G rate cards and the Vendors directory. */
export function useHotelDirectory(): JHotel[] {
  const supply = useSupply();
  return useMemo(() => hotelDirectory(gCards(), supply), [supply]);
}

interface DetailsForm {
  hotel: JHotel;
  dayId: string;
  nights: number;
  mealPlan: MealPlanCode;
  roomTypeId: string;
  roomTypeName: string;
  /** "all" or an option id. */
  option: string;
  /** Rate-card hotels: price from the card, or on request (the hotel's quoted total). */
  pricing: "card" | "request";
  quoted: number | null;
  note: string;
}

function initialForm(p: OperationalProposal, dayId: string, hotel: JHotel, selectedOptionId?: string): DetailsForm {
  const tiers = tiersOf(p);
  const mealPlan = defaultMeal(p, dayId, hotel);
  // The default room type: the one the resolver picks for the first room.
  const fitted = hotel.card ? quoteHotel(p, { hotel, dayId, nights: 1, mealPlan, roomTypeName: "", optionIds: [] }) : undefined;
  return {
    hotel, dayId, nights: defaultNights(p, dayId), mealPlan,
    roomTypeId: fitted?.roomAssignments[0]?.roomTypeId ?? hotel.roomTypes[0]?.id ?? "",
    roomTypeName: "",
    option: tiers.length > 1 && selectedOptionId && tiers.some(({ id }) => id === selectedOptionId) ? selectedOptionId : "all",
    pricing: hotel.card ? "card" : "request",
    quoted: null, note: "",
  };
}

function toPick(p: OperationalProposal, form: DetailsForm, replaceId?: string): HotelPick {
  const { hotel } = form;
  const onRequest = !hotel.card || form.pricing === "request";
  return {
    hotel, dayId: form.dayId, nights: Math.min(form.nights, maxNightsFrom(p, form.dayId)), mealPlan: form.mealPlan,
    roomTypeId: onRequest ? undefined : form.roomTypeId,
    roomTypeName: hotel.card ? hotel.roomTypes.find(({ id }) => id === form.roomTypeId)?.name ?? "" : form.roomTypeName,
    optionIds: form.option === "all" ? [] : [form.option],
    quotedTotal: onRequest ? form.quoted : null, note: onRequest ? form.note : "", replaceId,
    ...(hotel.card && { onRequest }),
  };
}

export function AddHotelModal(props: AddHotelModalProps) {
  const directory = useHotelDirectory();
  const hotels = props.hotels ?? directory;
  const p = props.proposal;
  const [booking, setBooking] = useState<LBooking>(() => props.askBooked?.initial ?? { booked: false });
  const [form, setForm] = useState<DetailsForm | undefined>(() => {
    const initial = props.initialHotelKey ? hotels.find(({ key }) => key === props.initialHotelKey) : undefined;
    return initial && initialForm(p, props.dayId, initial, props.selectedOptionId);
  });
  const day = p.days.find(({ id }) => id === props.dayId) ?? p.days[0];
  const replacing = props.replaceId ? p.days.flatMap(({ services }) => services).find(({ id }) => id === props.replaceId) : undefined;
  const tiers = tiersOf(p);
  const optionName = replacing?.tierIds?.length === 1 ? tiers.find(({ id }) => id === replacing.tierIds![0])?.name : undefined;
  const title = optionName ? `Hotel in ${optionName}` : replacing ? "Change hotel" : "Add hotel";
  const pick = form && toPick(p, form, props.replaceId);
  const offer = useMemo(() => pick && quoteHotel(p, pick), // eslint-disable-next-line react-hooks/exhaustive-deps
    [p, form?.hotel, form?.dayId, pick?.nights, form?.mealPlan, form?.roomTypeId, form?.pricing]);
  const blocked = !!offer && offer.match === "none";
  const reasonId = "j-add-hotel-reason";
  const matchByRooms = props.onMatchByRooms && <TextLink onClick={() => { props.onClose(); props.onMatchByRooms!(form?.dayId ?? day.id); }}>
    Match by rooms instead</TextLink>;
  const save = () => {
    if (!pick || blocked) return;
    const { proposal, serviceId } = addJHotel(p, pick);
    props.onSave(proposal, `${replacing ? "Changed hotel to" : "Added"} ${pick.hotel.name}`, serviceId, props.askBooked ? booking : undefined);
  };
  return <Modal open size="lg" className="j-hotel-modal" title={title} onCloseAutoFocus={props.onCloseAutoFocus}
    description={form ? undefined : `Search by name.${day.location ? ` Hotels in ${day.location} come first.` : ""}`}
    onOpenChange={(open) => { if (!open) props.onClose(); }}
    onSubmit={form ? save : undefined}
    footer={<div className="j-modal-footer">
      {matchByRooms ?? <span />}
      {blocked && <span className="j-footer-reason" id={reasonId}>The rate card can't price these rooms. Choose “Price on request” to add it.</span>}
      <Button onClick={props.onClose}>Cancel</Button>
      {form && <Button variant="primary" type="submit" disabled={blocked} aria-describedby={blocked ? reasonId : undefined}>
        {replacing ? "Use this hotel" : "Add hotel"}</Button>}
    </div>}>
    {form && pick
      ? <HotelDetails proposal={p} form={form} pick={pick} offer={offer} replacing={replacing}
        onChange={(patch) => setForm((current) => current && { ...current, ...patch })}
        onBack={() => setForm(undefined)}
        booking={props.askBooked ? { value: booking, onChange: setBooking, roomsNote: props.askBooked.roomsNote } : undefined}
        onEditRooms={props.onEditRooms ?? (props.onMatchByRooms && (() => { props.onClose(); props.onMatchByRooms!(form.dayId); }))} />
      : <HotelSearch proposal={p} dayId={day.id} hotels={hotels} onPick={(hotel) => setForm(initialForm(p, day.id, hotel, props.selectedOptionId))} />}
  </Modal>;
}

function dayEnquiry(p: OperationalProposal, dayId: string, hotel: JHotel, nights: number, mealPlan: MealPlanCode, roomType?: string): Enquiry {
  const draft = roomsDraft(p, { hotel, dayId, nights, mealPlan });
  const { checkIn, checkOut } = stayDates(p, draft);
  return { hotel: hotel.name, checkIn, checkOut, nights, rooms: draft.rooms, roomType, mealPlan, from: p.operations?.owner };
}

function defaultMeal(p: OperationalProposal, dayId: string, hotel: JHotel): MealPlanCode {
  const saved = p.stayRequirements?.find((draft) => draft.dayId === dayId)?.mealPlan ?? "CPAI";
  return hotel.mealPlans.includes(saved) ? saved : hotel.mealPlans[0] ?? "CPAI";
}

function defaultNights(p: OperationalProposal, dayId: string): number {
  const saved = p.stayRequirements?.find((draft) => draft.dayId === dayId)?.nights;
  return Math.min(saved ?? nightsHere(p, dayId), maxNightsFrom(p, dayId));
}

function nightsHere(p: OperationalProposal, dayId: string) {
  const index = p.days.findIndex(({ id }) => id === dayId);
  const place = p.days[index]?.location.trim().toLowerCase();
  let nights = 1;
  while (index + nights < p.days.length - 1 && p.days[index + nights].location.trim().toLowerCase() === place) nights++;
  return nights;
}

function HotelSearch({ proposal: p, dayId, hotels, onPick }: { proposal: OperationalProposal; dayId: string; hotels: JHotel[]; onPick: (hotel: JHotel) => void }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const city = p.days.find(({ id }) => id === dayId)?.location ?? "";
  const results = useMemo(() => searchHotels(hotels, query, city), [hotels, query, city]);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE));
  const shown = results.slice((page - 1) * PAGE, page * PAGE);
  const nights = defaultNights(p, dayId);
  return <div className="j-search">
    <SearchField value={query} onValueChange={(value) => { setQuery(value); setPage(1); }} placeholder="Search hotels by name" autoFocus shortcut="" />
    <div className="j-results" role="region" aria-label="Hotels" aria-live="polite">
      {shown.length === 0 ? <EmptyState variant="no-results" size="sm" title={`No hotel called “${query}”`}
        description="Check the spelling, or add the hotel in Vendors first." /> : <ul>
        {shown.map((hotel) => <li key={hotel.key} className="j-result">
          <button type="button" className="j-result-pick" onClick={() => onPick(hotel)} aria-label={`Pick ${hotel.name}, ${hotel.city}`}>
            <span className="j-result-icon"><Icon name="bed" size="sm" /></span>
            <span className="j-result-name"><strong>{hotel.name}</strong>
              <small>{[hotel.city, hotel.category].join(" · ")}{isInCity(hotel, city) ? " · this day's city" : ""}</small></span>
            {hotel.card ? <Tag size="sm" icon="receipt">Rate card</Tag> : <Tag size="sm">No rate card</Tag>}
          </button>
          <HotelContactButton hotelName={hotel.name} contact={hotel.contact} size="xs"
            enquiry={dayEnquiry(p, dayId, hotel, nights, defaultMeal(p, dayId, hotel))} />
        </li>)}
      </ul>}
    </div>
    <div className="j-results-footer">
      <span className="j-muted">{results.length} {results.length === 1 ? "hotel" : "hotels"}</span>
      {pageCount > 1 && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />}
    </div>
  </div>;
}

function HotelDetails({ proposal: p, form, pick, offer, replacing, onChange, onBack, onEditRooms, booking }: {
  booking?: { value: LBooking; onChange: (value: LBooking) => void; roomsNote?: string };
  proposal: OperationalProposal;
  form: DetailsForm;
  pick: HotelPick;
  offer: CandidateOffer | undefined;
  replacing?: Service;
  onChange: (patch: Partial<DetailsForm>) => void;
  onBack: () => void;
  onEditRooms?: () => void;
}) {
  const { hotel } = form;
  const tiers = tiersOf(p);
  const checkInDays = p.days.slice(0, Math.max(1, p.days.length - 1));
  const maxNights = maxNightsFrom(p, form.dayId);
  const nights = pick.nights;
  const draft = roomsDraft(p, pick);
  const childBeds = isVariantK() ? childBedLines(draft.rooms, !!hotel.card && !pricedOnRequest(pick)) : [];
  const { checkIn, checkOut } = stayDates(p, draft);
  const usedTypes = offer ? offerRoomTypes(offer) : [];
  const blocked = !!offer && offer.match === "none";
  const notes = offer ? [...offer.blockers, ...offer.needsConfirmation, ...offer.warnings] : [];
  const enquiry: Enquiry = { hotel: hotel.name, checkIn, checkOut, nights, rooms: draft.rooms,
    roomType: pick.roomTypeName || undefined, mealPlan: form.mealPlan, from: p.operations?.owner };
  const dayLabel = (id: string) => {
    const index = p.days.findIndex((d) => d.id === id);
    const date = format.dayMonth(dateAt(p.start, index));
    return `Day ${index + 1} · ${date}${p.days[index].location ? ` · ${p.days[index].location}` : ""}`;
  };
  const lockedOption = replacing?.tierIds?.length === 1 ? tiers.find(({ id }) => id === replacing.tierIds![0])?.name : undefined;
  const nightsText = `${nights} ${nights === 1 ? "night" : "nights"}`;
  const dayIndex = p.days.findIndex(({ id }) => id === form.dayId);
  const nightPlace = p.days[dayIndex]?.location.trim() ?? "";
  const elsewhere = nightPlace && !isInCity(hotel, nightPlace)
    ? `${hotel.name} is in ${hotel.city}; night ${dayIndex + 1} is in ${nightPlace}.` : undefined;
  const onRequest = pricedOnRequest(pick);
  return <div className="j-details">
    <div className="j-picked">
      <span className="j-result-icon"><Icon name="bed" size="sm" /></span>
      <span className="j-result-name"><strong>{hotel.name}</strong><small>{[hotel.city, hotel.category].join(" · ")}</small></span>
      {hotel.card ? <Tag size="sm" icon="receipt">Rate card</Tag> : <Tag size="sm">No rate card</Tag>}
      <HotelContactButton hotelName={hotel.name} contact={hotel.contact} enquiry={enquiry} size="sm" variant="secondary" />
      <Button size="sm" variant="ghost" leadingIcon="chevron-left" onClick={onBack}>Change hotel</Button>
    </div>
    {elsewhere && <p className="j-warn" role="status"><Icon name="alert-triangle" size="sm" />
      <span>{elsewhere} Check the check-in day, or pick a hotel in {nightPlace}.</span></p>}

    <div className="j-details-grid">
      <div className="j-fields">
        <div className="j-row">
          <SelectField label="Check-in" value={form.dayId}
            onValueChange={(dayId) => onChange({ dayId, nights: Math.min(form.nights, maxNightsFrom(p, dayId)) })}
            options={checkInDays.map(({ id }) => ({ value: id, label: dayLabel(id) }))} />
          <QuantityField label="Nights" value={nights} min={1} max={maxNights} unit={{ one: "night", other: "nights" }}
            onValueChange={(value) => onChange({ nights: value })}
            hint={`Check-out ${format.dayLabel(checkOut)}`} />
        </div>
        {hotel.card
          ? <SelectField label="Room type" value={form.roomTypeId} onValueChange={(roomTypeId) => onChange({ roomTypeId })}
            options={hotel.roomTypes.map(({ id, name }) => ({ value: id, label: name }))}
            hint={usedTypes.length > 1 ? `Rooms it doesn't fit use: ${usedTypes.filter((name) => name !== pick.roomTypeName).join(", ")}` : undefined} />
          : <TextField label="Room type" value={form.roomTypeName} onValueChange={(roomTypeName) => onChange({ roomTypeName })}
            placeholder="e.g. Deluxe Room" hint="No rate card: type the room the hotel offers." maxLength={60} />}
        <div className="j-field">
          <span className="j-label" id="j-meal-label">Meal plan</span>
          <SegmentedControl aria-labelledby="j-meal-label" size="sm" value={form.mealPlan} onValueChange={(value) => onChange({ mealPlan: value as MealPlanCode })}
            options={hotel.mealPlans.map((code) => ({ value: code, label: mealPlanShort[code] }))} />
        </div>
        <div className="j-field">
          <span className="j-label">Rooms</span>
          <p className="j-rooms"><Icon name="users" size="sm" /><span>{roomsLine(draft)}</span>
            {onEditRooms && <TextLink onClick={onEditRooms}>Edit rooms</TextLink>}</p>
          {booking?.roomsNote && <p className="j-muted j-rooms-note">{booking.roomsNote}</p>}
          {/* V4 · K: each child's bed, as this hotel's rate card decides it. */}
          {isVariantK() && childBeds.length > 0 && <ul className="j-child-beds" aria-label="Children's beds">
            {childBeds.map((line, i) => <li key={i}>{line}</li>)}
          </ul>}
        </div>
        {booking && <div className="j-field j-booked">
          <span className="j-label" id="j-booked-label">Booked? <span className="j-muted-inline">(staff only)</span></span>
          <div className="j-booked-row">
            <SegmentedControl aria-labelledby="j-booked-label" size="sm" value={booking.value.booked ? "yes" : "no"}
              onValueChange={(value) => booking.onChange({ ...booking.value, booked: value === "yes" })}
              options={[{ value: "no", label: "No, needs booking" }, { value: "yes", label: "Yes, booked" }]} />
            {booking.value.booked && <TextField label={<span className="j-sr">Confirmation number</span>} placeholder="Confirmation no. (optional)"
              value={booking.value.confirmation ?? ""} maxLength={40} onValueChange={(confirmation) => booking.onChange({ ...booking.value, confirmation })} />}
          </div>
        </div>}
        {tiers.length > 1 && <div className="j-field">
          <span className="j-label" id="j-option-label">Add to</span>
          {lockedOption
            ? <p className="j-rooms"><Icon name="sliders" size="sm" /><span>{lockedOption} only</span></p>
            : <SegmentedControl aria-labelledby="j-option-label" size="sm" value={form.option} onValueChange={(option) => onChange({ option })}
              options={[{ value: "all", label: "All options" }, ...tiers.map(({ id, name }) => ({ value: id, label: name }))]} />}
        </div>}
      </div>

      <section className="j-price" aria-labelledby="j-price-title">
        <h3 className="j-subhead" id="j-price-title">Price <span className="j-muted-inline">(staff only)</span></h3>
        {hotel.card && <SegmentedControl aria-label="How to price this stay" size="sm" value={form.pricing}
          onValueChange={(value) => onChange({ pricing: value as DetailsForm["pricing"] })}
          options={[{ value: "card", label: "Rate card" }, { value: "request", label: "Price on request" }]} />}
        {offer ? <>
          {blocked ? <p className="j-price-main j-danger">No price for these rooms</p> : <>
            <p className="j-price-main"><span className="j-mono">{money(offer.perNight ?? 0)}</span><small> / night</small></p>
            <p className="j-price-sub"><span className="j-mono">{money(offer.total ?? 0)}</span> for {nightsText}
              {offer.totalIsEstimate && <StatusChip size="sm" tone="warning">Estimate</StatusChip>}</p>
          </>}
          <p className="j-muted">{hotel.name} rate card{offer.seasonNights.length ? ` · ${offer.seasonNights.map(({ seasonName }) => seasonName).join(", ")}` : ""}</p>
          <ConfirmList items={notes} blockers={offer.blockers.length} />
          {blocked && <Button size="sm" variant="secondary" leadingIcon="receipt" onClick={() => onChange({ pricing: "request" })}>
            Price on request instead</Button>}
        </> : onRequest && <>
          {!hotel.card && <p className="j-price-main"><StatusChip tone="info" size="md">Price on request</StatusChip></p>}
          <MoneyField label="Quoted total" optional value={form.quoted} onValueChange={(quoted) => onChange({ quoted })}
            hint={`For ${nightsText}, all rooms. Fill in when the hotel replies.`} />
          <TextArea label="Note" optional rows={2} value={form.note} onValueChange={(note) => onChange({ note })} maxLength={200}
            placeholder="e.g. Ask for valley-view rooms" />
        </>}
      </section>
    </div>
  </div>;
}

/** Why the card can't price (blockers first) and what to confirm with the hotel, in full: three lines, then "Show all". */
function ConfirmList({ items, blockers }: { items: string[]; blockers: number }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="j-ok"><Icon name="check" size="sm" /> Nothing to confirm on the rate card. Still ask the hotel for availability.</p>;
  const shown = all ? items : items.slice(0, 3);
  return <div className="j-confirm" role={blockers ? "alert" : undefined}>
    <h4 className="j-subhead j-subhead-sm">{blockers ? "Why it can't be priced" : "Confirm with the hotel"}</h4>
    <div className="j-confirm-scroll" tabIndex={0} role="region" aria-label={blockers ? "Reasons the rate card can't price" : "Things to confirm"}>
      <ul id="j-confirm-list">{shown.map((item, index) => <ConfirmItem key={item} text={item} blocker={index < blockers} />)}</ul>
    </div>
    {items.length > 3 && <TextLink onClick={() => setAll(!all)} aria-expanded={all} aria-controls="j-confirm-list">
      {all ? "Show fewer" : `Show all ${items.length}`}</TextLink>}
  </div>;
}

/** A long resolver reason ("Room 1: no room type fits. Deluxe Room: …. Premium Room: ….") reads as its first sentence,
 *  with the per-room-type reasons one per line behind a toggle. Nothing is cut off. */
function ConfirmItem({ text, blocker }: { text: string; blocker: boolean }) {
  const [open, setOpen] = useState(false);
  const sentences = text.split(/(?<=\.)\s+(?=[A-Z])/);
  const details = text.length > 160 && sentences.length > 2 ? sentences.slice(1) : [];
  const head = details.length ? sentences[0] : text;
  return <li className={blocker ? "j-danger" : undefined}>
    <Icon name={blocker ? "alert-triangle" : "info"} size="xs" />
    <span>
      {head}
      {details.length > 0 && <> <TextLink onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Hide details" : `Why: ${details.length} room types`}</TextLink></>}
      {open && <ul className="j-confirm-details">{details.map((line) => <li key={line}>{line.replace(/\.$/, "")}</li>)}</ul>}
    </span>
  </li>;
}
