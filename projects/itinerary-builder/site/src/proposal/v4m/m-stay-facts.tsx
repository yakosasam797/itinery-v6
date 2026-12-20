/**
 * V4 · M stay facts (designer feedback 2026-11-28), shared by the stay step and the stay's detail view: the hotel big
 * (a wide photo, then its area, name, rating, class and city), Contact hotel (J's Call / WhatsApp / Email / Copy
 * enquiry, staff only) and the proposal's Requirement as quiet label–value lines — what staff read while they phone
 * the hotel.
 */
import { useId, useMemo, type ReactNode } from "react";
import { Icon } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { MealPlanCode } from "../v4g";
import { stayDates } from "../v4g-ui/requirement";
import { roomsDraft } from "../v4j/add-hotel";
import type { Enquiry } from "../v4j/enquiry";
import { HotelContactButton } from "../v4j/hotel-contact";
import { applyLParty, lPartyFromProposal, planRooms } from "../v4l/l-travellers-model";
import { stayHotel, type LStay } from "../v4l/stays";
import { StayRoomList } from "../v4s/stay-room-list";
import { isVariantS } from "../variant";
import { RatingDots } from "./m-rating.gap";
import { stayRequirement, type StayAsk } from "./m-requirement";
import { stayContact } from "./m-stay-contacts";

/** The picked hotel, big: the photo across the panel, then what staff recognise it by. */
export function StayHero({ stay, controls, children }: { stay: LStay; controls?: ReactNode; children?: ReactNode }) {
  const klass = stay.stars ? `${stay.stars}-star ${stay.kind.toLowerCase()}` : stay.kind;
  const facts = <div className="ms-hero-text">
    {stay.area && <span className="ms-hero-area">{stay.area}</span>}
    <h3 className="ms-hero-name">{stay.name}</h3>
    {stay.custom && <span className="ms-hero-new">Added by you</span>}
    {!stay.custom && stay.rating > 0 && <RatingDots rating={stay.rating} reviews={stay.reviews} />}
    <p className="ms-hero-facts">
      <span><Icon name="bed" size="xs" />{klass}</span>
      {stay.city && <span><Icon name="map-pin" size="xs" />{stay.city}</span>}
    </p>
  </div>;
  return <div className="ms-hero">
    <span className="ms-hero-photo">{stay.image ? <img src={stay.image} alt="" /> : <Icon name="bed" size="lg" />}</span>
    {controls ? <div className="q-stay-heading">{facts}{controls}</div> : facts}
    {children}
  </div>;
}

/** "Contact hotel": the enquiry carries the hotel, this stay's dates, the rooms by occupancy and the meal plan only. */
export function StayContact({ p, stay, ask }: { p: OperationalProposal; stay: LStay; ask: StayAsk }) {
  const enquiry = useMemo<Enquiry>(() => {
    const party = lPartyFromProposal(p);
    const priced = party.roomsPlanned ? p : applyLParty(p, planRooms(party));
    const meal = (ask.mealPlan ?? "CPAI") as MealPlanCode;
    const draft = roomsDraft(priced, { hotel: stayHotel(stay), dayId: ask.dayId, nights: ask.nights, mealPlan: meal });
    const { checkIn, checkOut } = stayDates(priced, draft);
    return { hotel: stay.name, checkIn, checkOut, nights: ask.nights, rooms: ask.rooms ?? draft.rooms,
      roomType: ask.rooms ? undefined : ask.roomTypeName?.trim() || undefined,
      roomTypes: ask.compactRooms ? ask.rooms?.map(({ label }, index) => label !== `Room ${index + 1}` ? label : undefined) : undefined,
      roomNumbers: ask.roomLabels && ask.rooms?.map(({ id }, index) => ask.roomLabels?.get(id) ?? `Room ${index + 1}`),
      mealPlan: meal, from: p.operations?.owner };
  }, [p, stay, ask.dayId, ask.nights, ask.mealPlan, ask.roomTypeName, ask.rooms, ask.compactRooms, ask.roomLabels]);
  return <HotelContactButton hotelName={stay.name} contact={stayContact(stay)} enquiry={enquiry} size="sm" variant="secondary" triggerLabel="Contact hotel"
    disabled={Boolean(ask.roomLabels && !ask.rooms?.some(({ occupants }) => occupants.length > 0))} />;
}

/** The proposal's requirement for this stay, as a plain definition list (no boxes in boxes). */
export function RequirementList({ p, ask, title = "Requirement" }: { p: OperationalProposal; ask: StayAsk; title?: string }) {
  const titleId = useId();
  const roomList = isVariantS() && ask.roomLabels && !!ask.rooms?.length
    ? <StayRoomList proposal={p} roomLabels={ask.roomLabels} rooms={ask.rooms} />
    : null;
  const lines = stayRequirement(p, ask, !roomList);
  return <section className="ms-req" aria-labelledby={titleId}>
    <h3 className="ms-req-title" id={titleId}>{title}<span className="ms-req-hint">{ask.compactRooms ? "Staff only" : "From the proposal · staff only"}</span></h3>
    <dl className="ms-req-list">
      {lines.map((line) => <div key={line.label} className="ms-req-line">
        <dt>{line.label}</dt>
        <dd>{line.value}{line.more?.map((more) => <span key={more} className="ms-req-more">{more}</span>)}</dd>
      </div>)}
    </dl>
    {roomList}
  </section>;
}
