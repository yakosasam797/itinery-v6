import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, DateText, DescriptionList, FormGrid, IconButton, ItemList, Money, MoneyField, Pagination, QuantityField, SelectField, TextField, type ItemListItem } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { RoomRatesWorksheet, matchRoomRates, type RoomRateContext } from "../v4o/room-rates-worksheet";
import { matchQuotedRooms } from "../v4o/room-rate-coverage";
import { familiesOf } from "../v4b/families-model";
import { roomPlanOf, roomsAtStay } from "../v4e/rooms-model";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { isVariantR, isVariantS } from "../variant";
import { describeRoomOccupants, minorsOnlyRoom, minorsOnlyRoomNote, stayRoomLabels } from "../v4r/rooming";
import { SupplierAmountField, validSupplierAmount } from "../v4r/supplier-amount";
import { StayRoomList } from "../v4s/stay-room-list";
import { bedForRoomGuest } from "./rooming";
import { buildStayCharges, stayChargeAmount, stayChargeDraftsFromQuote, stayChargesTotal, stayMealSupplementTotal, type StayChargeDraft, type StaySupplierCharge } from "./supplier-stay-charges";
import "./q-costing.css";

const bases = [
  { value: "night", label: "Per night" },
  { value: "stay", label: "Once per stay" },
];

function blankCharge(label: string, optional?: true): StayChargeDraft {
  return { id: uid(), label, basis: "night", quantity: 1, rate: null, ...(optional && { optional, kind: "guest-supplement" }) };
}

/** Prepare quote inputs from the saved property rooming, keeping every supplier rate blank. */
export function stayChargeDraftsFromRooming(p: OperationalProposal, service: Service): StayChargeDraft[] {
  const stay = service.customerStay;
  const plan = roomPlanOf(p, service);
  if (!plan) return stay && stay.rooms > 0 ? [{ ...blankCharge(stay.roomType || "Room rate"), quantity: stay.rooms }] : [];
  const r = isVariantR();
  const roomLabels = r ? stayRoomLabels(p, plan) : undefined;
  const people = new Map(p.l?.travellers.map((person) => [person.id, person]));
  return plan.flatMap((room, index) => {
    const label = roomLabels?.get(room.id) ?? `Room ${index + 1}`;
    return [
      blankCharge([label, room.roomTypeName || stay?.roomType].filter(Boolean).join(" · ")),
      ...room.travellerIds.flatMap((id) => {
        const person = people.get(id);
        if (!person) return [];
        const bed = bedForRoomGuest(room, person);
        if (person.category === "Adult") return bed === "extra-bed" ? [blankCharge(`${label} · Adult extra bed`, true)] : [];
        if (person.category === "Infant") return [blankCharge(`${label} · ${bed === "own" ? r ? "Infant cot requested" : "Infant cot" : "Infant sharing a bed"}`, true)];
        const bedLabel = bed === "extra-bed" ? "extra bed" : bed === "own" ? "own bed" : r ? "without bed" : "sharing a bed";
        return [blankCharge(`${label} · Child age ${person.age} · ${bedLabel}`, true)];
      }),
    ];
  });
}

/** Restore unquoted child and extra-bed options so a revised quote can price the same rooms. */
export function stayQuoteDrafts(p: OperationalProposal, service: Service, charges?: StaySupplierCharge[], rooms?: RoomRateContext[]) {
  const saved = stayChargeDraftsFromQuote(charges);
  if (!isVariantR() || saved.length === 0) return saved;
  const savedExtras = new Map<string, number>();
  for (const row of saved) {
    if (row.kind === "guest-supplement") savedExtras.set(row.label, (savedExtras.get(row.label) ?? 0) + 1);
  }
  for (const row of stayChargeDraftsFromRooming(p, service)) {
    if (row.kind !== "guest-supplement") continue;
    const count = savedExtras.get(row.label) ?? 0;
    if (count > 0) savedExtras.set(row.label, count - 1);
    else saved.push(row);
  }
  if (!rooms?.length) return saved;
  const matchingRooms = matchQuotedRooms(rooms, saved);
  const baseCharges = new Set(matchingRooms.values());
  return [
    ...rooms.map(({ id, label }) => {
      const charge = matchingRooms.get(id);
      return charge ? { ...charge, id: charge.quantity === 1 ? charge.id : `${charge.id}/${id}`, label, quantity: 1 } : blankCharge(label);
    }),
    ...saved.filter((charge) => !baseCharges.has(charge)),
  ];
}

