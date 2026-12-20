import type { SupplyData, RateCardFor, SupplierFor, Vendor } from "../../supply";
import type { OperationalProposal } from "../l-types";
import { nRajasthanProposal } from "../v4n/n-demo";

export const oRajasthanId = "v4o-rajasthan";
export const isOExample = (proposal: Pick<OperationalProposal, "id">) => proposal.id === oRajasthanId;

export function oRajasthanProposal(): OperationalProposal {
  const proposal = nRajasthanProposal();
  return {
    ...proposal,
    id: oRajasthanId,
    queryId: "QRY-V4O-RAJ",
    days: proposal.days.map((day) => ({
      ...day,
      services: day.services.map((service) => service.inventoryItemId === "raj-jai-airport"
        ? { ...service, vehicle: { type: "Sedan", seats: 4, bags: 2, ac: true } } : service),
    })),
    commercialOptions: {},
  };
}

const vendor: Vendor = {
  id: "demo-pink-courtyard", code: "V-DEMO-JAI", name: "Pink Courtyard Haveli",
  city: "Jaipur", country: "India", regionsServed: ["Rajasthan"],
  contactName: "Reservations", phone: "", email: "", categories: ["Hotel"], roles: ["stay"],
};
const deluxe = { id: "deluxe", name: "Deluxe Room", baseOccupancy: 2, maxOccupancy: 3, maxExtraBeds: 1 };
const breakfast = { id: "CP", name: "Breakfast included" };
const supplier: SupplierFor<"stay"> = {
  id: "demo-pink-courtyard-stay", name: vendor.name, kind: "stay",
  location: "Old City", city: vendor.city, country: vendor.country,
  description: "Illustrative Jaipur hotel for the proposal costing walkthrough.",
  inventoryItemIds: [], roomTypes: [deluxe], mealPlans: [breakfast],
};
const winter = { from: "2026-10-01", to: "2027-03-31" };
const card: RateCardFor<"stay"> = {
  id: "demo-rajasthan-stay-winter", code: "RC-DEMO-JAI", vendorId: vendor.id, supplierId: supplier.id,
  name: "Pink Courtyard Haveli winter tariff", kind: "stay", currency: "INR",
  validFrom: winter.from, validTo: winter.to, yearLabel: "2026–27",
  tax: { mode: "exempt" }, markupPercent: 0, notes: "Illustrative rate card.",
  source: { reference: "Rajasthan costing walkthrough", confirmed: true, illustrative: true },
  revision: 1, history: [],
  pricing: {
    kind: "stay", roomTypes: [deluxe], mealPlans: [breakfast],
    seasons: [{ id: "winter", name: "Winter", ranges: [winter] }],
    prices: { deluxe: { CP: { winter: 4300 } } },
    singleOccupancyPrices: { deluxe: { CP: { winter: 3900 } } },
    minimumNights: [], supplements: [],
    guestRules: [
      { id: "adult-extra", category: "adult", minAge: 12, bed: "extra-bed", amount: 1250 },
      { id: "child-bed", category: "child", minAge: 2, maxAge: 11, bed: "extra-bed", amount: 1100 },
      { id: "child-no-bed", category: "child", minAge: 2, maxAge: 11, bed: "no-bed", amount: 850 },
      { id: "infant", category: "infant", minAge: 0, maxAge: 1, bed: "existing-bed", amount: 0 },
    ],
  },
};

export function withRajasthanRateCard(supply: SupplyData): SupplyData {
  if (supply.rateCards.some(({ id }) => id === card.id)) return supply;
  return {
    vendors: [...supply.vendors, vendor],
    suppliers: [...supply.suppliers, supplier],
    links: [...supply.links, { id: `${vendor.id}:${supplier.id}`, vendorId: vendor.id, supplierId: supplier.id }],
    rateCards: [...supply.rateCards, card],
  };
}
