import { defaultTaxFor } from "../tax";
import type {
  DateRange,
  Pricing,
  RateCard,
  RateCardSnapshot,
  SupplyKind,
  Vendor,
} from "../types";

export const fy: DateRange = { from: "2026-04-01", to: "2027-03-31" };
export const winter: DateRange = { from: "2026-10-01", to: fy.to };
export const range = (from: string, to = from): DateRange => ({ from, to });

export function vendor(
  id: string,
  name: string,
  roles: SupplyKind[],
  details: Partial<Vendor> = {},
): Vendor {
  return {
    id,
    name,
    roles,
    code: "V-" + id.toUpperCase(),
    city: "Kochi",
    country: "India",
    regionsServed: ["Kerala"],
    contactName: "",
    phone: "",
    email: "",
    categories: roles,
    ...details,
  };
}

export function fixtureCard(
  id: string,
  code: string,
  vendorId: string,
  supplierId: string,
  name: string,
  pricing: Pricing,
  dates: DateRange,
  overrides: Partial<
    Pick<RateCard, "markupPercent" | "tax" | "notes" | "source">
  > = {},
): RateCard {
  const snapshot = {
    id,
    code,
    vendorId,
    supplierId,
    name,
    kind: pricing.kind,
    pricing,
    currency: "INR",
    validFrom: dates.from,
    validTo: dates.to,
    yearLabel: "2026–27",
    tax: defaultTaxFor(pricing.kind),
    markupPercent: 0,
    notes: "",
    source: {
      reference: "Vendor CRM v17-C reference fixture",
      confirmed: false,
      illustrative: true,
    },
    ...overrides,
  } as RateCardSnapshot;
  return {
    ...snapshot,
    revision: 1,
    history: [
      {
        revision: 1,
        who: "Vimal Joseph",
        when: "2026-11-23T00:00:00.000Z",
        summary: "Created rate card",
        changedFields: Object.keys(snapshot),
        previousSnapshot: null,
      },
    ],
  };
}
