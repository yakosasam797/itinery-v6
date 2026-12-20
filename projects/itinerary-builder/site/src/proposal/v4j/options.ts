/**
 * V4 · J options (tiers), made obvious: add an option as a copy of another or blank, make one item different in
 * one option, and merge it back. Built on V4 · B's tiers model; J adds blank options, keeps a stay's hotel
 * records when an item is forked, and names each option's version of an item for the quiet marker.
 */
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { addTier, forkService, isOptionArrangement, mergeTierGroup, recommendedTierOf, tiersOf } from "../v4b/tiers-model";
import type { ProposalTier } from "../v4b/contracts";
import { isVariantAL, isVariantO, isVariantR } from "../variant";
import { withoutService } from "../itinerary-timeline-model";
import { copyCommercialOption, moveCommercialLine } from "../v4o/commercial";

export interface NewOption {
  name: string;
  /** An option id to copy, or "blank". */
  from: string;
  note?: string;
}

/** A blank arrangement option keeps the shared itinerary and starts with its own empty stays and transfers. */
export function addOption(p: OperationalProposal, option: NewOption): OperationalProposal {
  if (option.from !== "blank") {
    const next = addTier(p, { name: option.name, note: option.note, sourceTierId: option.from });
    const created = next.tiers!.at(-1)!;
    return isVariantO() || p.commercialOptions ? copyCommercialOption(p, next, option.from, created.id) : next;
  }
  const before = tiersOf(p).map(({ id }) => id);
  const next = addTier(p, { name: option.name, note: option.note, sourceTierId: recommendedTierOf(p).id });
  const created = next.tiers!.find(({ id }) => !before.includes(id))!;
  const arrangementOptions = isVariantAL();
  return {
    ...next,
    days: next.days.map((day) => ({
      ...day,
      services: day.services.map((service) => {
        if (arrangementOptions && !isOptionArrangement(service)) return service;
        const ids = service.tierIds ?? next.tiers!.map(({ id }) => id);
        const without = ids.filter((id) => id !== created.id);
        // Nothing existed only in the new option, so `without` is never empty.
        return { ...service, tierIds: without };
      }),
    })),
  };
}

function copyRecord<T>(entries: Record<string, T> | undefined, from: string, to: string) {
  return entries && Object.hasOwn(entries, from) ? { ...entries, [to]: { ...structuredClone(entries[from]), serviceId: to } } : entries;
}

/** "Make different in {option}": the item gets its own copy in that option, hotel records included. */
export function makeDifferentIn(p: OperationalProposal, serviceId: string, tierId: string) {
  if (isVariantAL()) {
    const service = allServices(p).find(({ id }) => id === serviceId);
    if (service && !isOptionArrangement(service)) return { proposal: p, service };
  }
  const result = forkService(p, serviceId, tierId);
  if (result.service.id === serviceId) return result;
  const id = result.service.id;
  const r = isVariantR();
  const hotel = p.jHotels?.[serviceId];
  const facts = result.proposal.operations?.facts[id];
  const selection = result.proposal.l?.selections[id];
  const proposal = {
    ...result.proposal,
    ...(!r && p.gStays?.[serviceId] && { gStays: copyRecord(result.proposal.gStays, serviceId, id) }),
    ...(hotel && { jHotels: r ? {
      ...result.proposal.jHotels,
      [id]: { serviceId: id, hotelKey: hotel.hotelKey, hotelName: hotel.hotelName,
        source: "on-request" as const, status: "not-asked" as const, history: [], note: hotel.note },
    } : copyRecord(result.proposal.jHotels, serviceId, id) }),
    ...(r && facts && result.proposal.operations && { operations: {
      ...result.proposal.operations, facts: { ...result.proposal.operations.facts, [id]: { ...facts, confirmation: "To confirm" as const } },
    } }),
    ...(r && selection?.manual?.confirmed && result.proposal.l && { l: {
      ...result.proposal.l,
      selections: { ...result.proposal.l.selections, [id]: { ...selection, manual: { ...selection.manual, confirmed: false } } },
    } }),
  };
  if (!isVariantO() && !p.commercialOptions) return { ...result, proposal };
  const withLines = {
    ...proposal,
    days: proposal.days.map((day) => ({
      ...day,
      plan: day.plan?.flatMap((line) => line.serviceId === serviceId
        ? [line, { ...line, id: uid(), serviceId: id }] : [line]),
    })),
    ...(!r && p.lBookings?.[serviceId] && { lBookings: {
      ...p.lBookings, [id]: structuredClone(p.lBookings[serviceId]),
    } }),
  };
  return { ...result, proposal: moveCommercialLine(withLines, tierId, serviceId, id) };
}

