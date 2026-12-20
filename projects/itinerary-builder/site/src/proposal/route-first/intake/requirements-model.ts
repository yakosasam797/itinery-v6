import { dateAt } from "../../direction-model";
import { details, operations, partyPatch } from "../../l-model";
import type { AssignedRoom, OperationalProposal, Traveller } from "../../l-types";
import { proposalAssignment, proposalAssignees } from "../../team";
import type { TravelFamily } from "../../v4b/contracts";
import { countParty, familyIdOf } from "../../v4b/families-model";
import type { OccupantBed } from "../../v4g";
import { applyStayRoomPlan } from "../../v4p/stay-rooms";
import { bedForRoomGuest } from "../../v4q/rooming";
import { legacyRouteVehicles, requestedVehiclesPrefix } from "../transport";
import { vehicleOf } from "../vehicles";
import { setProposalFamilies, type ProposalDraft, type RouteFirstFamilyRequest } from "./intake-model";

export interface TripRequirementsDraft {
  title: string;
  assignees: string[];
  request: ProposalDraft;
}

type Group = Omit<RouteFirstFamilyRequest, "id" | "name"> & { id?: string };

function groupFromRooms(people: Traveller[], rooms: AssignedRoom[]) {
  const { adults, infants } = countParty(people);
  const byId = new Map(people.map((person) => [person.id, person]));
  const children = people.filter(({ category }) => category === "Child");
  const bedding = rooms.flatMap((room) => room.travellerIds.flatMap((id) => {
    const person = byId.get(id);
    return person ? [{ category: person.category, bed: bedForRoomGuest(room, person) }] : [];
  }));
  const count = (category: Traveller["category"], beds: OccupantBed[]) =>
    String(bedding.filter((item) => item.category === category && beds.includes(item.bed)).length);
  return {
    adults: String(adults), infants: String(infants), childAges: children.map(({ age }) => age >= 0 ? String(age) : ""),
    childIds: children.map(({ id }) => id),
    rooms: String(rooms.length), adultExtraBeds: count("Adult", ["extra-bed"]),
    childExtraBeds: count("Child", ["extra-bed"]), childrenWithoutBed: count("Child", ["cnb", "shares"]),
  };
}

export function tripRequirementsDraft(p: OperationalProposal): TripRequirementsDraft {
  const party = details(p);
  const assignees = proposalAssignees(operations(p));
  const rooms = p.lRoomsPlanned === false ? [] : party.rooms;
  const contact = party.customerContact ?? p.requirements;
  const startDate = p.routeSetup?.startDate || p.start;
  const endDate = p.routeSetup?.endDate || (startDate && dateAt(startDate, Math.max(0, (p.requestedDays ?? p.days.length) - 1)));
  const route = p.requestedRoute ?? p.route;
  const counts = groupFromRooms(party.travellers, rooms);
  const hasSavedTravellers = party.travellers.length > 0;
  const savedAges = p.childAges ?? [];
  const legacyChildren = p.children ?? savedAges.length;
  let request: ProposalDraft = {
    ...counts, adults: hasSavedTravellers ? counts.adults : String(Math.max(0, p.travelers - legacyChildren - (p.infants ?? 0))),
    infants: hasSavedTravellers ? counts.infants : String(p.infants ?? 0),
    children: String(hasSavedTravellers ? counts.childAges.length : legacyChildren),
    childAges: hasSavedTravellers ? counts.childAges : Array.from({ length: legacyChildren }, (_, index) =>
      savedAges[index] === undefined ? "" : String(savedAges[index])),
    rooms: hasSavedTravellers || p.lRoomsPlanned === false ? counts.rooms : String(p.rooms ?? 0),
    leadName: p.client, email: contact?.email ?? "", phone: contact?.phone ?? "",
    destination: p.destination, startingLocation: p.requirements?.departureCity || route?.startCity || "", route: "",
    startDate, endDate, assignee: assignees[0] ?? "",
    transport: p.routeVehicles ?? legacyRouteVehicles(party.preferences),
  };
  if (party.families?.length) request = setProposalFamilies(request, party.families.map(({ id, name }) => ({
    id, name, ...groupFromRooms(
      party.travellers.filter((person) => familyIdOf(p, person) === id),
      rooms.filter((room) => familyIdOf(p, room) === id),
    ),
  })));
  return { title: p.title, assignees, request };
}

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

