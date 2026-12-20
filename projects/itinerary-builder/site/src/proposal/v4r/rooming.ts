import type { OperationalProposal } from "../l-types";
import type { OccupantBed, RoomOccupant } from "../v4g";

export function requestedTripRooms(p: OperationalProposal) {
  return p.lRoomsPlanned === false ? [] : (p.l?.rooms ?? []).filter(({ travellerIds }) => travellerIds.length > 0);
}

/** Keep trip room numbers across properties. Hotel-specific additions use their own sequence. */
export function stayRoomLabels(p: OperationalProposal, rooms: readonly { id: string }[]) {
  const requested = new Map(requestedTripRooms(p).map(({ id }, index) => [id, String(index + 1).padStart(2, "0")]));
  let local = 0;
  return new Map(rooms.map(({ id }) => {
    const number = requested.get(id);
    return [id, number ? `Room ${number}` : `${requested.size ? "Additional room" : "Room"} ${String(++local).padStart(2, "0")}`];
  }));
}

export function minorsOnlyRoom(occupants: readonly RoomOccupant[]) {
  return occupants.length > 0 && occupants.every(({ age, category }) => typeof age === "number" && Number.isInteger(age) && age >= 0
    ? age < 18 : category !== "adult");
}

export const minorsOnlyRoomNote = "Only minors are assigned. Confirm the hotel’s policy and guardian arrangements.";

export function roomOccupantGroups(occupants: readonly RoomOccupant[]) {
  const groups = new Map<string, RoomOccupant[]>();
  for (const guest of occupants) {
    const key = `${guest.category}-${guest.bed}`;
    const group = groups.get(key) ?? [];
    group.push(guest);
    groups.set(key, group);
  }
  const nouns = { adult: ["adult", "adults"], child: ["child", "children"], infant: ["infant", "infants"] };
  return [...groups].map(([key, guests]) => {
    const { category, bed } = guests[0];
    const multiple = guests.length > 1;
    const ages = category === "adult" ? [] : guests.flatMap(({ age }) => typeof age === "number" && age >= 0 ? [age] : []);
    const ageLabel = ages.length ? ` ${ages.length === 1 ? "age" : "ages"} ${ages.join(ages.length === 2 ? " and " : ", ")}` : "";
    const bedding: Record<OccupantBed, string> = {
      own: category === "adult" ? "" : category === "infant" ? "cot requested" : multiple ? "with their own beds" : "with own bed",
      "extra-bed": multiple ? "with extra beds" : "with extra bed",
      cnb: "without bed",
      shares: category === "child" ? "without bed" : "sharing a bed",
    };
    return { key, travellers: `${guests.length} ${nouns[category][multiple ? 1 : 0]}${ageLabel}`, bedding: bedding[bed] };
  });
}

export function describeRoomOccupants(occupants: readonly RoomOccupant[]) {
  return roomOccupantGroups(occupants).map(({ travellers, bedding }) => [travellers, bedding].filter(Boolean).join(" ")).join(" · ");
}
