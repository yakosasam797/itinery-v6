/**
 * V4 · M timeline items: one row grammar for every kind (TripAdvisor's trip timeline, in our tokens). A round teal
 * node on the day's line names the kind; beside it a plain row, no card (fix pass 1): the photo, the name, one meta
 * line and, for staff only, the booking status; the time at the right; ⋯ (edit, move, remove) on hover or focus. No prices
 * (designer 2026-11-28: prices live only in Costing).
 */
import { findItineraryStay } from "../v4q/catalogue";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Icon, IconButton, Menu, Tag, type IconName, type MenuItem } from "@paryatech/ui";
import { dateAt, type PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { dayDateLabel } from "../v4-itinerary";
import { isRouteFirst, isVariantAL, isVariantQ, isVariantR } from "../variant";
import { InlineDescription } from "../v4l/l-day-tabs";
import { editPlace, moveLine, removePlace, setBooking, setCustomerNote, setStaffNote } from "../v4l/l-day-model";
import { stayPhoto, stayStatus } from "../v4l/l-stay-card";
import { LineEdit, TimeEdit } from "./m-inline";
import { RatingDots } from "./m-rating.gap";
import type { MItem, MKind } from "./m-timeline-model";
import { editLabel, type EditTarget } from "./m-edit-model";
import { rowControlSelector } from "./m-detail-model";

const mealPlans: Record<string, string> = { EPAI: "Room only", CPAI: "Breakfast", MAPAI: "Breakfast and dinner", APAI: "All meals" };

export const kindIcon: Record<MKind, IconName> = {
  place: "map-pin", activity: "compass", stay: "bed", meal: "utensils", flight: "plane", transport: "car", note: "notes", "team-note": "lock",
};
const kindName: Record<MKind, string> = {
  place: "Place", activity: "Activity", stay: "Stay", meal: "Meal", flight: "Flight", transport: "Transport", note: "Note for the customer", "team-note": "Team note",
};

export interface ItemContext {
  p: OperationalProposal;
  /** The stored day (edits go here); the item itself comes from the option's view of it. */
  day: PlannerDay;
  dayIndex: number;
  disabled: boolean;
  onDay: (day: PlannerDay, event: string) => void;
  onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
  serviceMenu: (service: Service) => MenuItem[];
  onEditService: (service: Service) => void;
  /** Options marker for an item that differs between options. */
  optionMarker?: (service: Service) => ReactNode;
  pricingStatus?: (service: Service) => "Needs pricing" | "Costed" | undefined;
  modern?: boolean;
  quietItinerary?: boolean;
  editingStayId?: string;
  /** Designer 2026-11-28: "Edit <kind>" opens the item in the right-column panel to swap it or change its time. */
  onEditItem: (kind: MKind, target: EditTarget) => void;
  /** Designer 2026-11-28: a click on the row shows the item read-only in the right-column panel (pencil to edit). */
  onViewItem: (kind: MKind, target: EditTarget, photo?: string) => void;
}

/** Every row's ⋯ starts with "View details" (rows that have them) and "Edit <kind>", then the rest below a separator. */
function editFirst(ctx: ItemContext, kind: MKind, onSelect: () => void, rest: MenuItem[], onView?: () => void): MenuItem[] {
  const label = kind === "stay" && isRouteFirst() ? "Edit hotel" : editLabel[kind];
  return [...(onView ? [{ id: "view", label: "View details", icon: "eye" as const, onSelect: onView }] : []),
    { id: "edit", label, icon: "pencil", disabled: ctx.disabled, onSelect }, { type: "separator", id: "edit-group" }, ...rest];
}

/** A click on the row itself (photo, empty space, meta line) opens the detail view; its own controls keep their jobs. */
function rowClick(onView: () => void) {
  return (event: MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || window.getSelection()?.toString()) return;
    if ((event.target as HTMLElement).closest(rowControlSelector)) return;
    onView();
  };
}


