/**
 * V4 · K travellers editor: rooms, each with an Adults stepper (12 years and over) and a Children stepper (up to 11),
 * and one row of age chips 0–11 per child. Plain travellers by default; "Split into families" groups the rooms under
 * family names. No beds or room assignment here (Add hotel decides beds from the rate card). Used by the K New
 * proposal page and by Edit trip details in K.
 */
import { useId } from "react";
import { Button, ChoiceChips, Icon, IconButton, Menu, QuantityField, TextField } from "@paryatech/ui";
import {
  addFamily, addRoom, backToOneGroup, childAges, isSplit, MAX_ADULTS_PER_ROOM, MAX_CHILDREN_PER_ROOM, MAX_ROOMS, minAdults, moveRoom,
  partySummary, removeFamily, removeRoom, renameFamily, replaceRoom, roomLine, roomsOfFamily, setAdults, setChildAge, setChildren,
  splitIntoFamilies, type KParty, type KRoom, type PartyErrors,
} from "./travellers-model";
import "./k-travellers.css";

const ageOptions = childAges.map((age) => ({ value: String(age), label: String(age) }));

export function TravellersEditor({ party, customer, errors, onChange }: {
  party: KParty;
  /** Names the first family when staff split the party. */
  customer: string;
  errors: PartyErrors;
  onChange: (party: KParty) => void;
}) {
  const id = useId();
  const split = isSplit(party);
  let roomNumber = 0;
  const card = (room: KRoom) => {
    roomNumber += 1;
    const removable = party.rooms.length > 1;
    const others = split ? party.families.filter(({ id }) => id !== room.familyId) : [];
    return <RoomCard key={room.id} room={room} n={roomNumber} errors={errors}
      moveTo={others.map((family) => ({ id: family.id, name: family.name.trim() || `Family ${party.families.indexOf(family) + 1}` }))}
      onMove={(familyId) => onChange(moveRoom(party, room.id, familyId))}
      onChange={(next) => onChange(replaceRoom(party, next))}
      onRemove={removable ? () => onChange(removeRoom(party, room.id)) : undefined} />;
  };
  return <div className="k-travellers" role="group" aria-labelledby={`${id}-label`}>
    <div className="k-travellers-head">
      <span className="k-label" id={`${id}-label`}>Travellers</span>
      <span className="k-summary" aria-live="polite"><Icon name="users" size="sm" />{partySummary(party)}</span>
      <span className="k-travellers-switch">
        {split
          ? <Button size="sm" variant="ghost" leadingIcon="users" onClick={() => onChange(backToOneGroup(party))}>Back to one group</Button>
          : <Button size="sm" variant="ghost" leadingIcon="users" onClick={() => onChange(splitIntoFamilies(party, customer))}>Split into families</Button>}
      </span>
    </div>
    {errors.party && <p className="k-error" role="alert" data-k-error tabIndex={-1}>{errors.party}</p>}

    {split ? <>
      {party.families.map((family, i) => {
        const rooms = roomsOfFamily(party, family.id);
        return <section key={family.id} className="k-family" aria-label={family.name.trim() || `Family ${i + 1}`}>
          <header className="k-family-head">
            <TextField label="Family name" value={family.name} placeholder={`Family ${i + 1}`} error={errors[`family.${family.id}`]}
              onValueChange={(name) => onChange(renameFamily(party, family.id, name))} />
            <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${family.name.trim() || `family ${i + 1}`}${rooms.length ? `; its rooms move to ${(party.families.find(({ id }) => id !== family.id)?.name.trim()) || "the first family"}` : ""}`}
              onClick={() => onChange(removeFamily(party, family.id))} />
          </header>
          {rooms.length ? <div className="k-rooms">{rooms.map(card)}</div>
            : <p className="k-empty">No rooms yet. Add a room, or move one here from another family.</p>}
          <div>
            <Button size="sm" variant="ghost" leadingIcon="plus" disabled={party.rooms.length >= MAX_ROOMS}
              onClick={() => onChange(addRoom(party, family.id))}>Add room</Button>
          </div>
        </section>;
      })}
      <div>
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={party.rooms.length >= MAX_ROOMS}
          onClick={() => onChange(addFamily(party))}>Add family</Button>
      </div>
    </> : <>
      <div className="k-rooms">{party.rooms.map(card)}</div>
      <div>
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={party.rooms.length >= MAX_ROOMS}
          onClick={() => onChange(addRoom(party))}>Add room</Button>
      </div>
    </>}
  </div>;
}

export function RoomCard({ room, n, errors, moveTo, onMove, onChange, onRemove, minorAges }: {
  room: KRoom;
  n: number;
  errors: PartyErrors;
  /** Other families this room can move to (split only). */
  moveTo: { id: string; name: string }[];
  onMove: (familyId: string) => void;
  onChange: (room: KRoom) => void;
  onRemove?: () => void;
  minorAges?: boolean;
}) {
  const id = useId();
  const name = `Room ${n}`;
  return <article className="k-room" aria-labelledby={`${id}-name`}>
    <header className="k-room-head">
      <span className="k-room-name" id={`${id}-name`}><Icon name="bed" size="sm" />{name}</span>
      <span className="k-room-line">{roomLine(room)}</span>
      <span className="k-room-actions">
        {moveTo.length > 0 && <Menu aria-label={`Move ${name.toLowerCase()} to another family`}
          trigger={<Button size="sm" variant="ghost" trailingIcon="chevron-down">Move</Button>}
          items={[{ type: "label", id: "label", label: "Move to" },
            ...moveTo.map((family) => ({ id: family.id, label: family.name, onSelect: () => onMove(family.id) }))]} />}
        {onRemove && <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${name.toLowerCase()}`} onClick={onRemove} />}
      </span>
    </header>
    <div className="k-room-counts">
      <QuantityField label={<>Adults<span className="k-sr"> in {name.toLowerCase()}</span></>} hint={minorAges ? undefined : "12+ years"} layout="inline"
        value={room.adults.length} min={minorAges && room.children.length ? 0 : minAdults(room)} max={MAX_ADULTS_PER_ROOM} unit={{ one: "adult", other: "adults" }}
        onValueChange={(value) => onChange(minorAges && value === 0 && room.children.length ? { ...room, adults: [] } : setAdults(room, value))} />
      <QuantityField label={<>Children<span className="k-sr"> in {name.toLowerCase()}</span></>} hint={minorAges ? "Includes infants" : "0–11 years"} layout="inline"
        value={room.children.length} min={0} max={MAX_CHILDREN_PER_ROOM} unit={{ one: "child", other: "children" }}
        onValueChange={(value) => onChange(setChildren(room, value))} />
    </div>
    {room.children.length > 0 && <div className="k-ages">
      {room.children.map((child, i) => {
        const error = errors[`child.${child.id}`];
        if (minorAges) return <TextField key={child.id}
          label={`Age of child ${i + 1} in ${name.toLowerCase()}`} type="number" inputMode="numeric" min={0} max={17}
          step={1} value={child.age ?? ""} placeholder="0–17 years" error={error}
          onValueChange={(value) => onChange(setChildAge(room, child.id, value === "" ? null : Number(value)))} />;
        return <div className="k-age" key={child.id} data-k-error={error ? "" : undefined} tabIndex={error ? -1 : undefined}>
          <span className="k-label" id={`${id}-age-${child.id}`}>Age of child {i + 1}<span className="k-sr"> in {name.toLowerCase()}</span></span>
          <ChoiceChips aria-labelledby={`${id}-age-${child.id}`} multiple={false} options={ageOptions}
            aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-age-${child.id}-error` : undefined}
            value={child.age === null ? [] : [String(child.age)]}
            onValueChange={(value) => { if (value[0] !== undefined) onChange(setChildAge(room, child.id, Number(value[0]))); }} />
          {error && <p className="k-error" id={`${id}-age-${child.id}-error`}>{error}</p>}
        </div>;
      })}
    </div>}
  </article>;
}
