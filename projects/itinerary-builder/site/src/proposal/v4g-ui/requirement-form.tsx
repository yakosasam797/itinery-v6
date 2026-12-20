/**
 * V4 · G "Find a stay": the stay requirement form. Where and when (pre-filled from the itinerary), the meal
 * plan, and the rooms grouped by family with every occupant's bed, plus family and room requests.
 */
import {
  Button, ChoiceChips, FormGrid, FormSection, IconButton, QuantityField, SegmentedControl, SelectField, Switch, Tag, TextField,
} from "@paryatech/ui";
import type { ReactNode } from "react";
import type { OperationalProposal } from "../l-types";
import { DateText } from "@paryatech/ui";
import {
  bedChoices, categoryChoices, defaultBed, draftId, mealPlans, relabelRooms, requestKinds, roomSummary, stayDates,
  type FamilyDraft, type MealPlanCode, type OccupantBed, type RequestedRoom, type RoomOccupant, type SpecialRequest,
  type SpecialRequestKind, type StayRequirementDraft, type TravellerCategory,
} from "./requirement";

const hidden = (text: string) => <span className="g-hidden">{text}</span>;
const familyKinds = requestKinds.filter(({ scope }) => scope === "family");
const roomKinds = requestKinds.filter(({ scope }) => scope === "room");

export function StaySection({ proposal, draft, onChange, errors }: {
  proposal: OperationalProposal;
  draft: StayRequirementDraft;
  onChange: (patch: Partial<StayRequirementDraft>) => void;
  errors: { destination?: string };
}) {
  const { checkIn, checkOut, index } = stayDates(proposal, draft);
  const maxNights = Math.max(1, proposal.days.length - 1 - index);
  return <FormSection title="Stay" icon="map-pin" description="Pre-filled from the itinerary. Dates follow the check-in day and nights.">
    <FormGrid columns={2}>
      <TextField label="Destination" required value={draft.destination} error={errors.destination}
        onValueChange={(destination) => onChange({ destination })} leadingIcon="map-pin" />
      <SelectField label="Check-in day" value={draft.dayId}
        options={proposal.days.slice(0, -1).map((day, i) => ({ value: day.id, label: `Day ${i + 1} · ${day.location || "No place"}` }))}
        onValueChange={(dayId) => onChange({ dayId, nights: Math.min(draft.nights, Math.max(1, proposal.days.length - 1 - proposal.days.findIndex(({ id }) => id === dayId))) })} />
      <QuantityField label="Nights" value={draft.nights} min={1} max={maxNights} unit={{ one: "night", other: "nights" }}
        onValueChange={(nights) => onChange({ nights })}
        hint={<>Check-in <DateText value={checkIn} /> · check-out <DateText value={checkOut} /></>} />
      <div className="g-field-stack">
        <span className="g-field-label" id="g-meal-plan">Meal plan</span>
        <SegmentedControl aria-labelledby="g-meal-plan" value={draft.mealPlan}
          options={mealPlans.map(({ value, label }) => ({ value, label }))}
          onValueChange={(mealPlan) => onChange({ mealPlan: mealPlan as MealPlanCode })} />
        <span className="g-field-hint">{mealPlans.find(({ value }) => value === draft.mealPlan)?.description}</span>
      </div>
      <div className="g-span-full">
        <Switch checked={draft.sameHotel} onCheckedChange={(sameHotel) => onChange({ sameHotel })} label="Same hotel for all rooms"
          description={draft.sameHotel ? "Only hotels that can take every room are a full match." : "Rooms may be split across hotels."} />
      </div>
    </FormGrid>
  </FormSection>;
}

export function RoomsSection({ draft, onChange, showErrors }: {
  draft: StayRequirementDraft;
  onChange: (patch: Partial<StayRequirementDraft>) => void;
  showErrors: boolean;
}) {
  return <FormSection title="Rooms" icon="bed" description="Who sleeps in each room, and on which bed. Grouped by family.">
    <FamilyRooms draft={draft} onChange={onChange} showErrors={showErrors} />
  </FormSection>;
}

type RoomsDraft = Pick<StayRequirementDraft, "families" | "rooms">;

/**
 * The rooms by family, each occupant with type, age and bed. Shared by "Find a stay" and the rate card's
 * "Test this rate card" panel, so both describe a party the same way. `requests={false}` hides family and room
 * requests (they are never priced); `roomExtra` adds a control to each room's footer.
 */