export function removeOptionService(p: OperationalProposal, dayId: string, serviceId: string, requested: string | null) {
  const tier = tiersOf(p).find(({ id }) => id === requested) ?? recommendedTierOf(p);
  const { proposal, service } = makeDifferentIn(p, serviceId, tier.id);
  const shared = isVariantAL() && !isOptionArrangement(service);
  const removed = new Set([service.id]);
  if (shared && service.tierGroup) for (const candidate of allServices(proposal)) {
    if (candidate.tierGroup === service.tierGroup && !isOptionArrangement(candidate)) removed.add(candidate.id);
  }
  const source = removed.size > 1 ? sameInAllOptions(proposal, service.id) : proposal;
  const patch = withoutService(source, dayId, service.id);
  const exclude = <T>(entries?: Record<string, T>) =>
    entries && Object.fromEntries(Object.entries(entries).filter(([id]) => !removed.has(id)));
  return {
    ...source, ...patch,
    days: patch.days!.map((day) => day.id === dayId || removed.size > 1
      ? { ...day, plan: day.plan?.filter((line) => !line.serviceId || !removed.has(line.serviceId)) } : day),
    lBookings: exclude(source.lBookings),
    gStays: exclude(source.gStays),
    jHotels: exclude(source.jHotels),
  };
}

/** "Same in all options": keep this version everywhere and drop the other options' versions. */
export function sameInAllOptions(p: OperationalProposal, serviceId: string): OperationalProposal {
  const service = allServices(p).find(({ id }) => id === serviceId);
  const removed = new Set(service?.tierGroup ? allServices(p).filter(({ id, tierGroup }) => id !== serviceId && tierGroup === service.tierGroup).map(({ id }) => id) : []);
  const next = mergeTierGroup(p, serviceId);
  const prune = <T>(entries?: Record<string, T>) => entries && Object.fromEntries(Object.entries(entries).filter(([id]) => !removed.has(id)));
  return removed.size ? { ...next, gStays: prune(next.gStays), jHotels: prune(next.jHotels) } : next;
}

const allServices = (p: OperationalProposal) => p.days.flatMap(({ services }) => services);

export interface OptionVersion {
  tier: ProposalTier;
  service: Service;
}

/** Each option's version of an item that differs between options, in option order. Empty when it's the same everywhere. */
export function optionVersions(p: OperationalProposal, service: Service): OptionVersion[] {
  const tiers = tiersOf(p);
  if (tiers.length < 2 || !service.tierGroup) return [];
  const group = allServices(p).filter(({ tierGroup, id }) => tierGroup === service.tierGroup || id === service.tierGroup);
  return tiers.flatMap((tier) => {
    const match = group.find(({ tierIds }) => !tierIds || tierIds.includes(tier.id));
    return match ? [{ tier, service: match }] : [];
  });
}

/** "Comfort · Alpine Resort · Premium · Woodberry" for the quiet marker, or "" when the item is the same everywhere. */
export function optionMarker(p: OperationalProposal, service: Service): string {
  const versions = optionVersions(p, service);
  return versions.length > 1 ? versions.map(({ tier, service: s }) => `${tier.name} · ${s.title}`).join("  ·  ") : "";
}

/** Who an item is in: the option names, or "All options". */
export function membershipLabel(p: OperationalProposal, service: Service): string {
  const tiers = tiersOf(p);
  if (tiers.length < 2 || !service.tierIds || service.tierIds.length === tiers.length) return "All options";
  return tiers.filter(({ id }) => service.tierIds!.includes(id)).map(({ name }) => name).join(", ");
}

export function renameOption(p: OperationalProposal, tierId: string, name: string): OperationalProposal {
  return { ...p, tiers: tiersOf(p).map((tier) => tier.id === tierId ? { ...tier, name: name.trim() } : tier) };
}