function stayRooms(p: OperationalProposal, service: Service) {
  const plan = roomPlanOf(p, service);
  if (!plan?.length) return [];
  const r = isVariantR();
  const roomLabels = r ? stayRoomLabels(p, plan) : undefined;
  const occupantsByRoom = r ? new Map(stayInquiryRooms(p, plan).map(({ id, occupants }) => [id, occupants])) : undefined;
  const families = new Map(familiesOf(p).map(({ id, name }) => [id, name]));
  const people = new Map(p.l?.travellers.map((person) => [person.id, person]));
  return roomsAtStay(p, service).map((room, index) => {
    const label = [roomLabels?.get(room.id) ?? room.label, room.roomType || service.customerStay?.roomType].filter(Boolean).join(" · ");
    const family = families.get(room.familyId);
    const occupants = occupantsByRoom?.get(room.id);
    if (occupants) return {
      id: room.id, label,
      meta: [family, describeRoomOccupants(occupants), minorsOnlyRoom(occupants) && minorsOnlyRoomNote].filter(Boolean).join(" · "),
    };
    const adults = room.travellerIds.filter((id) => people.get(id)?.category === "Adult").length;
    const other = room.travellerIds.flatMap((id) => {
      const person = people.get(id);
      if (!person) return [];
      const bed = bedForRoomGuest(plan[index], person);
      if (person.category === "Adult") return bed === "extra-bed" ? ["Adult with extra bed"] : [];
      const bedLabel = bed === "extra-bed" ? "extra bed" : bed === "own" ? person.category === "Infant" ? "cot" : "own bed" : "shares a bed";
      return [`${person.category} age ${person.age} · ${bedLabel}`];
    });
    return {
      id: room.id,
      label,
      meta: [family, adults && `${adults} ${adults === 1 ? "adult" : "adults"}`, ...other].filter(Boolean).join(" · "),
    };
  });
}

export function CostingRooming({ p, service }: { p: OperationalProposal; service: Service }) {
  const stay = service.customerStay;
  const plan = isVariantS() ? roomPlanOf(p, service) : undefined;
  const rooms = plan?.length ? [] : stayRooms(p, service);
  return !!(stay || plan?.length || rooms.length) && <details className="q-costing-disclosure">
    <summary>View rooming</summary>
    {stay && <DescriptionList columns={2} items={[
      { label: "Check-in", value: <DateText value={stay.checkIn} /> },
      { label: "Check-out", value: <DateText value={stay.checkOut} /> },
      ...(stay.mealPlan ? [{ label: "Meal plan", value: stay.mealPlan }] : []),
    ]} />}
    {plan?.length ? <StayRoomList proposal={p} rooms={stayInquiryRooms(p, plan)} roomLabels={stayRoomLabels(p, plan)} />
      : rooms.length ? <ItemList items={rooms} /> : <p className="o-costing-muted">No rooms have been assigned at this hotel.</p>}
  </details>;
}