function roomGroups(request: ProposalDraft): Group[] {
  return request.families?.length
    ? request.families.map(({ name: _name, ...group }) => group)
    : [{
      adults: request.adults, infants: request.infants, childAges: request.childAges, childIds: request.childIds, rooms: request.rooms,
      adultExtraBeds: request.adultExtraBeds, childExtraBeds: request.childExtraBeds, childrenWithoutBed: request.childrenWithoutBed,
    }];
}

function reconcileTravellers(p: OperationalProposal, groups: Group[]): Traveller[] {
  const existing = details(p).travellers;
  const slots = groups.flatMap((group) => [
    ...Array.from({ length: Number(group.adults) }, () => ({ category: "Adult" as const, age: 30, id: undefined })),
    ...group.childAges.map((age, index) => ({ category: "Child" as const, age: Number(age), id: group.childIds?.[index] })),
    ...Array.from({ length: Number(group.infants) }, () => ({ category: "Infant" as const, age: 0, id: undefined })),
  ].map((person) => ({ ...person, familyId: group.id, saved: undefined as Traveller | undefined })));
  const used = new Set<string>();
  const byId = new Map(existing.map((person) => [person.id, person]));
  for (const slot of slots) {
    const previous = slot.id && byId.get(slot.id);
    if (!previous || previous.category !== slot.category || used.has(previous.id)) continue;
    slot.saved = previous;
    used.add(previous.id);
  }
  // Match exact ages first so moving or removing a child never swaps their identity with an edited age.
  for (const [sameAge, sameFamily] of [[true, true], [true, false], [false, true], [false, false]]) {
    for (const slot of slots) {
      if (slot.saved) continue;
      const match = existing.find((person) => !used.has(person.id) && person.category === slot.category
        && (!sameAge || slot.category !== "Child" || person.age === slot.age)
        && (!sameFamily || (p.l?.families?.length ? familyIdOf(p, person) : undefined) === slot.familyId));
      if (match) {
        slot.saved = match;
        used.add(match.id);
      }
    }
  }
  // Keep existing sequence for price signatures when the same people still travel.
  const order = new Map(existing.map(({ id }, index) => [id, index]));
  return slots.map(({ saved, category, age, familyId }): Traveller => ({
    ...(saved ?? { id: crypto.randomUUID(), name: "", needs: "" }),
    age: category === "Child" ? age : saved?.age ?? age, category, familyId,
  })).sort((left, right) => (order.get(left.id) ?? order.size) - (order.get(right.id) ?? order.size));
}

function chooseBeds(people: Traveller[], existing: Map<string, OccupantBed>, group: Group) {
  const adults = people.filter(({ category }) => category === "Adult");
  const children = people.filter(({ category }) => category === "Child");
  const choose = (members: Traveller[], fits: (bed: OccupantBed | undefined) => boolean, count: string, excluded = new Set<string>()) => {
    const ids = members.map(({ id }) => id).filter((id) => !excluded.has(id));
    return new Set([...ids.filter((id) => fits(existing.get(id))), ...ids.filter((id) => !fits(existing.get(id)))].slice(0, Number(count)));
  };
  const adultExtra = choose(adults, (bed) => bed === "extra-bed", group.adultExtraBeds);
  const childWithout = choose(children, (bed) => bed === "cnb" || bed === "shares", group.childrenWithoutBed);
  const childExtra = choose(children, (bed) => bed === "extra-bed", group.childExtraBeds, childWithout);
  return new Map(people.map(({ id, category }): [string, OccupantBed] => [id, category === "Infant" ? "shares"
    : childWithout.has(id) ? existing.get(id) === "shares" ? "shares" : "cnb"
    : adultExtra.has(id) || childExtra.has(id) ? "extra-bed" : "own"]));
}