export function FamilyRooms({ draft, onChange, showErrors, requests = true, roomExtra }: {
  draft: RoomsDraft;
  onChange: (patch: Partial<RoomsDraft>) => void;
  showErrors: boolean;
  requests?: boolean;
  roomExtra?: (room: RequestedRoom, name: string) => ReactNode;
}) {
  const setRooms = (rooms: RequestedRoom[]) => onChange({ rooms: relabelRooms(rooms) });
  const setRoom = (id: string, patch: Partial<RequestedRoom>) => setRooms(draft.rooms.map((room) => room.id === id ? { ...room, ...patch } : room));
  const setFamily = (id: string, patch: Partial<FamilyDraft>) => onChange({ families: draft.families.map((f) => f.id === id ? { ...f, ...patch } : f) });
  const addRoom = (familyId: string) => {
    const at = draft.rooms.map(({ familyId: f }) => f).lastIndexOf(familyId);
    const room: RequestedRoom = { id: draftId("room"), familyId, label: "", occupants: [{ category: "adult", bed: "own" }] };
    const rooms = [...draft.rooms];
    rooms.splice(at < 0 ? rooms.length : at + 1, 0, room);
    setRooms(rooms);
  };
  const removeFamily = (familyId: string) => onChange({
    families: draft.families.filter(({ id }) => id !== familyId),
    rooms: relabelRooms(draft.rooms.filter((room) => room.familyId !== familyId)),
  });
  return <div className="g-families">
      {draft.families.map((family) => {
        const rooms = draft.rooms.filter(({ familyId }) => familyId === family.id);
        const kinds = family.requests.map(({ kind }) => kind);
        return <section key={family.id} className="g-family" aria-labelledby={`g-family-${family.id}`}>
          <header className="g-family-head">
            <h3 id={`g-family-${family.id}`}>{family.name}</h3>
            <span className="g-muted">{rooms.length} {rooms.length === 1 ? "room" : "rooms"} · {rooms.reduce((n, r) => n + r.occupants.length, 0)} travellers</span>
          </header>
          {rooms.map((room) => <RoomCard key={room.id} room={room} family={family.name} showErrors={showErrors} requests={requests}
            extra={roomExtra?.(room, `${family.name} ${room.label.toLowerCase()}`)}
            onChange={(patch) => setRoom(room.id, patch)}
            onRemove={draft.rooms.length > 1 ? () => setRooms(draft.rooms.filter(({ id }) => id !== room.id)) : undefined} />)}
          <div className="g-family-foot">
            <Button size="sm" variant="tertiary" leadingIcon="plus" onClick={() => addRoom(family.id)}>Add room</Button>
            {!requests && draft.families.length > 1 && <Button size="sm" variant="ghost" leadingIcon="trash" onClick={() => removeFamily(family.id)}>Remove {family.name}</Button>}
          </div>
          {requests && <div className="g-family-requests">
            <span className="g-field-label" id={`g-family-req-${family.id}`}>Requests for {family.name}</span>
            <ChoiceChips aria-labelledby={`g-family-req-${family.id}`} value={kinds}
              options={familyKinds.map(({ value, label }) => ({ value, label }))}
              onValueChange={(next) => setFamily(family.id, {
                requests: next.map((kind) => family.requests.find((r) => r.kind === kind)
                  ?? { id: draftId("req"), kind: kind as SpecialRequestKind, roomIds: [], note: "", status: "requested" }),
              })} />
          </div>}
        </section>;
      })}
    </div>;
}

