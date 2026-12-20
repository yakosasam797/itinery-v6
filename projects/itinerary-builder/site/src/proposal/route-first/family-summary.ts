import { createFormatters } from "@paryatech/format";
import type { OperationalProposal } from "../l-types";
import { familiesOf, membersOf, partyDescriptionLines, roomsOf } from "../v4b/families-model";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { roomOccupantGroups } from "../v4r/rooming";
import { isVariantAH } from "../variant";

const format = createFormatters();

export function proposalFamilyItems(proposal: OperationalProposal) {
  if (!isVariantAH()) return [];
  const families = familiesOf(proposal);
  if (families.length < 2) return [];

  return families.map(({ id, name }) => {
    const people = membersOf(proposal, id);
    const peopleIds = new Set(people.map(({ id }) => id));
    const rooms = proposal.lRoomsPlanned === false ? []
      : roomsOf(proposal, id).filter(({ travellerIds }) => travellerIds.some((id) => peopleIds.has(id)));
    const occupants = [...new Map(stayInquiryRooms(proposal, rooms)
      .flatMap(({ occupants }) => occupants)
      .filter(({ travellerId }) => travellerId && peopleIds.has(travellerId))
      .map((occupant) => [occupant.travellerId, occupant])).values()];
    const hasBedding = occupants.length > 0 && occupants.length === people.length;
    const groups = hasBedding ? roomOccupantGroups(occupants)
      : partyDescriptionLines(people).map((travellers) => ({ key: travellers, travellers, bedding: "" }));
    return {
      id,
      label: name,
      groups,
      meta: groups.map(({ travellers, bedding }) => [travellers, bedding].filter(Boolean).join(" "))
        .join(hasBedding ? " · " : ", ") || "No travellers assigned",
      value: rooms.length ? `${format.number(rooms.length)} ${rooms.length === 1 ? "room" : "rooms"}` : "Rooms to plan",
    };
  });
}
