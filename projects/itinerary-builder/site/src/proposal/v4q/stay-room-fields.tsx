import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, Combobox, FormGrid, Icon, IconButton, MultiSelect, Pagination, SelectField, TextField } from "@paryatech/ui";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal, Traveller } from "../l-types";
import { uid } from "../model";
import { isVariantR } from "../variant";
import { familiesOf, familyIdOf } from "../v4b/families-model";
import { travellerLabels } from "../v4e/traveller-labels";
import type { OccupantBed } from "../v4g";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { describeRoomOccupants, minorsOnlyRoom, minorsOnlyRoomNote, stayRoomLabels } from "../v4r/rooming";
import { bedForRoomGuest, hotelRoomGroups, moveHotelRoomGuests, roomOccupancyLabel } from "./rooming";
import "./stay-room-fields.css";

const ownBed = { value: "own", label: "Own bed" };
const extraBed = { value: "extra-bed", label: "Extra bed" };
const adultBeds = [ownBed, extraBed];
const childBeds = [ownBed, extraBed, { value: "cnb", label: "Shares an existing bed" }];
const infantBeds = [ownBed, { value: "shares", label: "Shares an existing bed" }];

function bedChoices(guest: Traveller) {
  if (guest.category === "Adult") return adultBeds;
  if (guest.category === "Child") return childBeds;
  return isVariantR() ? [{ value: "own", label: "Cot requested" }, infantBeds[1]] : infantBeds;
}