function RoomCard({ room, family, onChange, onRemove, showErrors, requests: showRequests, extra }: {
  room: RequestedRoom;
  family: string;
  requests: boolean;
  extra?: ReactNode;
  onChange: (patch: Partial<RequestedRoom>) => void;
  onRemove?: () => void;
  showErrors: boolean;
}) {
  const name = `${family} ${room.label.toLowerCase()}`;
  const setOccupant = (index: number, patch: Partial<RoomOccupant>) =>
    onChange({ occupants: room.occupants.map((o, i) => i === index ? { ...o, ...patch } : o) });
  const requests = room.specialRequests ?? [];
  const [request, setRequest] = [requests[0], (r?: SpecialRequest) => onChange({ specialRequests: r ? [r] : [] })];
  return <article className="g-room" aria-label={name}>
    <header className="g-room-head">
      <div><strong>{room.label}</strong><span className="g-muted">{roomSummary(room)}</span></div>
      {onRemove && <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${name}`} onClick={onRemove} />}
    </header>
    <div className="g-occupants" role="group" aria-label={`Occupants in ${name}`}>
      <div className="g-occupant g-occupant-head" aria-hidden="true"><span>Traveller</span><span>Age</span><span>Bed</span><span /></div>
      {room.occupants.map((o, i) => {
        const who = `${name} occupant ${i + 1}`;
        const ageError = showErrors && o.category !== "adult" && (o.age === undefined || !Number.isInteger(o.age)) ? "Enter an age." : undefined;
        return <div className="g-occupant" key={i}>
          <SelectField label={hidden(`${who} type`)} value={o.category} options={categoryChoices}
            onValueChange={(value) => {
              const category = value as TravellerCategory;
              const age = category === "adult" ? undefined : category === "infant" ? 1 : o.age;
              setOccupant(i, { category, age, bed: defaultBed(category, age) });
            }} />
          {o.category === "adult"
            ? <span className="g-muted g-occupant-age">18+</span>
            : <TextField label={hidden(`${who} age`)} type="number" inputMode="numeric" min={0} max={o.category === "infant" ? 1 : 17}
              value={o.age ?? ""} error={ageError} size="sm"
              onValueChange={(value) => setOccupant(i, { age: value === "" ? undefined : Number(value) })} />}
          <SelectField label={hidden(`${who} bed`)} value={o.bed}
            options={bedChoices.filter(({ value }) => o.category === "adult" ? value !== "cnb" : true).map(({ value, label }) => ({ value, label }))}
            onValueChange={(bed) => setOccupant(i, { bed: bed as OccupantBed })} />
          <IconButton icon="x" variant="ghost" size="sm" label={`Remove ${who}`} disabled={room.occupants.length === 1}
            onClick={() => onChange({ occupants: room.occupants.filter((_, j) => j !== i) })} />
        </div>;
      })}
      {showErrors && !room.occupants.length && <p className="g-error" role="alert">Add someone to this room.</p>}
    </div>
    <div className="g-room-foot">
      <Button size="xs" variant="ghost" leadingIcon="plus" disabled={room.occupants.length >= 6}
        onClick={() => onChange({ occupants: [...room.occupants, { category: "adult", bed: room.occupants.length >= 2 ? "extra-bed" : "own" }] })}>
        Add traveller
      </Button>
      {extra}
      {!showRequests ? null : request
        ? <span className="g-room-request">
          <SelectField label={hidden(`${name} request`)} value={request.kind}
            options={roomKinds.map(({ value, label }) => ({ value, label }))}
            onValueChange={(kind) => setRequest({ ...request, kind: kind as SpecialRequestKind })} />
          <TextField label={hidden(`${name} request detail`)} size="sm" placeholder="Detail, e.g. ground floor" value={request.note}
            onValueChange={(note) => setRequest({ ...request, note })} />
          <IconButton icon="x" variant="ghost" size="sm" label={`Remove ${name} request`} onClick={() => setRequest(undefined)} />
        </span>
        : <Button size="xs" variant="ghost" leadingIcon="message"
          onClick={() => setRequest({ id: draftId("req"), kind: "bed-config", roomIds: [room.id], note: "", status: "requested" })}>
          Add request
        </Button>}
    </div>
  </article>;
}

/** Requests shown as tags under the summary line. */
export function RequestTags({ draft }: { draft: StayRequirementDraft }) {
  const tags = [
    ...draft.families.flatMap((f) => f.requests.map((r) => `${f.name}: ${requestKinds.find(({ value }) => value === r.kind)?.label.toLowerCase()}`)),
    ...draft.rooms.flatMap((room) => (room.specialRequests ?? []).map((r) => {
      const family = draft.families.find(({ id }) => id === room.familyId)?.name;
      return `${family} ${room.label.toLowerCase()}: ${requestKinds.find(({ value }) => value === r.kind)?.label.toLowerCase()}${r.note ? " — " + r.note : ""}`;
    })),
  ];
  if (!tags.length) return null;
  return <span className="g-tags">{tags.map((tag) => <Tag key={tag} size="sm" icon="message">{tag}</Tag>)}</span>;
}
