/**
 * V4 · L travellers: how many people first, then two optional choices — rooms and families. Simple enough to fill
 * in from a phone call: "4 adults, 2 kids aged 4 and 9". Rooms can wait until a hotel is added; families only when
 * the trip is shared between families. Turning either back off keeps every traveller (see `l-travellers-model`).
 */
import { useId } from "react";
import { Button, ChoiceChips, Icon, IconButton, Menu, QuantityField, RadioGroup, TextField } from "@paryatech/ui";
import { isVariantQ } from "../variant";
import { isSplit, MAX_ROOMS, moveRoom, removeRoom, replaceRoom, addRoom, type KRoom, type PartyErrors } from "../v4k/travellers-model";
import { RoomCard } from "../v4k/travellers-editor";
import {
  addLFamily, adultCount, childAges, groupWords, joinFamilies, lPartySummary, MAX_ADULTS, MAX_CHILDREN, moveTraveller,
  planRooms, removeLFamily, roomsOf, setAge, setGroupAdults, setGroupChildren, splitFamilies, unplanRooms, type LParty,
} from "./l-travellers-model";
import "../v4k/k-travellers.css";
import "./l-form.css";

const ageOptions = childAges.map((age) => ({ value: String(age), label: String(age) }));

export function LTravellersEditor({ party, customer, errors, onChange }: {
  party: LParty;
  customer: string;
  errors: PartyErrors;
  onChange: (party: LParty) => void;
}) {
  const id = useId();
  const split = isSplit(party);
  const preserveMinorAge = isVariantQ();
  const renameFamily = (familyId: string, name: string) =>
    onChange({ ...party, families: party.families.map((family) => family.id === familyId ? { ...family, name } : family) });
  let roomNumber = 0;
  const roomCard = (room: KRoom) => {
    roomNumber += 1;
    const others = split ? party.families.filter(({ id: familyId }) => familyId !== room.familyId) : [];
    return <RoomCard key={room.id} room={room} n={roomNumber} errors={errors} minorAges={preserveMinorAge}
      moveTo={others.map((family) => ({ id: family.id, name: family.name.trim() || `Family ${party.families.indexOf(family) + 1}` }))}
      onMove={(familyId) => onChange({ ...moveRoom(party, room.id, familyId), roomsPlanned: true })}
      onChange={(next) => onChange({ ...replaceRoom(party, next), roomsPlanned: true })}
      onRemove={party.rooms.length > 1 ? () => onChange({ ...removeRoom(party, room.id), roomsPlanned: true }) : undefined} />;
  };

  const group = (familyId: string | undefined, label: string) => {
    const rooms = roomsOf(party, familyId);
    if (party.roomsPlanned) return <>
      {rooms.length ? <div className="k-rooms">{rooms.map(roomCard)}</div>
        : <p className="k-empty">No rooms yet. Add a room, or move one here from another family.</p>}
      <div>
        <Button size="sm" variant="ghost" leadingIcon="plus" disabled={party.rooms.length >= MAX_ROOMS}
          onClick={() => onChange({ ...addRoom(party, familyId), roomsPlanned: true })}>Add room</Button>
      </div>
    </>;
    const people = rooms[0] ?? { adults: [], children: [] };
    const others = split ? party.families.filter(({ id: other }) => other !== familyId) : [];
    const sr = split ? <span className="k-sr"> in {label}</span> : null;
    return <div className="l-head">
      <div className="l-counts">
        <QuantityField label={<>Adults{!preserveMinorAge && " · 12+"}{sr}</>} layout="inline" value={people.adults.length}
          min={adultCount(party) - people.adults.length > 0 ? 0 : 1} max={MAX_ADULTS} unit={{ one: "adult", other: "adults" }}
          onValueChange={(value) => onChange(setGroupAdults(party, value, familyId))} />
        <QuantityField label={<>Children{preserveMinorAge ? " and infants" : " · 0–11"}{sr}</>} layout="inline" value={people.children.length}
          min={0} max={MAX_CHILDREN} unit={{ one: "child", other: "children" }}
          onValueChange={(value) => onChange(setGroupChildren(party, value, familyId))} />
      </div>
      {people.children.length > 0 && <div className="k-ages">
        {people.children.map((child, i) => {
          const error = errors[`child.${child.id}`];
          const labelId = `${id}-${child.id}`;
          return <div className="k-age" key={child.id} data-k-error={error ? "" : undefined} tabIndex={error ? -1 : undefined}>
            <span className="l-age-head">
              <span className="k-label" id={labelId}>Age of child {i + 1}{sr}</span>
              {others.length > 0 && <Menu aria-label={`Move child ${i + 1} to another family`}
                trigger={<Button size="xs" variant="ghost" trailingIcon="chevron-down">Move</Button>}
                items={[{ type: "label", id: "label", label: "Move to" },
                  ...others.map((family) => ({ id: family.id, label: family.name.trim() || "Family", onSelect: () => onChange(moveTraveller(party, child.id, family.id)) }))]} />}
            </span>
            {preserveMinorAge ? <TextField label={<span className="k-sr">Age of child {i + 1}{sr}</span>}
              type="number" inputMode="numeric" min={0} max={17} step={1} value={child.age ?? ""} placeholder="0–17 years" error={error}
              onValueChange={(value) => onChange(setAge(party, child.id, value === "" ? null : Number(value)))} />
            : <ChoiceChips aria-labelledby={labelId} multiple={false} options={ageOptions}
              aria-invalid={error ? true : undefined} aria-describedby={error ? `${labelId}-error` : undefined}
              value={child.age === null ? [] : [String(child.age)]}
              onValueChange={(value) => { if (value[0] !== undefined) onChange(setAge(party, child.id, Number(value[0]))); }} />}
            {!preserveMinorAge && error && <p className="k-error" id={`${labelId}-error`}>{error}</p>}
          </div>;
        })}
      </div>}
    </div>;
  };

  return <div className="k-travellers l-travellers" role="group" aria-labelledby={`${id}-label`}>
    <div className="k-travellers-head">
      <span className="k-label" id={`${id}-label`}>Who is travelling</span>
      <span className="k-summary" aria-live="polite"><Icon name="users" size="sm" />{lPartySummary(party)}</span>
    </div>
    {errors.party && <p className="k-error" role="alert" data-k-error tabIndex={-1}>{errors.party}</p>}

    {/* The two choices come first and the details follow, so choosing never moves the control you just used. */}
    <div className="l-choices">
      <div className="l-choice">
        <span className="k-label" id={`${id}-rooms`}>Rooms</span>
        <RadioGroup aria-labelledby={`${id}-rooms`} orientation="horizontal" value={party.roomsPlanned ? "planned" : "later"}
          options={[
            { value: "later", label: "Not decided yet" },
            { value: "planned", label: "Plan rooms now" },
          ]}
          onValueChange={(value) => onChange(value === "planned" ? planRooms(party) : unplanRooms(party))} />
      </div>
      <div className="l-choice">
        <span className="k-label" id={`${id}-families`}>Families</span>
        <RadioGroup aria-labelledby={`${id}-families`} orientation="horizontal" value={split ? "split" : "one"}
          options={[
            { value: "one", label: "One group" },
            { value: "split", label: "Split into families" },
          ]}
          onValueChange={(value) => onChange(value === "split" ? splitFamilies(party, customer) : joinFamilies(party))} />
      </div>
    </div>

    {split ? party.families.map((family, i) => {
      const label = family.name.trim() || `Family ${i + 1}`;
      return <section key={family.id} className="k-family l-family" aria-label={label}>
        <header className="k-family-head">
          <TextField label="Family name" value={family.name} placeholder={`Family ${i + 1}`} error={errors[`family.${family.id}`]}
            onValueChange={(name) => renameFamily(family.id, name)} />
          <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${label}; its travellers join ${party.families.find(({ id: other }) => other !== family.id)?.name.trim() || "the first family"}`}
            onClick={() => onChange(removeLFamily(party, family.id))} />
        </header>
        <p className="l-family-line">{groupWords(roomsOf(party, family.id)) || "No travellers yet"}</p>
        {group(family.id, label)}
      </section>;
    }) : group(undefined, "the party")}
    {split && <div>
      <Button size="sm" variant="secondary" leadingIcon="plus" onClick={() => onChange(addLFamily(party))}>Add family</Button>
    </div>}

  </div>;
}
