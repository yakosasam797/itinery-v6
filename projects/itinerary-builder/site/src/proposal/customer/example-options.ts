import type { PlannerProposal } from "../direction-model";
import { calculatePaymentPlan, defaultSchedule, type CustomerFamilyView, type CustomerProposalDocument, type CustomerTierView } from "../v4b/contracts";
import { itineraryLogistics } from "./customer-itinerary";
import { exampleVehicles } from "./example-stay-media";
import { exampleDaysForTier, examplePriceLine, withExampleForks } from "./example-option-forks";
import { isVariantD, isVariantE } from "../variant";
import { withExampleRoomsE } from "./example-rooms-e";
import { buildPriceBreakdown, type SellingService } from "./price-breakdown";

const families: CustomerFamilyView[] = [
  { id: "maya", name: "Maya's family", people: "1 adult" },
  { id: "arjun", name: "Arjun's family", people: "1 adult" },
];

/** Showcase options follow the same prices and travel dates as their own template example. */
export function withExampleOptions(proposal: PlannerProposal | CustomerProposalDocument): CustomerProposalDocument {
  // V4 · E: two families of ten, priced room by room (already applied when the document has its options).
  if (isVariantE()) return "tiers" in proposal && proposal.tiers?.length ? proposal : withExampleRoomsE(proposal);
  const base = proposal.priceBreakdown;
  if (!base) return proposal;
  const travellers = base.travellers.map((person, index) => ({ ...person, roomNote: `Room ${index + 1}, on their own` }));
  const byTraveller = new Map(travellers.map(({ id }, index) => [id, families[index].id]));
  const travellerIds = travellers.map(({ id }) => id);
  const billing = "per-family";
  // V4 · D: Premium books different hotels and cars (forked services); C keeps one set of services for both.
  const forked = isVariantD() ? withExampleForks(proposal) : undefined;
  const tiers = [false, true].flatMap((premium): CustomerTierView[] => {
    const tierId = premium ? "premium" : "comfort";
    const days = forked ? exampleDaysForTier(forked, tierId).map((day) => ({ ...day, services: day.services.map((service) =>
      service.customerStay ? { ...service, customerStay: { ...service.customerStay, rooms: 2 } } : service) }))
      : proposal.days.map((day) => ({ ...day, services: day.services.map((service) => {
      if (!service.customerStay) return service;
      const roomType = premium
        ? proposal.destination.startsWith("Bali") ? "Premium Pool View" : "Heritage suite"
        : service.customerStay.roomType;
      return { ...service, customerStay: { ...service.customerStay, rooms: 2, roomType } };
    }) }));
    const logistics = itineraryLogistics({ ...proposal, days });
    const stays = logistics.stays.map((stay) => ({ ...stay, familyRooms: families.map(({ id, name }) =>
      ({ familyId: id, name, rooms: 1, extraBeds: [] })) }));
    const staysById = new Map(stays.map((stay) => [stay.id, stay]));
    const upgrade = premium ? 7500 : 0;
    const services: SellingService[] = base.parts.flatMap(({ items }) => items.map((source) => {
      const line = forked && examplePriceLine(source.serviceId, tierId);
      const item = line ? { ...source, serviceId: line.serviceId, title: line.title ?? source.title, total: source.total + line.upgrade } : source;
      const stay = staysById.get(item.serviceId);
      if (!stay && item.total === source.total) return { ...item, rows: item.rows.map((row) => ({ ...row, value: row.amount })) };
      if (!stay) {
        // V4 · D: a Premium upgrade on a shared line (the Rajasthan car) scales its rows so they still add up to it.
        let left = item.total;
        return { ...item, rows: item.rows.map((row, index, rows) => {
          const value = index === rows.length - 1 ? left : Math.round(row.amount * item.total / (source.total || 1));
          left -= value;
          return { ...row, value };
        }) };
      }
      const total = item.total + (line ? 0 : upgrade);
      const first = Math.ceil(total / 2);
      const share = [first, total - first];
      return { ...item, total, detail: [stay.roomType, stay.mealPlan, "2 rooms"].filter(Boolean).join(" · "),
        rows: travellerIds.map((id, index) => ({ text: `Room ${index + 1} · one adult`, value: share[index], travellerIds: [id] })) };
    }));
    const itinerary = services.reduce((sum, { total }) => sum + total, 0);
    const taxPercent = base.taxes[0]?.ratePercent ?? 0;
    const tax = Math.round(itinerary * taxPercent / 100);
    const quote = { itinerary, tax, total: itinerary + tax };
    const priceBreakdown = buildPriceBreakdown({ travellers, services, optional: base.optional, tripBeforeTax: itinerary,
      taxTotal: tax, total: quote.total, taxPercent, tcsPercent: base.tcs?.ratePercent, includedTaxNote: base.includedTaxNote,
      familyAllocation: { families, byTraveller, billing } });
    if (!priceBreakdown?.familyShares) return [];
    const payers = priceBreakdown.familyShares.map(({ familyId, total }, index) =>
      ({ familyId, name: families[index].name, total, tcs: priceBreakdown.tcsByFamily?.[familyId] ?? 0 }));
    const { billing: mode, payers: planned } = calculatePaymentPlan(defaultSchedule, payers, billing, proposal.start);
    const transport = forked ? logistics.transport.map((move) => move.type !== "Transfer" ? move
      : { ...move, detail: move.vehicle?.type === exampleVehicles.suv.vehicle.type ? "Private premium car" : "Private car" })
      : logistics.transport.map((move) => premium && move.type === "Transfer"
      ? { ...move, detail: "Private premium car", ...(move.vehicle ? exampleVehicles.suv : {}) }
      : { ...move, detail: move.type === "Transfer" ? "Private car" : move.detail });
    const differsFrom = !premium ? [] : forked
      ? [...stays.filter(({ tierGroup }) => tierGroup).map(({ location, title }) => `${location}: ${title}`),
        ...transport.some(({ tierGroup }) => tierGroup) ? ["Transfers: private premium SUV"] : []]
      : [...stays.map(({ location, roomType }) => `${location}: ${roomType}`), "Transfers: private premium car"];
    return [{ ...logistics, days, stays, transport, id: tierId, recommended: !premium,
      name: premium ? "Premium" : "Comfort",
      note: premium ? forked ? "Palace and resort stays with a premium SUV" : "Upgraded rooms and a premium car" : "A relaxed trip",
      priceBreakdown, quote, payments: { billing: mode, payers: planned }, differsFrom }];
  });
  return { ...proposal, tiers, families, leadName: "Maya", billing };
}