export function SavedStayCharges({ charges, currency, nights, label = "Saved supplier charge lines", initiallyOpen, onOpenLines }: {
  charges: StaySupplierCharge[]; currency: string; nights: number; label?: string; initiallyOpen?: boolean;
  onOpenLines?: (title: string, items: ItemListItem[]) => void;
}) {
  const title = label;
  const items = charges.map((charge, index) => ({
    id: String(index),
    label: charge.label,
    meta: <>{charge.quantity} × <Money value={charge.rate} currency={currency} /> {charge.basis === "night" ? `× ${nights} nights` : "once per stay"}</>,
    value: <Money value={stayChargeAmount(charge, nights) ?? 0} currency={currency} />,
  }));
  return onOpenLines ? <Button size="sm" type="button" variant="tertiary" trailingIcon="chevron-right"
    data-room-rate-detail="charges" onClick={() => onOpenLines(title, items)}>{title}</Button> : <details className="q-costing-disclosure" open={initiallyOpen}>
    <summary>{title}</summary>
    <ItemList items={items} />
  </details>;
}

export type StayChargeReview = { id: string; field: "label" | "rate" };

export function StayQuoteFields({ p, service, nights, currency, mealSupplementLabel, rows, attempted, disabled, illustrative, review, onChange, showRooming = true, compact = false, worksheetRooms, directRates = false }: {
  p: OperationalProposal;
  service: Service;
  nights: number;
  currency: string;
  mealSupplementLabel?: string;
  rows: StayChargeDraft[];
  attempted: boolean;
  disabled: boolean;
  illustrative: boolean;
  review?: StayChargeReview;
  compact?: boolean;
  showRooming?: boolean;
  worksheetRooms?: RoomRateContext[];
  directRates?: boolean;
  onChange: (rows: StayChargeDraft[]) => void;
}) {
  const r = isVariantR();
  const RateField = r ? SupplierAmountField : MoneyField;
  const [editing, setEditing] = useState("");
  const [newCharge, setNewCharge] = useState<StayChargeReview>();
  const [dismissedReview, setDismissedReview] = useState<StayChargeReview>();
  const [page, setPage] = useState(1);
  const pageSize = 1;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const reviewIndex = review && review !== dismissedReview ? rows.findIndex(({ id }) => id === review.id) : -1;
  const activePage = reviewIndex >= 0 ? 1 + Math.floor(reviewIndex / pageSize) : Math.min(page, pageCount);
  const chargeDetail = compact && rows.some(({ id }) => id === editing);
  const problemField = useRef<HTMLInputElement>(null);
  const newChargeField = useRef<HTMLInputElement>(null);
  const extras = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    if (compact && reviewIndex >= 0) setPage(1 + Math.floor(reviewIndex / pageSize));
    if (review?.field === "label") setEditing(review.id);
    else if (compact && review?.field === "rate") setEditing("");
  }, [compact, review, reviewIndex, pageSize]);
  useLayoutEffect(() => {
    if (!review) return;
    if (extras.current?.contains(problemField.current)) extras.current.open = true;
    problemField.current?.focus();
  }, [editing, review]);
  useLayoutEffect(() => {
    newChargeField.current?.focus();
  }, [newCharge]);
  const charges = buildStayCharges(rows);
  const total = charges ? stayChargesTotal(charges, nights) : null;
  const mealSupplement = charges ? stayMealSupplementTotal(charges, nights) : null;
  const append = (added: StayChargeDraft, open = false) => {
    onChange([...rows, added]);
    setEditing(open ? added.id : "");
    setNewCharge({ id: added.id, field: open ? "label" : "rate" });
    if (compact) setPage(1 + Math.floor(rows.length / pageSize));
  };
  const change = (id: string, patch: Partial<StayChargeDraft>) =>
    onChange(rows.map((row) => row.id === id ? { ...row, ...patch } : row));
  const baseRows: ReactNode[] = [];
  const extrasRows: ReactNode[] = [];
  const matched = worksheetRooms ? matchRoomRates(worksheetRooms, rows) : undefined;
  const roomByChargeId = new Map(worksheetRooms?.flatMap((room) => {
    const charge = matched?.get(room.id);
    return charge ? [[charge.id, room] as const] : [];
  }));
  for (const [index, row] of rows.entries()) {
      if (chargeDetail ? row.id !== editing : compact && 1 + Math.floor(index / pageSize) !== activePage) continue;
      const amount = row.rate !== null ? stayChargeAmount({ ...row, rate: row.rate }, nights) : null;
      const open = row.id === editing;
      const description = row.label || "New supplier charge";
      const room = roomByChargeId.get(row.id);
      const requiredRoom = directRates && Boolean(room);
      const sectionRows = !compact && row.kind === "guest-supplement" ? extrasRows : baseRows;
      const worksheetCharge = worksheetRooms && (sectionRows === baseRows || directRates);
      sectionRows.push(<div className="q-costing-charge" key={row.id} data-worksheet-room={worksheetCharge || undefined}>
        <div className="q-costing-charge-heading">
          <div className="q-costing-charge-summary">
            <label htmlFor={`stay-charge-${row.id}`}>{description}</label>
            <span>{row.basis === "night"
              ? directRates && row.quantity === 1 && nights === 1 ? "Per night"
                : `Per night · ${row.quantity > 1 ? `${row.quantity} × ` : ""}${nights} ${nights === 1 ? "night" : "nights"}`
              : row.quantity > 1 ? `${row.quantity} × per stay` : "Once per stay"}
              {!room && amount !== null && <> · <Money value={amount} currency={currency} /></>}</span>
          </div>
          {worksheetCharge && sectionRows === baseRows && <div className="costing-room-charge-travellers">
            {room?.travellers ?? <span className="costing-room-charge-unassigned">—</span>}{room?.family && <span>{room.family}</span>}
            {room?.minorsOnly && <span className="room-rates-worksheet-warning">Hotel confirmation needed</span>}
          </div>}
          <RateField id={`stay-charge-${row.id}`} className={directRates ? "costing-room-amount-field" : undefined}
            ref={review?.id === row.id && review.field === "rate" ? problemField
              : newCharge?.id === row.id && newCharge.field === "rate" ? newChargeField : undefined}
            label={<span className="jb-sr">{`Rate for charge ${index + 1} · ${description}`}</span>}
            aria-label={`Rate for charge ${index + 1} · ${description}`}
            required={!row.optional} disabled={disabled} value={row.rate} currency={currency} placeholder=""
            error={attempted && r && row.rate !== null && !validSupplierAmount(row.rate) ? "Enter a rate of zero or more."
              : review?.id === row.id && row.rate === null && !row.optional ? "Enter the quoted rate." : undefined}
            onValueChange={(rate) => change(row.id, { rate })} />
          <IconButton className="q-costing-charge-toggle" variant="ghost" type="button" size="sm" icon={open ? "chevron-up" : "chevron-down"}
            aria-expanded={open} label={`Edit supplier charge ${index + 1}`} onClick={() => setEditing(open ? "" : row.id)} />
        </div>
        {open && <FormGrid columns={2} className={directRates ? "costing-room-charge-fields" : undefined}>
          {!requiredRoom && <><TextField ref={review?.id === row.id && review.field === "label" ? problemField
            : newCharge?.id === row.id && newCharge.field === "label" ? newChargeField : undefined}
            span="full" label={`Charge description ${index + 1}`} required disabled={disabled} value={row.label}
            placeholder="e.g. Extra bed or infant cot" maxLength={120}
            error={attempted && !row.label.trim() ? "Enter a charge description." : undefined}
            onValueChange={(label) => change(row.id, { label })} />
          <QuantityField label={`Quantity for charge ${index + 1}`} min={1} max={999} disabled={disabled} value={row.quantity}
            hint={row.kind === "meal-supplement" ? "Use the quantity in the supplier’s quote." : undefined}
            onValueChange={(quantity) => change(row.id, { quantity })} /></>}
          <SelectField label={`Basis for charge ${index + 1}`} options={bases} value={row.basis} disabled={disabled}
            onValueChange={(value) => change(row.id, { basis: value === "stay" ? "stay" : "night" })} />
          {!requiredRoom && <Button type="button" leadingIcon="trash" size="sm" variant="tertiary" disabled={disabled}
            aria-label={`Remove supplier charge ${index + 1}`} onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}>Remove charge</Button>}
        </FormGrid>}
      </div>);
  }
  return <section className="q-costing-charge-list" data-compact={compact || undefined}
    data-charge-details={chargeDetail || undefined} aria-label="Calculate stay supplier cost">
    {chargeDetail && <Button type="button" size="sm" variant="tertiary" leadingIcon="arrow-left"
      onClick={() => setEditing("")}>Back to charge rates</Button>}
    {showRooming && <CostingRooming p={p} service={service} />}
    {baseRows.length > 0 && <div className={worksheetRooms ? "costing-room-charge-grid" : "q-costing-room-quote"}>
      {worksheetRooms ? <div className="costing-room-charge-columns"><strong>Room or charge</strong><strong>Travellers</strong><strong>Supplier rate</strong></div>
        : !compact && <div className="q-costing-room-quote-head"><strong>Rooms and charges</strong><span>Quoted rate</span></div>}
      {baseRows}
    </div>}
    {worksheetRooms && worksheetRooms.length > (matched?.size ?? 0) && <RoomRatesWorksheet
      rooms={worksheetRooms.filter(({ id }) => !matched?.has(id))} charges={[]} currency={currency} allIn={false} />}
    {extrasRows.length > 0 && (directRates ? <section className="costing-room-charge-grid q-costing-extra-rates" aria-label="Extra beds and child rates">
      <h4 className="q-costing-extra-rates-heading">Extra beds and child rates</h4>
      {extrasRows}
    </section> : <details className="q-costing-disclosure q-costing-extra-rates" ref={extras}>
      <summary>Extra beds and child rates</summary>
      <p className="o-costing-muted">{r ? "Leave included extras blank. Enter 0 when the supplier quotes an extra at no charge."
        : "Enter a rate for each quoted extra, or leave it blank if included."}</p>
      {extrasRows}
    </details>)}
    {compact && !chargeDetail && pageCount > 1 && <Pagination aria-label="Supplier charge pages" page={activePage} pageCount={pageCount}
      onPageChange={(next) => { setPage(next); setEditing(""); setDismissedReview(review); }} />}
    {!chargeDetail && <div className="o-costing-form-actions">
      {rows.length === 0 && !!roomPlanOf(p, service)?.length && <Button type="button" size="sm" variant="secondary" disabled={disabled}
        onClick={() => onChange(stayChargeDraftsFromRooming(p, service))}>Add saved rooming</Button>}
      {mealSupplementLabel && !illustrative && <Button type="button" size="sm" variant={directRates ? "secondary" : "tertiary"} leadingIcon="plus" disabled={disabled}
        onClick={() => append({ ...blankCharge(`${mealSupplementLabel} supplement`), kind: "meal-supplement" })}>
        Add {mealSupplementLabel.toLowerCase()} supplement
      </Button>}
      <Button type="button" size="sm" variant={directRates ? "secondary" : "tertiary"} leadingIcon="plus" disabled={disabled}
        onClick={() => append(blankCharge(""), true)}>Add charge</Button>
    </div>}
    {!chargeDetail && <div className="q-costing-charge-total" aria-live="polite">
      <strong>{illustrative ? "Example supplier total" : directRates ? "Supplier total" : "Calculated supplier total"}</strong>
      {total === null ? <span>Pending rates</span> : <Money size="lg" value={total} currency={currency} />}
      {total !== null && mealSupplement !== null && <span className="q-costing-supplement-total">
        Includes meal supplements of <Money value={mealSupplement} currency={currency} />
      </span>}
    </div>}
  </section>;
}
