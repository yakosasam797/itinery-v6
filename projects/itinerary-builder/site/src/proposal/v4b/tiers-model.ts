import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import type { ForkResult, NewTier, ProposalTier } from "./contracts";
import { defaultSchedule } from "./payment-schedule";
import { isVariantAL } from "../variant";

const implicitTier = (): ProposalTier => ({ id: "base", name: "Standard", schedule: structuredClone(defaultSchedule) });

export function tiersOf(p: OperationalProposal): ProposalTier[] {
  return p.tiers?.length ? p.tiers : [implicitTier()];
}

export function recommendedTierOf(p: OperationalProposal): ProposalTier {
  const tiers = tiersOf(p);
  return tiers.find(({ id }) => id === p.recommendedTierId) ?? tiers[0];
}

export function isOptionArrangement({ type }: Pick<Service, "type">): boolean {
  return type === "Stay" || type === "Transfer" || type === "Train" || type === "Ferry";
}

export function daysForTier(p: OperationalProposal, tierId = recommendedTierOf(p).id): OperationalProposal["days"] {
  if (!p.tiers?.length) return p.days;
  const arrangementOptions = isVariantAL();
  const shared = new Map<string, string>();
  if (arrangementOptions) for (const day of p.days) for (const service of day.services) {
    const group = service.tierGroup;
    if (group && !isOptionArrangement(service) && (!shared.has(group) || service.id === group)) shared.set(group, service.id);
  }
  return p.days.map((day) => ({
    ...day,
    services: day.services.filter((service) => arrangementOptions && !isOptionArrangement(service)
      ? !service.tierGroup || shared.get(service.tierGroup) === service.id
      : !service.tierIds || service.tierIds.includes(tierId)),
  }));
}

export function servicesForTier(p: OperationalProposal, tierId?: string): Service[] {
  return daysForTier(p, tierId).flatMap(({ services }) => services);
}

function copyEntry<T>(entries: Record<string, T> | undefined, from: string, to: string): Record<string, T> | undefined {
  return entries && Object.hasOwn(entries, from) ? { ...entries, [to]: structuredClone(entries[from]) } : entries;
}

function pruneEntries<T>(entries: Record<string, T> | undefined, removed: ReadonlySet<string>): Record<string, T> | undefined {
  return entries && Object.fromEntries(Object.entries(entries).filter(([id]) => !removed.has(id)));
}

function removeServiceData(p: OperationalProposal, removed: ReadonlySet<string>): OperationalProposal {
  if (!removed.size) return p;
  const { l, operations, pricing } = p;
  return {
    ...p,
    ...(l && { l: { ...l, selections: pruneEntries(l.selections, removed)! } }),
    ...(operations && { operations: {
      ...operations,
      rateQuotes: pruneEntries(operations.rateQuotes, removed),
      costings: pruneEntries(operations.costings, removed),
      facts: pruneEntries(operations.facts, removed)!,
      rates: pruneEntries(operations.rates, removed)!,
      ratesReviewed: false,
    } }),
    ...(pricing && { pricing: { ...pricing, serviceMargins: pruneEntries(pricing.serviceMargins, removed)! } }),
  };
}

function withoutMembership({ tierIds: _ids, tierGroup: _group, ...service }: Service): Service {
  return service;
}

export function forkService(p: OperationalProposal, serviceId: string, tierId: string): ForkResult {
  const tiers = tiersOf(p);
  const service = p.days.flatMap(({ services }) => services).find(({ id }) => id === serviceId);
  if (!service || !tiers.some(({ id }) => id === tierId) || (service.tierIds && !service.tierIds.includes(tierId)))
    throw new Error("Choose a service in this option.");
  const otherTiers = (service.tierIds ?? tiers.map(({ id }) => id)).filter((id) => id !== tierId);
  if (!otherTiers.length) return { proposal: p, service };
  const id = uid();
  const tierGroup = service.tierGroup ?? service.id;
  const copy = { ...structuredClone(service), id, tierIds: [tierId], tierGroup };
  const { l, operations, pricing } = p;
  const proposal = {
    ...p,
    days: p.days.map((day) => ({
      ...day,
      services: day.services.flatMap((item) => item.id === serviceId
        ? [{ ...service, tierIds: otherTiers, tierGroup }, copy] : [item]),
    })),
    ...(l && { l: { ...l, selections: copyEntry(l.selections, serviceId, id)! } }),
    ...(operations && { operations: {
      ...operations,
      rateQuotes: copyEntry(operations.rateQuotes, serviceId, id),
      costings: copyEntry(operations.costings, serviceId, id),
      facts: copyEntry(operations.facts, serviceId, id)!,
      rates: copyEntry(operations.rates, serviceId, id)!,
    } }),
    ...(pricing && { pricing: { ...pricing, serviceMargins: copyEntry(pricing.serviceMargins, serviceId, id)! } }),
  };
  return { proposal, service: copy };
}

