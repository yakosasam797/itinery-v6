import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import { publicInventoryCopy } from "../l-inventory";
import { isVariantE, isVariantQ, isVariantR } from "../variant";
import type { BillingMode, CustomerFamilyView, PartyQuery, PartySize, TravelFamily } from "./contracts";

export function familiesOf(p: OperationalProposal): TravelFamily[] {
  return p.l?.families?.length ? p.l.families : [{ id: "all", name: `${p.client.trim() || "Your"} party` }];
}

export function familyIdOf(p: OperationalProposal, record: { familyId?: string }): string {
  return record.familyId ?? familiesOf(p)[0].id;
}

export function membersOf(p: OperationalProposal, familyId: string): Traveller[] {
  return (p.l?.travellers ?? []).filter((traveller) => familyIdOf(p, traveller) === familyId);
}

export function roomsOf(p: OperationalProposal, familyId: string): AssignedRoom[] {
  return (p.l?.rooms ?? []).filter((room) => familyIdOf(p, room) === familyId);
}

export function billingOf(p: OperationalProposal): BillingMode {
  // V4 · E: payment is for the whole trip; families are only a price breakdown.
  if (isVariantE() && !isVariantR()) return "lead";
  return familiesOf(p).length > 1 ? p.l?.billing ?? (isVariantR() ? "lead" : "per-family") : "lead";
}

export function countParty(travellers: readonly Traveller[]): PartySize {
  return travellers.reduce((party, { category }) => {
    if (category === "Adult") party.adults++;
    if (category === "Child") party.children++;
    if (category === "Infant") party.infants++;
    return party;
  }, { adults: 0, children: 0, infants: 0 });
}

export function partyOf(p: OperationalProposal, query?: PartyQuery): PartySize {
  if (p.l?.party) return p.l.party;
  if (!query) return countParty(p.l?.travellers ?? []);
  const children = query.children ?? p.children ?? 0;
  const infants = query.infants ?? p.infants ?? 0;
  return { adults: Math.max(0, query.travelers - children - infants), children, infants };
}

export function partyCounter(p: OperationalProposal, target = partyOf(p)): PartySize {
  const people = countParty(p.l?.travellers ?? []);
  return {
    adults: target.adults - people.adults,
    children: target.children - people.children,
    infants: target.infants - people.infants,
  };
}

export function partyDescriptionLines(members: readonly Traveller[]) {
  const { adults, children, infants } = countParty(members);
  const ages = members.filter(({ category, age }) => category === "Child" && Number.isInteger(age)).map(({ age }) => age);
  return [
    adults ? `${adults} ${adults === 1 ? "adult" : "adults"}` : "",
    children ? `${children} ${children === 1 ? "child" : "children"}${ages.length ? ` (${ages.join(", ")})` : ""}` : "",
    infants ? `${infants} ${infants === 1 ? "infant" : "infants"}` : "",
  ].filter(Boolean);
}

export function describeParty(members: readonly Traveller[]): string {
  return partyDescriptionLines(members).join(", ");
}

export function customerFamilies(p: OperationalProposal): CustomerFamilyView[] {
  return familiesOf(p).map(({ id, name }) => ({ id, name: publicInventoryCopy(name), people: describeParty(membersOf(p, id)) }));
}

/** These issues prevent a safe, exhaustive split of the traveller shares. */
export function familyAllocationIssues(p: OperationalProposal): string[] {
  const families = familiesOf(p);
  const ids = new Set(families.map(({ id }) => id));
  const travellers = new Map(p.l?.travellers.map((traveller) => [traveller.id, traveller]));
  const rooms = p.l?.rooms ?? [];
  const issues: string[] = [];
  if (ids.size !== families.length || ids.has("") || [...travellers.values()].some((person) => !ids.has(familyIdOf(p, person))))
    issues.push("Assign every traveller to exactly one family.");
  const occupied = rooms.flatMap((room) => room.travellerIds);
  if (
    new Set(rooms.map(({ id }) => id)).size !== rooms.length ||
    new Set(occupied).size !== occupied.length ||
    rooms.some((room) => !ids.has(familyIdOf(p, room)) || room.travellerIds.some((id) => {
      const person = travellers.get(id);
      return !person || familyIdOf(p, person) !== familyIdOf(p, room);
    }))
  ) issues.push("Each room and all its occupants must belong to the same family.");
  return issues;
}

export function familyPartyIssues(p: OperationalProposal): string[] {
  const issues = familyAllocationIssues(p);
  const families = familiesOf(p);
  const names = families.map(({ name }) => name.trim().toLowerCase());
  if (families.length > 1 && (names.includes("") || new Set(names).size !== names.length))
    issues.push("Give every family a different name.");
  const counter = partyCounter(p);
  const remaining = Object.entries(counter).filter(([, count]) => count !== 0);
  if (remaining.length)
    issues.push(`Place everyone in a family before saving (still to place: ${remaining.map(([category, count]) => `${count} ${category}`).join(", ")}).`);
  const inRoom = new Set(p.l?.rooms.flatMap(({ travellerIds }) => travellerIds));
  for (const { id, name, payerTravellerId } of families) {
    const people = membersOf(p, id);
    const adults = people.filter(({ category }) => category === "Adult");
    const rooms = roomsOf(p, id);
    const label = name.trim() || "Each family";
    if (!adults.length) issues.push(`${label} needs at least one adult.`);
    // V4 · E: no occupancy rules; a family may book a room just for its children.
    if (!isVariantE() && !isVariantQ() && rooms.length > adults.length) issues.push(`${label} cannot have more rooms than adults.`);
    if (rooms.length && people.some(({ id }) => !inRoom.has(id))) issues.push(`Assign every traveller in ${label} to a room.`);
    if (payerTravellerId && !adults.some(({ id }) => id === payerTravellerId)) issues.push(`Choose an adult in ${label} for payment reminders.`);
  }
  if (p.l?.travellers.some(({ category, age }) => category === "Child" && (!Number.isInteger(age) || age < 0 || age > 17))) {
    issues.push("Enter each child's age.");
  }
  return issues;
}
