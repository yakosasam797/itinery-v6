import { Button, FormGrid, IconButton, MultiSelect, SelectField, TextField } from "@paryatech/ui";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { familyIdOf, familiesOf } from "../v4b/families-model";
import { travellerLabels } from "../v4e/traveller-labels";

const bedOptions = [
  { value: "With bed", label: "Extra bed" },
  { value: "Without bed", label: "Share existing bed" },
];

export function StayRoomFields({ p, rooms, unavailable, onChange }: {
  p: OperationalProposal;
  rooms: StayRoomChoice[];
  unavailable: ReadonlySet<string>;
  onChange: (rooms: StayRoomChoice[]) => void;
}) {
  const travellers = p.l?.travellers ?? [];
  const labels = travellerLabels(travellers, (guest) => familyIdOf(p, guest));
  const families = familiesOf(p);
  const labelOf = (id: string) => labels.get(id) ?? "Traveller";
  const update = (id: string, patch: Partial<StayRoomChoice>) =>
    onChange(rooms.map((room) => room.id === id ? { ...room, ...patch } : room));

  return <div className="ls-more-body">
    {rooms.map((room, index) => {
      const others = new Set(rooms.filter(({ id }) => id !== room.id).flatMap(({ travellerIds }) => travellerIds));
      const roomLabel = `Room ${index + 1}`;
      const options = travellers.filter(({ id }) => room.travellerIds.includes(id) || (!unavailable.has(id) && !others.has(id)))
        .map((guest) => ({
          value: guest.id,
          label: labelOf(guest.id),
          ...(families.length > 1 && { description: families.find(({ id }) => id === familyIdOf(p, guest))?.name }),
        }));
      return <section key={room.id} className="ls-field" aria-label={roomLabel}>
        <div className="mt-stay-room-heading">
          <strong>{roomLabel}</strong>
          <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${roomLabel.toLowerCase()}`}
            onClick={() => onChange(rooms.filter(({ id }) => id !== room.id))} />
        </div>
        <TextField label={`${roomLabel} type`} value={room.roomTypeName ?? ""} optional placeholder="e.g. Deluxe Room"
          onValueChange={(roomTypeName) => update(room.id, { roomTypeName, roomTypeId: undefined })} />
        <MultiSelect label={`${roomLabel} travellers`} value={room.travellerIds} options={options}
          onValueChange={(travellerIds) => update(room.id, {
            travellerIds,
            childBeds: Object.fromEntries(travellerIds.flatMap((id) => {
              const guest = travellers.find((person) => person.id === id);
              return guest?.category === "Child" ? [[id, room.childBeds?.[id]
                ?? (/without bed|shares/i.test(guest.needs) ? "Without bed" : "With bed")]] : [];
            })),
          })} />
        <FormGrid columns={2}>
          {room.travellerIds.filter((id) => travellers.some((guest) => guest.id === id && guest.category === "Child")).map((id) =>
            <SelectField key={id} label={`${labelOf(id)} bed`} value={room.childBeds?.[id] ?? "With bed"} options={bedOptions}
              onValueChange={(bed) => update(room.id, { childBeds: { ...room.childBeds, [id]: bed as "With bed" | "Without bed" } })} />)}
        </FormGrid>
      </section>;
    })}
    <Button variant="secondary" size="sm" leadingIcon="plus"
      onClick={() => onChange([...rooms, { id: uid(), travellerIds: [] }])}>Add room</Button>
  </div>;
}
