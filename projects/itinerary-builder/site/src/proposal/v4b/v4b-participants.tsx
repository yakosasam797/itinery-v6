import { useId, useState } from "react";
import { Checkbox, RadioGroup, TextLink } from "@paryatech/ui";
import { details } from "../l-model";
import type { OperationalProposal, Traveller } from "../l-types";
import type { Service } from "../model";
import { v4RateFor } from "../v4-rate-quotes";
import { familiesOf, familyIdOf, membersOf } from "./families-model";

export interface ParticipantFamily {
  id: string;
  name: string;
  members: Traveller[];
}

export function participantFamilies(proposal: OperationalProposal): ParticipantFamily[] {
  return familiesOf(proposal).map(({ id, name }) => ({ id, name, members: membersOf(proposal, id) }));
}

export function stayRoomLabels(proposal: OperationalProposal, roomIds?: readonly string[]) {
  const families = familiesOf(proposal);
  return details(proposal).rooms.flatMap((room, index) => roomIds?.length && !roomIds.includes(room.id) ? [] : [
    [families.length > 1 && families.find(({ id }) => id === familyIdOf(proposal, room))?.name, `Room ${index + 1}`].filter(Boolean).join(" · "),
  ]);
}

export function participantLabel(proposal: OperationalProposal, service: Service) {
  if (service.type === "Transfer") return undefined;
  const rate = v4RateFor(proposal, service);
  const options = rate?.options;
  const people = details(proposal).travellers;
  if (service.type === "Stay") {
    const rooms = details(proposal).rooms;
    const included = options?.kind === "stay" && options.roomIds?.length ? options.roomIds : undefined;
    if (!included || included.length >= rooms.length) return undefined;
    const ids = new Set(rooms.filter(({ id }) => included.includes(id)).map((room) => familyIdOf(proposal, room)));
    return familiesOf(proposal).filter(({ id }) => ids.has(id)).map(({ name }) => name).join(", ");
  }
  const ids = (options?.kind === "activity" ? options.participantIds : undefined) ?? proposal.l?.selections[service.id]?.participantIds;
  if (!ids?.length || ids.length >= people.length) return undefined;
  const family = participantFamilies(proposal).find(({ members }) => members.length === ids.length && members.every(({ id }) => ids.includes(id)));
  return family?.name || `${ids.length} of ${people.length}`;
}

export function ParticipantsField({ families, value, onChange, disabled, rooms, shared, onRooms, price }: {
  families: ParticipantFamily[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  rooms?: string[];
  shared?: boolean;
  onRooms?: () => void;
  price?: React.ReactNode;
}) {
  const heading = useId();
  const people = families.flatMap(({ members }) => members);
  const selected = new Set(value.length ? value : people.map(({ id }) => id));
  const [choosing, setChoosing] = useState(() => value.length > 0 && value.length < people.length);

  function toggle(ids: string[], checked: boolean) {
    for (const id of ids) {
      if (checked) selected.add(id);
      else selected.delete(id);
    }
    if (selected.size) onChange(people.filter(({ id }) => selected.has(id)).map(({ id }) => id));
  }

  return <section className="v4b-stack" aria-labelledby={heading}>
    <h3 id={heading} className="v4b-subtitle">Who's going</h3>
    {rooms ? <>
      <ul className="v4b-list">{rooms.map((room) => <li key={room}>{room}</li>)}</ul>
      {onRooms && <TextLink onClick={onRooms}>Change rooms</TextLink>}
    </> : shared ? <p className="v4b-muted">Shared by everyone. Infants don't pay for seats.</p> : <>
      <RadioGroup aria-label="Who's going" orientation="horizontal" value={choosing ? "people" : "everyone"} disabled={disabled || people.length < 2}
        options={[{ value: "everyone", label: "Everyone" }, { value: "people", label: "Choose people" }]}
        onValueChange={(next) => {
          setChoosing(next === "people");
          if (next === "everyone") onChange([]);
        }} />
      {choosing && <div className="v4b-participant-families">
        {families.filter(({ members }) => members.length).map(({ id, name, members }) => {
          const chosen = members.filter((person) => selected.has(person.id)).length;
          return <fieldset key={id} className="v4b-participant-family">
            <legend>{name}</legend>
            {members.length > 1 && <Checkbox label={`Everyone in ${name}`} checked={chosen === members.length || (chosen ? "indeterminate" : false)}
              disabled={disabled || (chosen === members.length && chosen === selected.size)}
              onCheckedChange={(checked) => toggle(members.map((person) => person.id), checked)} />}
            <div className="v4b-participant-members" data-grouped={members.length > 1 || undefined}>
              {members.map((person, index) => <Checkbox key={person.id}
                label={`${person.name || `${person.category} ${index + 1}`}${person.category === "Child" ? ` (${person.age})` : ""}`}
                checked={selected.has(person.id)} disabled={disabled || (selected.size === 1 && selected.has(person.id))}
                onCheckedChange={(checked) => toggle([person.id], checked)} />)}
            </div>
          </fieldset>;
        })}
      </div>}
      {price && <p className="v4b-muted" aria-live="polite">{price}</p>}
    </>}
  </section>;
}
