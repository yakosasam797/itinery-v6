import { Icon, ItemList } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { StayRequirementDraft } from "../v4g-ui/requirement";
import { hotelRoomGroups } from "../v4q/rooming";
import { minorsOnlyRoom, minorsOnlyRoomNote, roomOccupantGroups } from "../v4r/rooming";
import "./stay-room-list.css";

export function StayRoomList({ proposal, rooms, roomLabels }: {
  proposal: OperationalProposal;
  rooms: StayRequirementDraft["rooms"];
  roomLabels: ReadonlyMap<string, string>;
}) {
  const families = new Map(hotelRoomGroups(proposal, rooms.map(({ id, occupants }) => ({
    id, travellerIds: occupants.flatMap(({ travellerId }) => travellerId ? [travellerId] : []),
  }))).filter(({ key }) => key !== "unassigned").flatMap(({ name, ids }) => ids.map((id) => [id, name] as const)));

  return <ItemList items={rooms.map(({ id, label, occupants }, index) => {
    const defaultLabel = `Room ${index + 1}`;
    const number = roomLabels.get(id) ?? defaultLabel;
    const roomType = label === defaultLabel ? undefined : label;
    const family = families.get(id);
    const groups = roomOccupantGroups(occupants);

    return {
      id,
      icon: "bed",
      label: [number, roomType].filter(Boolean).join(" · "),
      meta: <span className="s-stay-room">
        {family && <span className="s-stay-room-family">{family}</span>}
        {groups.length ? <span className="s-stay-room-guests">
          {groups.map(({ key, travellers, bedding }) => <span className="s-stay-room-occupancy" key={key}>
            <span>{travellers}</span>
            {bedding && <span className="s-stay-room-bedding">{bedding}</span>}
          </span>)}
        </span> : <span>Assign travellers</span>}
        {minorsOnlyRoom(occupants) && <span className="s-stay-room-advisory">
          <Icon name="alert-triangle" size="xs" />
          <span>{minorsOnlyRoomNote}</span>
        </span>}
      </span>,
    };
  })} />;
}