/** An item on the day's line: the round node on the axis, then a plain row (no card) beside it. */
function Row({ kind, label, children, id, serviceId, icon = kindIcon[kind] }: {
  kind: MKind; label: string; children: ReactNode; id?: string; serviceId?: string; icon?: IconName;
}) {
  return <li className="mt-item" data-kind={kind} id={id} data-service-id={serviceId} tabIndex={serviceId ? -1 : undefined} aria-label={label}>
    <span className="mt-node" aria-hidden="true"><Icon name={icon} size="sm" /></span>
    {children}
  </li>;
}

/** The photo, or an empty slot of the same width (never a grey box with a second icon: the node already names the
 *  kind), so every row's name starts in one column (critic r2 #1–2). */
function Media({ src }: { src?: string }) {
  return src ? <span className="mt-media"><img src={src} alt="" loading="lazy" /></span> : <span className="mt-media" data-empty="" aria-hidden="true" />;
}

function More({ name, items, disabled, tooltip = true }: { name: string; items: MenuItem[]; disabled: boolean; tooltip?: boolean }) {
  return <span className="mt-more"><Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${name}`} disabled={disabled} tooltip={tooltip} />} items={items} /></span>;
}

/** Move earlier / later along the day's plan lines (notes stay last). */
function moveItems(ctx: ItemContext, lineId: string | undefined): MenuItem[] {
  if (!lineId) return [];
  const lines = (ctx.day.plan ?? []).filter(({ note }) => !note);
  const at = lines.findIndex(({ id }) => id === lineId);
  if (at < 0) return [];
  const event = `Edited Day ${ctx.dayIndex + 1}`;
  return [
    { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: ctx.disabled || at === 0, onSelect: () => ctx.onDay(moveLine(ctx.day, lineId, -1), event) },
    { id: "later", label: "Move later", icon: "arrow-down", disabled: ctx.disabled || at === lines.length - 1, onSelect: () => ctx.onDay(moveLine(ctx.day, lineId, 1), event) },
  ];
}

type PlaceField = "time" | "title" | "description";

/** A place to go: every part edits in place (time, name, the line under it). */
function PlaceItem({ item, ctx, photo }: { item: MItem; ctx: ItemContext; photo?: string }) {
  const line = ctx.day.plan?.find(({ id }) => id === item.lineId);
  const [editing, setEditing] = useState<PlaceField | null>(null);
  const row = useRef<HTMLDivElement>(null);
  if (!line) return null;
  const name = line.title || "Place";
  const routeFirst = isRouteFirst();
  const editItem = () => ctx.onEditItem("place", { lineId: line.id });
  const event = `Edited Day ${ctx.dayIndex + 1}`;
  const finish = (field: PlaceField, value?: string) => {
    setEditing(null);
    if (value !== undefined && value.trim() !== line[field]) ctx.onDay(editPlace(ctx.day, line.id, { [field]: value.trim() }), event);
    requestAnimationFrame(() => row.current?.querySelector<HTMLElement>(`[data-edit="${field}"]`)?.focus());
  };
  const remove = () => {
    ctx.onDay(removePlace(ctx.day, line.id), `Removed ${line.title || "a place"} from Day ${ctx.dayIndex + 1}`);
    window.setTimeout(() => document.querySelector<HTMLElement>(`#mt-day-${CSS.escape(ctx.day.id)} [data-add-trigger]`)?.focus(), 60);
  };
  const view = () => ctx.onViewItem("place", { lineId: line.id }, photo);
  return <Row kind="place" label={name} id={`lb-line-${line.id}`}>
    <div ref={row} className="mt-row" data-editing={editing ?? undefined} data-viewable="" onClick={editing ? undefined : rowClick(view)}>
      <Media src={photo} />
      <div className="mt-text">
          {editing === "title"
            ? <LineEdit value={line.title} label="Name of the place" placeholder="Name, e.g. Hawa Mahal" maxLength={80}
              onSave={(value) => value.trim() ? finish("title", value) : finish("title")} onCancel={() => finish("title")} />
            : <button type="button" className="lb-place-edit mt-name" data-edit="title" disabled={ctx.disabled} aria-label={`${name}. Rename`}
              onClick={routeFirst ? editItem : () => setEditing("title")}>{name}</button>}
        {editing === "description"
          ? <LineEdit value={line.description} label={`Line under ${name}`} placeholder="One line under the name" maxLength={160}
            onSave={(value) => finish("description", value)} onCancel={() => finish("description")} />
          : <button type="button" className="lb-place-edit mt-sub" data-edit="description" disabled={ctx.disabled} data-empty={!line.description || undefined}
            aria-label={line.description ? `${line.description}. Edit the line under ${name}` : `Add a line under ${name}`}
            onClick={routeFirst ? editItem : () => setEditing("description")}>{line.description || "Add a line under the name"}</button>}
        {routeFirst && !ctx.quietItinerary && <div className="mt-staff">{pricingTag("Needs pricing")}</div>}
      </div>
      <div className="mt-aside">
        <span className="mt-facts">
          {editing === "time"
            ? <TimeEdit value={line.time} label={`Time for ${name}`} onSave={(time) => finish("time", time)} onCancel={() => finish("time")} />
            : <button type="button" className="lb-place-edit mt-time" data-edit="time" disabled={ctx.disabled} data-empty={!line.time || undefined}
              aria-label={line.time ? `Time ${line.time} for ${name}. Edit` : `Add a time for ${name}`} onClick={routeFirst ? editItem : () => setEditing("time")}>{line.time || "Add time"}</button>}
        </span>
        <More name={name} disabled={ctx.disabled} items={editFirst(ctx, "place", editItem, [...moveItems(ctx, line.id),
          { id: "remove", label: `Remove from Day ${ctx.dayIndex + 1}`, icon: "trash", destructive: true, disabled: ctx.disabled, onSelect: remove }], view)} />
      </div>
    </div>
  </Row>;
}

