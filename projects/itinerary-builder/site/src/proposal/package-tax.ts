import type { OperationalProposal } from "./l-types";

export function isInternationalTrip(proposal: OperationalProposal) {
  // Destination names cover older saved examples without an explicit classification.
  return proposal.requirements?.destinationType === "International" ||
    /\b(?:Bali|Indonesia|Singapore|Thailand|Vietnam|Maldives|Dubai|Nepal|Bhutan|Sri Lanka|Malaysia)\b/i.test(
      [proposal.destination, ...proposal.days.map(({ location }) => location)].join(" "),
    );
}

export function proposalTcsRate(proposal: OperationalProposal, eligiblePackage: boolean) {
  if (!eligiblePackage || !isInternationalTrip(proposal) || proposal.updated.slice(0, 10) < (proposal.pricing?.tcsEffectiveFrom ?? "2026-04-01")) return 0;
  const configured = proposal.pricing?.tcsPercent ?? 2;
  return Number.isFinite(configured) ? Math.max(0, Math.min(100, configured)) : 0;
}
