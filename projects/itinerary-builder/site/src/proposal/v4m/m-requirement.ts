/**
 * V4 · M "Requirement" (designer feedback 2026-11-28): what the proposal asks of a hotel, from the New proposal form,
 * in plain label–value lines staff can read while they phone the hotel — the dates of this stay, where, who travels
 * (child ages), the families when the party is split, the rooms (or the suggestion while they are not decided), the
 * room type and meal plan once chosen, the services asked for and any preferences. Lines without a value are left
 * out. Staff only; never on the customer document. Pure; unit-tested in `v4m.test.ts`.
 */
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { mealPlanNames, type MealPlanCode } from "../v4g";
import { dayDateLabel } from "../v4-itinerary";
import { isSplit } from "../v4k/travellers-model";
import { peopleWords } from "../v4k/party-words";
import { lServices } from "../v4l/l-proposal";
import { adultCount, childList, groupWords, lPartyFromProposal, roomsOf, suggestedRoomCount } from "../v4l/l-travellers-model";
import type { StayRequirementDraft } from "../v4g-ui/requirement";
import { hotelRoomGroups } from "../v4q/rooming";
import { describeRoomOccupants, minorsOnlyRoom, minorsOnlyRoomNote, requestedTripRooms } from "../v4r/rooming";

export interface RequirementLine { label: string; value: string; /** Extra lines under the value (one per room or family). */ more?: string[] }

export interface StayAsk {
  /** The check-in day. */
  dayId: string;
  nights: number;
  /** The hotel's city, when the day has no place yet. */
  city?: string;
  roomTypeName?: string;
  mealPlan?: MealPlanCode | (string & {});
  rooms?: StayRequirementDraft["rooms"];
  roomLabels?: ReadonlyMap<string, string>;
  stayOnly?: boolean;
  compactRooms?: boolean;
}

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;
const meal = (value?: string) => !value ? "" : value in mealPlanNames ? mealPlanNames[value as MealPlanCode].replace(/ \(.*\)$/, "") : value;

