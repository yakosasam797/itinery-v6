import { operations } from "../l-model";
import type { FrozenVersion, OperationalProposal } from "../l-types";
import { uid } from "../model";
import { resolvePaymentPlan } from "../v4b/payment-resolve";

function lastVersionNumber(record: OperationalProposal): number {
  return operations(record).versions.reduce((highest, { number }) => Math.max(highest, number), record.versionSequence ?? 0);
}

export const nextProposalVersionNumber = (record: OperationalProposal) => lastVersionNumber(record) + 1;

export function appendSavedVersion(record: OperationalProposal, version: FrozenVersion): OperationalProposal {
  const current = operations(record);
  return { ...record, versionSequence: version.number, operations: { ...current, versions: [...current.versions, version] } };
}

export function duplicateVersionIssue(version: FrozenVersion): string | undefined {
  if (!version.commercial?.proposal) return "This older version has no editable proposal snapshot.";
  if (version.commercial.optionPricing && (!version.document.tiers?.length
    || version.document.tiers.some((tier) => tier.priceBreakdown?.status !== "ready" || tier.quote?.total <= 0
      || version.commercial?.tiers?.[tier.id]?.sellingTotal !== tier.quote.total))) {
    return "This version does not have a complete saved price.";
  }
}

export function duplicateSavedVersion(record: OperationalProposal, versionId: string, now = new Date()): FrozenVersion {
  const source = operations(record).versions.find(({ id }) => id === versionId);
  if (!source) throw new Error("This version is no longer available.");
  const issue = duplicateVersionIssue(source);
  if (issue) throw new Error(issue);

  const created = now.toISOString();
  const expires = new Date(now);
  expires.setUTCDate(expires.getUTCDate() + operations(record).expiryDays);
  const document = structuredClone(source.document);
  delete document.decision;
  delete document.revision;
  if (document.tiers) document.tiers = document.tiers.map((tier) => {
    if (!tier.payments) return tier;
    const { acceptedAt, ...schedule } = tier.payments;
    return { ...tier, payments: resolvePaymentPlan(schedule, { today: created, travelStart: document.start }) };
  });

  return {
    id: uid(),
    number: nextProposalVersionNumber(record),
    parentVersionId: source.id,
    created,
    expires: expires.toISOString(),
    document,
    commercial: source.commercial && { ...structuredClone(source.commercial), captured: created },
  };
}

export function deleteVersionIssue(version: FrozenVersion): string | undefined {
  if (version.response) return "This version has a customer response and is kept in the proposal history.";
  if (version.share) return "This version was shared and is kept in the proposal history.";
}

export function removeSavedVersion(record: OperationalProposal, versionId: string): OperationalProposal {
  const current = operations(record);
  const source = current.versions.find(({ id }) => id === versionId);
  if (!source) throw new Error("This version is no longer available.");
  const issue = deleteVersionIssue(source);
  if (issue) throw new Error(issue);
  const drafts = { ...record.versionDrafts };
  delete drafts[versionId];
  return {
    ...record,
    versionSequence: lastVersionNumber(record),
    versionDrafts: Object.keys(drafts).length ? drafts : undefined,
    operations: { ...current, versions: current.versions.filter(({ id }) => id !== versionId) },
  };
}