function reconcileRooms(p: OperationalProposal, people: Traveller[], groups: Group[]): AssignedRoom[] {
  const previous = details(p);
  const byId = new Map(previous.travellers.map((person) => [person.id, person]));
  const oldBeds = new Map(previous.rooms.flatMap((room) => room.travellerIds.flatMap((id) => {
    const person = byId.get(id);
    return person ? [[id, bedForRoomGuest(room, person)] as const] : [];
  })));
  return groups.flatMap((group) => {
    const count = Number(group.rooms);
    if (!count) return [];
    const members = people.filter(({ familyId }) => familyId === group.id);
    const memberById = new Map(members.map((person) => [person.id, person]));
    const assigned = new Set<string>();
    const rooms = previous.rooms.filter((room) => !group.id || familyIdOf(p, room) === group.id).slice(0, count)
      .map(({ id, travellerIds }) => ({
        id, travellerIds: travellerIds.filter((personId) => {
          if (assigned.has(personId) || !memberById.has(personId)) return false;
          assigned.add(personId);
          return true;
        }),
      }));
    while (rooms.length < count) rooms.push({ id: crypto.randomUUID(), travellerIds: [] });
    const unassigned = members.filter(({ id }) => !assigned.has(id));
    const redistribution = [...unassigned.filter(({ category }) => category !== "Infant"), ...unassigned.filter(({ category }) => category === "Infant")];
    for (const room of rooms) {
      if (room.travellerIds.length) continue;
      const guest = redistribution.shift();
      if (guest) {
        room.travellerIds.push(guest.id);
        continue;
      }
      const donor = rooms.find(({ travellerIds }) => travellerIds.filter((id) => memberById.get(id)?.category !== "Infant").length > 1);
      const index = donor?.travellerIds.findIndex((id) => memberById.get(id)?.category !== "Infant") ?? -1;
      if (donor && index >= 0) room.travellerIds.push(...donor.travellerIds.splice(index, 1));
    }
    redistribution.forEach(({ id }, index) => rooms[index % rooms.length].travellerIds.push(id));
    const beds = chooseBeds(members, oldBeds, group);
    return rooms.map(({ id, travellerIds }) => ({
      id, familyId: group.id, travellerIds, beds: Object.fromEntries(travellerIds.map((id) => [id, beds.get(id)!])),
      childBeds: Object.fromEntries(travellerIds.filter((id) => memberById.get(id)?.category === "Child")
        .map((id) => [id, beds.get(id) === "cnb" || beds.get(id) === "shares" ? "Without bed" : "With bed"])),
    }));
  });
}

function updateFamilies(previous: TravelFamily[] | undefined, groups: RouteFirstFamilyRequest[], people: Traveller[]) {
  const members = new Map(people.map(({ id, familyId }) => [id, familyId]));
  return groups.map(({ id, name }) => {
    const family = previous?.find((item) => item.id === id);
    const payer = family?.payerTravellerId;
    return { ...family, id, name: name.trim(), ...(payer && members.get(payer) !== id && { payerTravellerId: undefined }) };
  });
}

