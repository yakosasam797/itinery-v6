import { Button, FormGrid, Modal, Pagination, QuantityField, SelectField } from "@paryatech/ui";
import { useState } from "react";
import { details, partyPatch } from "./l-model";
import { readInventory } from "./l-inventory";
import type { AssignedRoom, OperationalProposal } from "./l-types";
import { uid, type Service } from "./model";
import { quoteVendorOffering, type VendorCatalogContext } from "./v4-offering-quotes";
import { useVariant } from "./variant";
import { familiesOf, familyIdOf } from "./v4b/families-model";

export function RoomsModal({
  context,
  service,
  onClose,
  onSave,
}: {
  context: VendorCatalogContext;
  service: Service;
  onClose: () => void;
  onSave: (patch: Partial<OperationalProposal>) => void;
}) {
  const { proposal } = context;
  const isB = useVariant() === "B";
  const families = isB ? familiesOf(proposal) : [];
  const [selectedFamily, setFamily] = useState(families[0]?.id);
  const { travellers, rooms: savedRooms } = details(proposal);
  const [inventory] = useState(readInventory);
  const [page, setPage] = useState(1);
  const pageSize = isB ? 2 : 4;
  const visiblePeople = isB ? travellers.filter((person) => familyIdOf(proposal, person) === selectedFamily) : travellers;
  const pageCount = Math.max(1, Math.ceil(visiblePeople.length / pageSize));
  const offset = (page - 1) * pageSize;
  const [rooms, setRooms] = useState<AssignedRoom[]>(() =>
    savedRooms.length ? savedRooms : [{ id: uid(), travellerIds: [], childBeds: {}, ...(isB && { familyId: selectedFamily }) }],
  );
  const [beds] = useState(() => Object.assign({}, ...savedRooms.map(({ childBeds }) => childBeds)) as AssignedRoom["childBeds"]);
  const patch = partyPatch(proposal, travellers, rooms);
  const quote = quoteVendorOffering({ ...context, proposal: { ...proposal, ...patch } }, service, inventory);
  const adults = travellers.filter(({ category }) => category === "Adult");
  const visibleRooms = isB ? rooms.filter((room) => familyIdOf(proposal, room) === selectedFamily) : rooms;
  const visibleAdults = visiblePeople.filter(({ category }) => category === "Adult");
  const assignments = rooms.flatMap(({ travellerIds }) => travellerIds);
  const unassigned = travellers.some((person) => (!isB || rooms.some((room) => familyIdOf(proposal, room) === familyIdOf(proposal, person)))
    && assignments.filter((assigned) => assigned === person.id).length !== 1);
  const crossed = isB && rooms.some((room) => room.travellerIds.some((id) => travellers.some((person) => person.id === id && familyIdOf(proposal, person) !== familyIdOf(proposal, room))));
  const missingAdult = rooms.some(({ travellerIds }) => !adults.some(({ id }) => travellerIds.includes(id)));
  const valid = !unassigned && !crossed && !missingAdult && !quote.needsRoomReview;
  const hint = crossed ? "Assign travellers to rooms in their own family." : unassigned ? "Assign each traveller to one room." : missingAdult
    ? "Assign at least one adult to each room."
    : quote.needsRoomReview ? quote.reason
    : "Room assignments apply to the trip’s accommodation quotes.";

  return (
    <Modal
      open
      title="Rooms"
      description={[service.title, hint].filter(Boolean).join(" · ")}
      onOpenChange={(open) => { if (!open) onClose(); }}
      onSubmit={() => { if (valid) onSave(patch); }}
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!valid}>Save changes</Button>
      </>}
    >
      <div className="v4-rooms-form" data-variant={isB ? "B" : undefined}>
        {families.length > 1 && <SelectField label="Family" value={selectedFamily} options={families.map(({ id, name }) => ({ value: id, label: name }))}
          onValueChange={(id) => { setFamily(id); setPage(1); }} />}
        <QuantityField
          label="Number of rooms"
          layout="inline"
          unit={{ one: "room", other: "rooms" }}
          value={visibleRooms.length}
          min={isB && families.length > 1 ? 0 : 1}
          max={Math.max(isB && families.length > 1 ? 0 : 1, visibleAdults.length, isB ? visibleRooms.length : savedRooms.length)}
          onValueChange={(count) => setRooms((current) => {
            if (!isB) return Array.from({ length: count }, (_, index) => current[index] ?? { id: uid(), travellerIds: [], childBeds: {} });
            const kept = current.filter((room) => !visibleRooms.slice(count).includes(room));
            return [...kept, ...Array.from({ length: Math.max(0, count - visibleRooms.length) }, () => ({ id: uid(), familyId: selectedFamily, travellerIds: [], childBeds: {} }))];
          })}
        />
        <FormGrid columns={2}>
          {visiblePeople.slice(offset, offset + pageSize).map(({ id, name, category }, index) => (
            <SelectField
              key={id}
              label={name || `Traveller ${offset + index + 1}`}
              required={visibleRooms.length > 0}
              disabled={visibleRooms.length === 0}
              placeholder="Choose a room"
              value={rooms.find(({ travellerIds }) => travellerIds.includes(id))?.id || ""}
              options={visibleRooms.map((room) => ({
                value: room.id,
                label: `Room ${rooms.indexOf(room) + 1}`,
                description: `${room.travellerIds.length} assigned`,
              }))}
              onValueChange={(roomId) => setRooms((current) => current.map((room) => {
                const travellerIds = room.travellerIds.filter((travellerId) => travellerId !== id);
                const childBeds = { ...room.childBeds };
                delete childBeds[id];
                if (room.id === roomId) {
                  travellerIds.push(id);
                  if (category === "Child") childBeds[id] = beds[id] || "Without bed";
                }
                return { ...room, travellerIds, childBeds };
              }))}
            />
          ))}
        </FormGrid>
        {pageCount > 1 && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />}
      </div>
    </Modal>
  );
}