function Time({ value }: { value?: string }) {
  return value ? <span className="mt-time">{value}</span> : null;
}

function bookingTag(booked: boolean, confirmation?: string) {
  if (isVariantQ()) return <Tag size="sm" icon={booked ? "check-circle" : "circle-dashed"}>{booked ? "Booked" : "Not booked"}</Tag>;
  return booked ? <Tag size="sm" icon="check-circle">{confirmation ? `Booked · ${confirmation}` : "Booked"}</Tag>
    : <Tag size="sm" icon="circle-dashed">Needs booking</Tag>;
}

function pricingTag(status?: "Needs pricing" | "Costed") {
  return status ? <Tag size="sm" icon={status === "Costed" ? "check-circle" : "wallet"}>{status}</Tag> : null;
}

/** An activity, meal, transfer or flight. */
function ServiceItem({ item, ctx, photo }: { item: MItem; ctx: ItemContext; photo?: string }) {
  const service = item.service!;
  const flight = item.kind === "flight";
  const bookable = !isVariantR() && (flight || isVariantQ());
  const booking = bookable ? ctx.p.lBookings?.[service.id] : undefined;

  const toggle: MenuItem[] = bookable ? [booking?.booked
    ? { id: "unbook", label: "Mark as not booked", icon: "circle-dashed", disabled: ctx.disabled, onSelect: () => ctx.onPatch(setBooking(ctx.p, service.id, { booked: false }), `Marked ${service.title} as not booked`) }
    : { id: "book", label: "Mark as booked", icon: "check-circle", disabled: ctx.disabled, onSelect: () => ctx.onPatch(setBooking(ctx.p, service.id, { booked: true }), `Marked ${service.title} as booked`) }] : [];
  const editItem = () => ctx.onEditItem(item.kind, { serviceId: service.id, lineId: item.lineId });
  const view = () => ctx.onViewItem(item.kind, { serviceId: service.id, lineId: item.lineId }, photo);
  const menu = editFirst(ctx, item.kind, editItem, [...toggle, ...moveItems(ctx, item.lineId), ...ctx.serviceMenu(service)], view);
  return <Row kind={item.kind} label={service.title} serviceId={service.id}>
    <div className="mt-row" data-viewable="" onClick={rowClick(view)}>
      <Media src={photo} />
      <div className="mt-text">
        <button type="button" className="lb-place-edit mt-name" aria-label={`${service.title}. View details`}
          onClick={view}>{service.title}</button>
        <p className="mt-meta"><span title={service.description || undefined}>{service.description || kindName[item.kind]}</span></p>
        {service.vendorName && <p className="mt-supplier">{service.vendorName}</p>}
        {!ctx.quietItinerary && <div className="mt-staff">
          {booking ? bookingTag(booking.booked, booking.confirmation) : bookable ? bookingTag(false) : null}
          {pricingTag(ctx.pricingStatus?.(service))}
          {ctx.optionMarker?.(service)}
        </div>}
      </div>
      <div className="mt-aside">
        <span className="mt-facts">
          {service.time ? <Time value={service.time} />
            : <button type="button" className="lb-place-edit mt-time" data-empty="" disabled={ctx.disabled}
              aria-label={`Add a time for ${service.title}`} onClick={editItem}>Add time</button>}
        </span>
        <More name={service.title} disabled={ctx.disabled} items={menu} />
      </div>
    </div>
  </Row>;
}