export function stayRequirement(p: OperationalProposal, ask: StayAsk, includeRoomDetails = true): RequirementLine[] {
  const index = p.days.findIndex(({ id }) => id === ask.dayId);
  const nights = Math.max(1, ask.nights);
  const checkIn = index >= 0 ? dateAt(p.start, index) : undefined;
  const checkOut = index >= 0 ? dateAt(p.start, index + nights) : undefined;
  const party = lPartyFromProposal(p);
  const ages = childList(party).map(({ age }) => age);
  const where = [index >= 0 ? p.days[index].location.trim() : "", p.destination?.trim() ?? ""].filter(Boolean);
  const place = where[0] || ask.city?.trim() || "";
  const region = where[1] && where[1].toLowerCase() !== place.toLowerCase() ? where[1] : "";

  const lines: RequirementLine[] = [];
  lines.push({
    label: "Dates",
    value: checkIn && checkOut ? `${dayDateLabel(checkIn, " ")} → ${dayDateLabel(checkOut, " ")} · ${plural(nights, "night")}` : `${plural(nights, "night")} · dates not fixed`,
  });
  if (place) lines.push({ label: "Location", value: region ? `${place}, ${region}` : place });
  lines.push({ label: "Travellers", value: peopleWords(adultCount(party), ages) || "Not set" });
  if (isSplit(party)) lines.push({
    label: "Families", value: plural(party.families.length, "family", "families"),
    more: party.families.map((family) => `${family.name.trim() || "Family"}: ${groupWords(roomsOf(party, family.id)) || "no one yet"}`),
  });
  if (ask.roomLabels) {
    const rooms = ask.rooms ?? [];
    const occupants = rooms.flatMap((room) => room.occupants);
    const partyLine = lines.find(({ label }) => label === "Travellers");
    if (partyLine) partyLine.value = occupants.length ? plural(occupants.length, "traveller") : "Assign travellers";
    const familiesLine = lines.findIndex(({ label }) => label === "Families");
    if (familiesLine >= 0) lines.splice(familiesLine, 1);
    const requested = requestedTripRooms(p).length;
    lines.push({ label: "Trip room request", value: requested ? plural(requested, "room") : "Not decided" });
    const hotelRooms: RequirementLine = { label: "Rooms at this hotel", value: rooms.length ? plural(rooms.length, "room") : "Not assigned" };
    if (includeRoomDetails) {
      const familyNames = new Map(hotelRoomGroups(p, rooms.map(({ id, occupants }) => ({
        id, travellerIds: occupants.flatMap(({ travellerId }) => travellerId ? [travellerId] : []),
      }))).flatMap(({ key, name, ids }) => key === "unassigned" ? [] : ids.map((id) => [id, name])));
      hotelRooms.more = rooms.map((room, index) => {
        const number = ask.roomLabels?.get(room.id) ?? `Room ${index + 1}`;
        const type = room.label === `Room ${index + 1}` ? undefined : room.label;
        const occupants = describeRoomOccupants(room.occupants);
        return [number, type, isSplit(party) && familyNames.get(room.id), occupants || "Assign travellers",
          minorsOnlyRoom(room.occupants) && minorsOnlyRoomNote].filter(Boolean).join(" · ");
      });
    }
    lines.push(hotelRooms);
  } else if (ask.rooms) {
    const occupants = ask.rooms.flatMap((room) => room.occupants);
    const describe = (people: typeof occupants) => [
      peopleWords(people.filter(({ category }) => category === "adult").length,
        people.filter(({ category }) => category === "child").flatMap(({ age }) => age ?? [])),
      ...people.filter(({ category }) => category === "infant").map(() => "infant"),
    ].filter(Boolean).join(" · ");
    const partyLine = lines.find(({ label }) => label === "Travellers");
    if (partyLine) partyLine.value = describe(occupants) || "Assign travellers";
    const familiesLine = lines.findIndex(({ label }) => label === "Families");
    if (familiesLine >= 0) lines.splice(familiesLine, 1);
    const familyRoomCounts = ask.compactRooms ? hotelRoomGroups(p, ask.rooms.map((room) => ({
      id: room.id, travellerIds: room.occupants.flatMap(({ travellerId }) => travellerId ? [travellerId] : []),
    }))).filter(({ key }) => key !== "unassigned") : [];
    const requestedRooms = party.rooms.filter((room) => room.adults.length || room.children.length).length;
    if (ask.compactRooms && party.roomsPlanned && requestedRooms > 0 && requestedRooms !== ask.rooms.length) {
      lines.push({ label: "Trip room request", value: plural(requestedRooms, "room") });
    }
    lines.push({
      label: ask.compactRooms ? "Hotel rooms" : "Rooms", value: plural(ask.rooms.length, "room"),
      more: ask.compactRooms ? familyRoomCounts.length > 1
        ? familyRoomCounts.map(({ name, ids }) => `${name} · ${plural(ids.length, "room")}`) : undefined
        : ask.rooms.map((room, index) => {
        const beds = room.occupants.flatMap(({ category, bed, age }) => category !== "child" ? []
          : [`child ${age ?? ""} ${bed === "extra-bed" ? "with extra bed" : "sharing a bed"}`]);
        return [`Room ${index + 1}`, room.label !== `Room ${index + 1}` && room.label,
          describe(room.occupants.filter(({ category }) => category !== "child")), ...beds].filter(Boolean).join(" · ");
      }),
    });
  } else if (party.roomsPlanned) {
    const rooms = party.rooms.filter((room) => room.adults.length || room.children.length);
    lines.push({ label: "Rooms", value: plural(rooms.length, "room"), more: rooms.length > 1 ? rooms.map((room, n) => `Room ${n + 1}: ${peopleWords(room.adults.length, room.children.map(({ age }) => age))}`) : undefined });
  } else {
    lines.push({ label: "Rooms", value: `Not decided · suggested ${plural(suggestedRoomCount(adultCount(party), ages.length), "room")}` });
  }
  if (!ask.rooms && ask.roomTypeName?.trim()) lines.push({ label: "Room type", value: ask.roomTypeName.trim() });
  if (!ask.compactRooms && meal(ask.mealPlan)) lines.push({ label: "Meal plan", value: meal(ask.mealPlan) });
  const asked = (p.lServicesNeeded ?? []).map((value) => lServices.find((service) => service.value === value)?.label).filter(Boolean);
  if (asked.length && !ask.stayOnly) lines.push({ label: "Services", value: asked.join(", ") });
  const preferences = p.l?.preferences?.trim();
  if (preferences) lines.push({ label: "Preferences", value: preferences });
  return lines;
}
