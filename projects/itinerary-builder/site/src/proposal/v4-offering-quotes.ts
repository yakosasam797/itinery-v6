import type { QuoteRequest, SupplyData } from "../supply";
import { addInventoryLine } from "./l-inventory";
import type { InventoryService, OperationalProposal } from "./l-types";
import type { Service } from "./model";
import { resolveV4Rate, supplySupplierFor, v4RateBlockers } from "./v4-rate-quotes";

export interface VendorCatalogContext {
  proposal: OperationalProposal;
  supply: SupplyData;
  dayId: string;
  replaceId?: string;
}

export interface VendorOfferingQuote {
  location?: string;
  country?: string;
  starRating?: number;
  sellingPrice: number | null;
  currency: string;
  request?: QuoteRequest;
  option?: string;
  mealPlan?: string;
  reason?: string;
  needsRoomReview?: boolean;
}

export function quoteVendorOffering(
  { proposal, supply, dayId }: VendorCatalogContext,
  offering: Service,
  inventory: InventoryService[],
): VendorOfferingQuote {
  // A temporary line follows the same setup and price rules as adding the service.
  const draft = {
    ...proposal,
    ...addInventoryLine(proposal, offering, dayId, {
      inventory,
      serviceId: offering.id,
      preserveVendor: true,
    }),
  };
  const service = draft.days.find(({ id }) => id === dayId)?.services.find(({ id }) => id === offering.id);
  const rate = service && resolveV4Rate(draft, service, supply, undefined, { now: proposal.updated });
  const pin = rate?.pin;
  const card = supply.rateCards.find(({ id }) => id === pin?.cardId);
  const supplier = supplySupplierFor(offering, supply, card?.supplierId);
  const request = pin?.request;
  let option = pin?.roomType;
  if (request?.kind === "transport" && card?.kind === "transport") {
    const vehicle = card.pricing.vehicles.find(({ id }) => id === request.vehicleId);
    const route =
      card.pricing.method === "fixed-transfer" &&
      card.pricing.routes.find(({ id }) => id === request.routeId);
    const local =
      card.pricing.method === "local-package" &&
      card.pricing.packages.find(({ id }) => id === request.packageId);
    option = [vehicle?.name, route ? `${route.from} to ${route.to}` : local ? local.name : undefined]
      .filter(Boolean)
      .join(" · ");
  } else if (request?.kind === "activity" && card?.kind === "activity") {
    option = card.pricing.options.find(({ id }) => id === request.optionId)?.name;
  } else if (request?.kind === "visa" && card?.kind === "visa") {
    option = card.pricing.products.find(({ id }) => id === request.productId)?.name;
  }
  const blockers = rate ? v4RateBlockers(rate) : [];
  const roomingIssue = pin?.result.roomingIssues?.find(({ message }) => blockers.includes(message));
  return {
    location: supplier?.location || supplier?.city || supplier?.country,
    country: supplier?.country,
    starRating: supplier?.kind === "stay" ? supplier.starRating : undefined,
    sellingPrice: pin?.result.status === "priced" && !blockers.length ? pin.result.sellEstimate : null,
    currency: pin?.result.currency ?? card?.currency ?? "INR",
    request,
    option,
    mealPlan: pin?.mealPlan,
    reason: (roomingIssue?.message ?? blockers[0])?.replace(/^No rate card covers /, "No saved price for "),
    needsRoomReview: request?.kind === "stay" &&
      (Boolean(roomingIssue) || blockers.includes("Assign each traveller to exactly one room.")),
  };
}