export function mergeTierGroup(p: OperationalProposal, serviceId: string): OperationalProposal {
  const selected = p.days.flatMap(({ services }) => services).find(({ id }) => id === serviceId);
  if (!selected?.tierIds && !selected?.tierGroup) return p;
  const removed = new Set<string>();
  const days = p.days.map((day) => ({
    ...day,
    services: day.services.flatMap((service) => {
      if (service.id === serviceId) return [withoutMembership(service)];
      if (!selected.tierGroup || service.tierGroup !== selected.tierGroup) return [service];
      removed.add(service.id);
      return [];
    }),
  }));
  return removeServiceData({ ...p, days }, removed);
}

export function addTier(p: OperationalProposal, tier: NewTier): OperationalProposal {
  const tiers = tiersOf(p);
  if (tiers.length >= 4) throw new Error("Up to 4 options are allowed.");
  const name = tier.name.trim();
  if (!name || name.length > 24 || tiers.some((option) => option.name.trim().toLowerCase() === name.toLowerCase()))
    throw new Error("Give each option a different name of 1 to 24 characters.");
  const id = tier.id ?? uid();
  if (!id || tiers.some((option) => option.id === id)) throw new Error("This option already exists.");
  const source = tier.sourceTierId ? tiers.find((option) => option.id === tier.sourceTierId) : recommendedTierOf(p);
  if (!source) throw new Error("Choose an existing option to copy.");
  return {
    ...p,
    tiers: [...tiers, { id, name, note: tier.note?.trim() || undefined, schedule: structuredClone(source.schedule) }],
    recommendedTierId: recommendedTierOf(p).id,
    days: p.days.map((day) => ({
      ...day,
      services: day.services.map((service) => service.tierIds?.includes(source.id)
        ? { ...service, tierIds: [...service.tierIds, id] } : service),
    })),
  };
}

export function duplicateTier(p: OperationalProposal, tierId: string, tier: Omit<NewTier, "sourceTierId">): OperationalProposal {
  const source = tiersOf(p).find(({ id }) => id === tierId);
  return addTier(p, { ...tier, note: tier.note ?? source?.note, sourceTierId: tierId });
}

export function deleteTier(p: OperationalProposal, tierId: string): OperationalProposal {
  const tiers = tiersOf(p).filter(({ id }) => id !== tierId);
  if (!p.tiers?.length || !tiers.length || tiers.length === p.tiers.length) return p;
  const recommendedTierId = tiers.some(({ id }) => id === p.recommendedTierId) ? p.recommendedTierId : tiers[0].id;
  const removed = new Set<string>();
  const remaining = new Set(tiers.map(({ id }) => id));
  const arrangementOptions = isVariantAL();
  const days = p.days.map((day) => ({
    ...day,
    services: day.services.flatMap((service) => {
      if (!service.tierIds || arrangementOptions && !isOptionArrangement(service)) return [service];
      const tierIds = service.tierIds.filter((id) => remaining.has(id));
      if (!tierIds.length) {
        removed.add(service.id);
        return [];
      }
      return [tierIds.length === tiers.length ? withoutMembership(service) : { ...service, tierIds }];
    }),
  }));
  return removeServiceData({ ...p, days, tiers, recommendedTierId }, removed);
}

export function reorderTiers(p: OperationalProposal, tierIds: readonly string[]): OperationalProposal {
  if (!p.tiers?.length || tierIds.length !== p.tiers.length || new Set(tierIds).size !== tierIds.length) return p;
  const tiers = tierIds.flatMap((id) => p.tiers!.filter((tier) => tier.id === id));
  return tiers.length === p.tiers.length ? { ...p, tiers } : p;
}

export function proposalForTier(p: OperationalProposal, tierId?: string): OperationalProposal {
  return p.tiers?.length ? { ...p, days: daysForTier(p, tierId) } : p;
}

export function bookingProposalForTier(p: OperationalProposal, tierId: string): OperationalProposal {
  const selected = tiersOf(p).find(({ id }) => id === tierId);
  if (!selected) throw new Error("Choose the accepted option for this booking.");
  const included = new Set(servicesForTier(p, tierId).map(({ id }) => id));
  const removed = new Set(p.days.flatMap(({ services }) => services).filter(({ id }) => !included.has(id)).map(({ id }) => id));
  const scoped = removeServiceData(proposalForTier(p, tierId), removed);
  return {
    ...scoped,
    tiers: [selected],
    recommendedTierId: tierId,
    days: scoped.days.map((day) => ({ ...day, services: day.services.map(withoutMembership) })),
  };
}