/** Tonight's stay: the hotel as staff recognise it, its rating and class, the night, one booking status. */
function StayItem({ item, ctx, photo, showStayDates }: { item: MItem; ctx: ItemContext; photo?: string; showStayDates?: boolean }) {
  const service = item.service!;
  const { night, nights, checkIn } = item.stay!;
  const checkInDate = showStayDates ? dateAt(ctx.p.start, checkIn) : undefined;
  const checkOutDate = showStayDates ? dateAt(ctx.p.start, checkIn + nights) : undefined;
  const listed = findItineraryStay(service.title);
  const booking = ctx.p.lBookings?.[service.id];
  const status = stayStatus(booking);
  const room = service.customerStay?.roomType;
  const plan = service.customerStay?.mealPlan;
  const facts = [`Night ${night} of ${nights}`, !checkInDate && checkIn !== ctx.dayIndex ? `from Day ${checkIn + 1}` : "", room, plan ? mealPlans[plan] ?? plan : ""].filter(Boolean).join(" · ");
  const klass = listed ? `${listed.stars}-star ${listed.kind.toLowerCase()}` : "";
  const editStay = () => ctx.onEditItem("stay", { serviceId: service.id });
  const view = () => ctx.onViewItem("stay", { serviceId: service.id }, photo);
  const showBooking = !isVariantR();
  const bookingActions: MenuItem[] = showBooking ? [
    status.booked
      ? { id: "unbook", label: "Mark as not booked", icon: "circle-dashed", disabled: ctx.disabled, onSelect: () => ctx.onPatch(setBooking(ctx.p, service.id, { ...booking, booked: false }), `Marked ${service.title} as not booked`) }
      : { id: "book", label: "Mark as booked", icon: "check-circle", disabled: ctx.disabled, onSelect: () => ctx.onPatch(setBooking(ctx.p, service.id, { ...booking, booked: true }), `Marked ${service.title} as booked`) },
  ] : [];
  const menu = editFirst(ctx, "stay", editStay, [...bookingActions, ...ctx.serviceMenu(service)], view);
  const label = isVariantQ() ? status.booked ? "Booked" : "Not booked" : status.label;
  return <Row kind="stay" label={showBooking ? `${service.title}, ${label}` : service.title} serviceId={service.id}>
    <div className="mt-row" data-viewable="" onClick={rowClick(view)}>
      <Media src={photo} />
      <div className="mt-text">
        <button type="button" className="lb-place-edit mt-name" aria-label={`${service.title}. View details`}
          onClick={view}>{service.title}</button>
        {(!!listed?.rating || klass) && <p className="mt-meta mt-meta-rating">
          {!!listed?.rating && <RatingDots rating={listed.rating} reviews={listed.reviews} />}
          {klass && <span>{klass}</span>}
        </p>}
        {checkInDate && checkOutDate && <dl className="journey-rail-stay-dates">
          <div>
            <dt>Check-in</dt>
            <dd><time dateTime={checkInDate}>{dayDateLabel(checkInDate)}</time></dd>
          </div>
          <div>
            <dt>Check-out</dt>
            <dd><time dateTime={checkOutDate}>{dayDateLabel(checkOutDate)}</time></dd>
          </div>
        </dl>}
        <p className="mt-sub-line">{facts}</p>
        {!ctx.quietItinerary && <div className="mt-staff">{showBooking && bookingTag(status.booked, booking?.confirmation)}{pricingTag(ctx.pricingStatus?.(service))}{ctx.optionMarker?.(service)}</div>}
      </div>
      <div className="mt-aside"><More name={service.title} disabled={ctx.disabled} items={menu} tooltip={ctx.editingStayId !== service.id} /></div>
    </div>
  </Row>;
}

