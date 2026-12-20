import { bVersion } from "./variant";
import type { FrozenVersion, OperationalProposal } from "./l-types";
import { publicInventoryCopy } from "./l-inventory";
import { customerPreviewLayout } from "./customer-preview-layouts";
import type { CustomerProposalDocument } from "./v4b/contracts";
import { visibleCustomTerms } from "./v4n/n-terms-model";

export function sharedCustomerDocument(document: CustomerProposalDocument): CustomerProposalDocument {
  const customTerms = visibleCustomTerms(document.customTerms);
  if (customTerms !== document.customTerms) document = { ...document, customTerms };
  if (!document.customerLayout) return document;
  return {
    ...document,
    customerLayout: customerPreviewLayout(document.customerLayout),
    terms: publicInventoryCopy(document.terms),
    days: document.days.map((day) => ({
      ...day,
      services: day.services.map((service) => {
        const description = publicInventoryCopy(service.description);
        const legacyBaliFlight = service.type === "Flight" && description.includes(" | ") &&
          description.startsWith("Sample return flight quotation for BLR–DPS–BLR");
        return {
          ...service,
          ...(service.customerStay?.roomType === "Confirmed supplier room" && {
            customerStay: { ...service.customerStay, roomType: "As quoted" },
          }),
          description: legacyBaliFlight
            ? "BLR → DPS → BLR · Economy · Up to 1 stop · 20 kg checked baggage"
            : description.split(" | ").map((part) => part.trim()).filter(Boolean).join(" · "),
        };
      }),
    })),
  };
}
export async function proposalRequest(path: string, body?: unknown) {
  const response = await fetch(`${import.meta.env.BASE_URL}api/proposal-l/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) throw new Error("Proposal sharing requires the local proposal server. This static preview cannot publish customer links.");
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Proposal server is unavailable.");
  return result;
}
export async function publishVersion(
  p: OperationalProposal,
  v: FrozenVersion,
): Promise<FrozenVersion> {
  if (v.revoked || v.supersededBy)
    throw new Error("Only the current version can be published.");
  const optionPricing = v.commercial?.optionPricing === true;
  const pricingVersion = v.commercial?.customerPricingVersion ?? "z";
  if (optionPricing && (!v.document.tiers?.length || !v.document.tiers.every((tier) =>
    tier.priceBreakdown.status === "ready" && tier.quote.total > 0 && tier.quote.total === v.commercial?.tiers?.[tier.id]?.sellingTotal)))
    throw new Error("Complete costing before sharing a proposal option.");
  const result = await proposalRequest("publish", {
    proposalId: p.id,
    versionId: v.id,
    number: v.number,
    expires: v.expires,
    document: sharedCustomerDocument(v.document),
    ...(v.document.tiers?.length && { variant: "B" }),
    ...(optionPricing && { version: pricingVersion }),
  });
  const url = new URL("proposal.html", location.href);
  url.search = `?version=${optionPricing ? pricingVersion : result.variantB ? bVersion() : "l"}&share=${result.token}`;
  return {
    ...v,
    share: { token: result.token, url: url.href, sentAt: result.published },
  };
}
export async function syncResponses(
  id: string,
): Promise<Record<string, NonNullable<FrozenVersion["response"]>>> {
  return proposalRequest(`responses?proposal=${encodeURIComponent(id)}`);
}
export async function revokePublished(v: FrozenVersion) {
  if (v.share) await proposalRequest(`${v.share.token}/revoke`, {});
}