function removeDepartedTravellers(p: OperationalProposal, previous: Traveller[]): OperationalProposal {
  const party = details(p);
  const currentIds = new Set(party.travellers.map(({ id }) => id));
  const removed = new Set(previous.map(({ id }) => id).filter((id) => !currentIds.has(id)));
  if (!removed.size) return p;
  const keep = (id: string) => !removed.has(id);
  const selections = Object.fromEntries(Object.entries(party.selections).map(([id, selection]) => {
    if (selection.participantIds.every(keep) && Object.keys(selection.childBeds ?? {}).every(keep)) return [id, selection];
    const childBeds = selection.childBeds && Object.fromEntries(Object.entries(selection.childBeds).filter(([id]) => keep(id)));
    return [id, { ...selection, childBeds, participantIds: selection.participantIds.filter(keep) }];
  }));
  let next: OperationalProposal = { ...p, l: { ...party, selections } };
  for (const [id, rate] of Object.entries(operations(p).rateQuotes ?? {})) {
    const options = rate.options;
    let changed = false;
    if (options?.kind === "stay" && options.roomPlan?.some(({ travellerIds }) => !travellerIds.every(keep))) {
      const rooms = options.roomPlan.map((room) => ({ ...room, travellerIds: room.travellerIds.filter(keep) }))
        .filter(({ travellerIds }) => travellerIds.length > 0);
      next = applyStayRoomPlan(next, id, rooms);
      changed = true;
    }
    if (options?.kind === "activity" && options.participantIds?.some((guest) => !keep(guest))) {
      const ops = operations(next);
      next = { ...next, operations: { ...ops, rateQuotes: {
        ...ops.rateQuotes, [id]: { ...rate, options: { ...options, participantIds: options.participantIds.filter(keep) } },
      } } };
      changed = true;
    }
    const ops = operations(next);
    const rateNow = ops.rateQuotes?.[id];
    if (changed && rateNow) {
      const { pin: _oldPin, blocker: _oldBlocker, ...availableRateCard } = rateNow;
      next = { ...next, operations: { ...ops, rateQuotes: { ...ops.rateQuotes, [id]: availableRateCard } } };
    }
  }
  return next;
}

/** Change requests in place. The existing itinerary, stay selections and pricing keep their own scope. */
export function applyTripRequirements(p: OperationalProposal, initial: TripRequirementsDraft, form: TripRequirementsDraft): OperationalProposal {
  const { request } = form;
  const old = details(p);
  const groups = roomGroups(request);
  const roomingChanged = !same(groups, roomGroups(initial.request));
  const familiesChanged = !same(request.families?.map(({ id, name }) => [id, name]), initial.request.families?.map(({ id, name }) => [id, name]));
  const transportChanged = !same(request.transport, initial.request.transport);
  const contact = { email: request.email.trim(), phone: request.phone.trim() };
  const leadName = request.leadName.trim();
  const transports = request.transport ?? [];
  const vehicleText = transports.map(({ type, quantity }) => `${quantity} × ${vehicleOf(type).label}`).join(", ");
  const preferences = transportChanged && (!old.preferences || old.preferences.startsWith(requestedVehiclesPrefix))
    ? vehicleText ? requestedVehiclesPrefix + vehicleText : "" : old.preferences;
  const people = roomingChanged ? reconcileTravellers(p, groups) : old.travellers;
  const lead = people.find(({ name }) => p.client && name.trim().toLowerCase() === p.client.trim().toLowerCase())
    ?? people.find(({ category }) => category === "Adult");
  const travellers = lead && leadName !== p.client
    ? people.map((person) => person.id === lead.id ? { ...person, name: leadName } : person) : people;
  const families = roomingChanged || familiesChanged ? updateFamilies(old.families, request.families ?? [], travellers) : old.families;
  const next: OperationalProposal = {
    ...p, title: form.title.trim(), client: leadName, destination: request.destination.trim(),
    ...(transportChanged && { routeVehicles: transports }),
    requirements: {
      customerType: "Individual", destinationType: "Domestic", ...p.requirements, ...contact,
      departureCity: request.startingLocation.trim(), preferences: transportChanged && p.requirements?.preferences === old.preferences
        ? preferences : p.requirements?.preferences ?? preferences,
    },
    l: { ...old, preferences, customerContact: contact, travellers, families },
    operations: {
      ...operations(p),
      ...(!same(form.assignees, initial.assignees) && proposalAssignment(operations(p).owner, form.assignees)),
    },
  };
  if (!roomingChanged) return next;
  const rooms = reconcileRooms(p, travellers, groups);
  return removeDepartedTravellers({
    ...next, lRoomsPlanned: rooms.length > 0,
    childAges: travellers.filter(({ category }) => category === "Child").map(({ age }) => age),
    ...partyPatch({ ...next, l: { ...next.l!, party: countParty(travellers) } }, travellers, rooms),
  }, old.travellers);
}