export function QStayRoomFields({ p, rooms, unavailable, roomTypes, onChange, catalogueOnly, showBeddingOnDemand = false, visibleRoomId, onRoomAdded, inlineFields = false, initialRoomId, roomRateValue, directRooms = false, disabled, otherHotelNames }: {
  p: OperationalProposal;
  rooms: StayRoomChoice[];
  unavailable: ReadonlySet<string>;
  roomTypes: readonly string[];
  catalogueOnly?: boolean;
  onChange: (rooms: StayRoomChoice[]) => void;
  showBeddingOnDemand?: boolean;
  visibleRoomId?: string;
  onRoomAdded?: (id: string) => void;
  inlineFields?: boolean;
  initialRoomId?: string;
  roomRateValue?: (roomId: string) => ReactNode;
  directRooms?: boolean;
  disabled?: boolean;
  otherHotelNames?: readonly string[];
}) {
  const [openId, setOpenId] = useState(initialRoomId);
  const [beddingOpen, setBeddingOpen] = useState(false);
  const [directBeddingId, setDirectBeddingId] = useState<string>();
  const [beddingPage, setBeddingPage] = useState(1);
  const addRoom = useRef<HTMLButtonElement>(null);
  const beddingTrigger = useRef<HTMLButtonElement>(null);
  const beddingBack = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (visibleRoomId && beddingOpen) beddingBack.current?.focus();
  }, [visibleRoomId, beddingOpen]);
  const controlId = useId();
  const travellers = p.l?.travellers ?? [];
  const labels = travellerLabels(travellers, (guest) => familyIdOf(p, guest));
  const families = familiesOf(p);
  const groups = hotelRoomGroups(p, rooms).filter(({ ids }) => !visibleRoomId || ids.includes(visibleRoomId));
  const stableLabels = isVariantR() ? stayRoomLabels(p, rooms) : undefined;
  const roomOccupants = stableLabels ? new Map(stayInquiryRooms(p, rooms).map(({ id, occupants }) => [id, occupants])) : undefined;
  const labelOf = (id: string) => labels.get(id) ?? "Traveller";
  const update = (id: string, patch: Partial<StayRoomChoice>) =>
    onChange(rooms.map((room) => room.id === id ? { ...room, ...patch } : room));

  return <div className="q-stay-room-fields" data-direct-rooms={directRooms || undefined}>
    {unavailable.size > 0 && <p className="q-stay-room-help">
      {`${unavailable.size} ${unavailable.size === 1 ? "traveller is" : "travellers are"} assigned to ${otherHotelNames?.join(", ") || "another hotel"} on these dates.`}
    </p>}
    {!directRooms && !rooms.length && <p className="q-stay-room-help">Add a room to assign travellers to this hotel.</p>}
    {groups.flatMap((group) => [
      families.length > 1 && <h4 key={`group-${group.key}`} id={`${controlId}-group-${group.key}`} className="q-stay-room-group-title">{group.name}</h4>,
      ...group.ids.filter((id) => !visibleRoomId || id === visibleRoomId).map((roomId) => {
        const index = rooms.findIndex(({ id }) => id === roomId);
        const room = rooms[index];
        const guests = travellers.filter(({ id }) => room.travellerIds.includes(id));
        const roomLabel = stableLabels?.get(room.id) ?? `Room ${index + 1}`;
        const detailsId = `${controlId}-room-${index}`;
        const label = room.roomTypeName?.trim() || "Choose room type";
        const occupants = roomOccupants?.get(room.id);
        const summary = (occupants ? describeRoomOccupants(occupants) : roomOccupancyLabel(guests)) || "Assign travellers";
        const needsGuardianReview = occupants && minorsOnlyRoom(occupants);
        const extraBeds = guests.filter((guest) => bedForRoomGuest(room, guest) === "extra-bed").length;
        const choices = [...new Set([...roomTypes, ...(room.roomTypeName ? [room.roomTypeName] : [])])];
        const options = travellers.filter(({ id }) => room.travellerIds.includes(id) || !unavailable.has(id)).map((guest) => {
          const familyId = familyIdOf(p, guest);
          const family = families.length > 1 ? families.find(({ id }) => id === familyId)?.name : undefined;
          const label = labelOf(guest.id);
          return directRooms
            ? { value: guest.id, label, group: family, selectedLabel: family && familyId === group.key ? label : undefined }
            : { value: guest.id, label, description: family };
        });
        const expanded = directRooms || openId === room.id;
        const bedsOpen = directRooms ? directBeddingId === room.id : beddingOpen;
        const beddingStep = !directRooms && Boolean(visibleRoomId) && expanded && beddingOpen;
        const guestsPerPage = 2;
        const guestPageCount = Math.ceil(guests.length / guestsPerPage);
        const guestPage = Math.max(1, Math.min(beddingPage, guestPageCount));
        const beddingGuests = beddingStep ? guests.slice((guestPage - 1) * guestsPerPage, guestPage * guestsPerPage) : guests;
        const selectRoomType = (name: string) => update(room.id, { roomTypeName: name.trim(), roomTypeId: undefined });
        const roomFields = expanded && !beddingStep && <>
          {catalogueOnly ? <SelectField label="Room type" disabled={disabled || !roomTypes.length} value={room.roomTypeName ?? ""}
            options={choices.map((value) => ({ value, label: value, disabled: !roomTypes.includes(value) }))}
            onValueChange={selectRoomType} placeholder={roomTypes.length ? "Choose room type" : "No room types listed"} />
            : choices.length ? <Combobox label="Room type" disabled={disabled} value={room.roomTypeName ?? ""}
            options={choices.map((value) => ({ value, label: value }))}
            onValueChange={selectRoomType} onCreate={selectRoomType} createLabel="Use room type"
            placeholder="Choose room type" searchPlaceholder="Search or enter room type" />
            : <TextField label="Room type" disabled={disabled} value={room.roomTypeName ?? ""}
              placeholder="e.g. Deluxe Room" onValueChange={(roomTypeName) => update(room.id, { roomTypeName, roomTypeId: undefined })} />}
          <MultiSelect label="Travellers" disabled={disabled} value={room.travellerIds} options={options} max={2}
            placeholder="Choose travellers" hint={directRooms ? undefined : "Choosing someone already at this hotel moves them into this room."}
            onValueChange={(ids) => onChange(moveHotelRoomGuests(p, rooms, room.id, ids))} />
        </>;
        const savedRate = roomRateValue?.(room.id);
        const beddingButton = guests.length > 0 && showBeddingOnDemand && <Button ref={directRooms ? undefined : beddingTrigger} size="sm" variant="secondary"
          trailingIcon={bedsOpen ? "chevron-up" : "chevron-down"} aria-expanded={bedsOpen}
          aria-controls={bedsOpen ? `${detailsId}-beds` : undefined} onClick={() => {
            if (directRooms) {
              setDirectBeddingId(bedsOpen ? undefined : room.id);
              return;
            }
            setBeddingPage(1);
            setBeddingOpen(!beddingOpen);
          }}>
          {inlineFields ? "Bedding options" : "Bedding"}
        </Button>;
        const removeRoom = () => {
          setOpenId(undefined);
          if (directRooms && bedsOpen) setDirectBeddingId(undefined);
          onChange(rooms.filter(({ id }) => id !== room.id));
          addRoom.current?.focus();
        };
        const beddingFields = guests.length > 0 && (!showBeddingOnDemand || bedsOpen) && <div id={`${detailsId}-beds`}
          className={directRooms ? "q-stay-room-beds q-stay-room-direct-beds" : "q-stay-room-beds"} role="group" aria-label="Beds">
          {beddingGuests.map((guest) => {
            const choices = bedChoices(guest);
            const bed = bedForRoomGuest(room, guest);
            const chosen = choices.some(({ value }) => value === bed) ? bed : guest.category === "Infant" ? "shares" : "cnb";
            const guestLabel = labelOf(guest.id);
            const duplicate = directRooms && group.key === "shared" && guests.some(({ id }) => id !== guest.id && labelOf(id) === guestLabel);
            const family = duplicate ? options.find(({ value }) => value === guest.id)?.group : undefined;
            const bedLabel = family ? `${guestLabel} bed · ${family}` : `${guestLabel} bed`;
            return <SelectField key={guest.id} label={bedLabel} disabled={disabled}
              value={chosen} options={choices}
              onValueChange={(value) => update(room.id, {
                beds: { ...room.beds, [guest.id]: value as OccupantBed },
                ...(guest.category === "Child" && {
                  childBeds: { ...room.childBeds, [guest.id]: value === "own" || value === "extra-bed" ? "With bed" : "Without bed" },
                }),
              })} />;
          })}
          {beddingStep && guestPageCount > 1 && <Pagination aria-label="Bedding for travellers" page={guestPage}
            pageCount={guestPageCount} onPageChange={setBeddingPage} />}
        </div>;
        const removeRoomLabel = `Remove ${roomLabel.toLowerCase()}`;
        if (directRooms) return <div className="q-stay-room q-stay-room-direct" key={room.id} role="group"
          aria-labelledby={`${detailsId}-heading`} aria-describedby={families.length > 1 ? `${controlId}-group-${group.key}` : undefined}>
          <div className="q-stay-room-direct-row" id={detailsId}>
            <div className="q-stay-room-heading">
              <strong id={`${detailsId}-heading`}>{roomLabel}</strong>
              {savedRate != null && <span className="q-stay-room-rate">{savedRate}</span>}
            </div>
            {roomFields}
            <div className="q-stay-room-direct-actions">
              {beddingButton}
              <IconButton icon="trash" label={removeRoomLabel} disabled={disabled} variant="ghost" size="md" onClick={removeRoom} />
            </div>
          </div>
          {needsGuardianReview && <p className="q-stay-room-help">Confirm the hotel’s policy and guardian arrangements for minors.</p>}
          {beddingFields}
        </div>;
        return <div className="q-stay-room" key={room.id}>
          {!beddingStep && <button type="button" className="q-stay-room-toggle" aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined} onClick={() => {
              setOpenId(expanded ? undefined : room.id);
              setBeddingOpen(false);
            }}>
            <span className="q-stay-room-toggle-copy">
              <strong>{roomLabel} · {label}</strong>
              <span>{summary}{!occupants && extraBeds > 0 && ` · ${extraBeds} extra ${extraBeds === 1 ? "bed" : "beds"}`}</span>
              {needsGuardianReview && !expanded && <span>Hotel confirmation needed</span>}
            </span>
            {savedRate != null && <span className="q-stay-room-rate">{savedRate}</span>}
            <Icon aria-hidden="true" name={expanded ? "chevron-up" : "chevron-down"} size="sm" />
          </button>}
          {expanded && <div id={detailsId} className="q-stay-room-editor">
            {beddingStep ? <Button ref={beddingBack} type="button" size="sm" variant="tertiary" leadingIcon="arrow-left"
              onClick={() => {
                setBeddingOpen(false);
                requestAnimationFrame(() => beddingTrigger.current?.focus());
              }}>Back to room details</Button> : <>
            {needsGuardianReview && <p className="q-stay-room-help">{minorsOnlyRoomNote}</p>}
            {inlineFields ? <FormGrid columns={2}>{roomFields}</FormGrid> : roomFields}
            {beddingButton}
            </>}
            {beddingFields}
            {!beddingStep && guests.some(({ category, age }) => category === "Child" && age >= 12) && <p className="q-stay-room-help">
              The hotel may price older children at the adult rate. Review its age bands in Costing.
            </p>}
            {!beddingStep && <Button size="sm" variant="ghost" leadingIcon="trash" disabled={disabled} onClick={removeRoom}>{removeRoomLabel}</Button>}
          </div>}
        </div>;
      }),
    ])}
    <Button ref={addRoom} variant="secondary" size="sm" leadingIcon="plus" disabled={disabled} onClick={() => {
      const id = uid();
      onChange([...rooms, { id, travellerIds: [] }]);
      onRoomAdded?.(id);
      setOpenId(id);
      setBeddingOpen(false);
      requestAnimationFrame(() => document.getElementById(`${controlId}-room-${rooms.length}`)?.querySelector<HTMLElement>("input, button")?.focus());
    }}>Add room</Button>
  </div>;
}