/** The note for the customer (end of the day plan) or the team note (never shown to the customer). */
function NoteItem({ item, ctx }: { item: MItem; ctx: ItemContext }) {
  const team = item.kind === "team-note";
  const save = (value: string) => team
    ? ctx.onPatch(setStaffNote(ctx.p, ctx.day.id, value), `Edited the team note on Day ${ctx.dayIndex + 1}`)
    : ctx.onDay(setCustomerNote(ctx.day, value), `Edited the note on Day ${ctx.dayIndex + 1}`);
  const rowId = `mt-${team ? "team" : "note"}-${ctx.day.id}`;
  // "Edit note" opens the note's own in-place editor (once the menu has handed focus back).
  const editNote = () => window.setTimeout(() => document.querySelector<HTMLButtonElement>(`#${CSS.escape(rowId)} .lb-intro-button`)?.click(), 0);
  return <Row kind={item.kind} label={kindName[item.kind]} id={rowId}>
    <div className="mt-row mt-note" data-compact="">
      <Media />
      <div className="mt-text">
        <p className="mt-meta"><span>{kindName[item.kind]}</span>{team && <Tag size="sm" icon="lock">Never shown to the customer</Tag>}</p>
        <InlineDescription value={item.text ?? ""} placeholder={team ? "e.g. Driver to wait at gate 2" : "e.g. Temples ask for covered shoulders and knees."}
          disabled={ctx.disabled} onSave={save} name={kindName[item.kind]} maxLength={team ? 1000 : 300} />
      </div>
      <div className="mt-aside"><More name={kindName[item.kind]} disabled={ctx.disabled} items={editFirst(ctx, item.kind, editNote,
        [{ id: "remove", label: "Remove note", icon: "trash", destructive: true, disabled: ctx.disabled, onSelect: () => save("") }])} /></div>
    </div>
  </Row>;
}

export function TimelineItem({ item, ctx, photo, showStayDates }: { item: MItem; ctx: ItemContext; photo?: string; showStayDates?: boolean }) {
  if (item.kind === "place" && !item.service) return <PlaceItem item={item} ctx={ctx} photo={photo} />;
  if (item.kind === "stay") return <StayItem item={item} ctx={ctx} photo={photo} showStayDates={showStayDates} />;
  if (item.kind === "note" || item.kind === "team-note") return <NoteItem item={item} ctx={ctx} />;
  if (isVariantAL() && item.service?.type === "Extra") {
    const service = item.service;
    return <Row kind={item.kind} label={service.title} serviceId={service.id} icon="ticket">
      <div className="mt-row">
        <Media src={photo} />
        <div className="mt-text">
          <span className="mt-name">{service.title}</span>
          <p className="mt-meta"><span>{service.description || "Supplement"}</span>
            {service.optional && <Tag size="sm">Optional</Tag>}
          </p>
        </div>
        {(service.time || ctx.modern) && <div className="mt-aside">
          {service.time && <Time value={service.time} />}
          {ctx.modern && <More name={service.title} disabled={ctx.disabled} items={[
            { id: "edit", label: "Edit supplement", icon: "pencil",
              onSelect: () => ctx.onEditItem(item.kind, { serviceId: service.id }) },
          ]} />}
        </div>}
      </div>
    </Row>;
  }
  return <ServiceItem item={item} ctx={ctx} photo={photo} />;
}
