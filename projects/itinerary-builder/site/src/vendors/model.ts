import { createFormatters } from "@paryatech/format";
import { SERVICE_TYPES, type AvatarTone, type ServiceType } from "@paryatech/ui";
import {
  rateCardStatus,
  type RateCard,
  type Supplier,
  type SupplyData,
  type SupplyKind,
  type TransportMethod,
  type Vendor,
} from "../supply";

export const kinds = ["stay", "transport", "activity", "visa"] as const;
export const serviceTypes: Record<SupplyKind, ServiceType> = {
  stay: "accommodation",
  transport: "transport",
  activity: "activity",
  visa: "visa",
};
export const families = {
  stay: {
    ...SERVICE_TYPES.accommodation,
    tone: "work",
    label: "Accommodation",
    description: "Hotels, resorts, villas and houseboats",
  },
  transport: {
    ...SERVICE_TYPES.transport,
    tone: "channel",
    label: "Transport",
    description: "Cabs, tempo travellers and coaches",
  },
  activity: {
    ...SERVICE_TYPES.activity,
    tone: "person",
    label: "Activities",
    description: "Tours, tickets and experiences",
  },
  visa: {
    ...SERVICE_TYPES.visa,
    tone: "neutral",
    label: "Visa",
    description: "Visa products for one destination",
  },
} satisfies Record<
  SupplyKind,
  { label: string; icon: typeof SERVICE_TYPES.accommodation.icon; tone: AvatarTone; description: string }
>;

export const transportMethods: Record<TransportMethod, string> = {
  "fixed-transfer": "Fixed routes",
  "local-package": "Local packages",
  "outstation-km": "Outstation",
  "daily-hire": "Daily hire",
};

export type VendorDetails = Vendor & {
  state?: string;
  type?: string;
  contactRole?: string;
  whatsapp?: string;
  inactive?: boolean;
  createdAt?: string;
  updatedAt?: string;
};
export type SupplierDetails = Supplier & {
  propertyType?: string;
  checkIn?: string;
  checkOut?: string;
  adultAge?: number;
  childFrom?: number;
  childTo?: number;
  infantAge?: number;
  serviceAreas?: string[];
  methods?: TransportMethod[];
  meetingPoint?: string;
};
export type EditorCard = RateCard & { notOffered?: string[]; taxReason?: string };

export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => crypto.randomUUID();
export const countryOptions = [
  { value: "IN", label: "India" },
  { value: "ID", label: "Indonesia" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "TH", label: "Thailand" },
  { value: "SG", label: "Singapore" },
];
export function countryCode(country?: string) {
  const normalized = country?.trim().toLowerCase();
  return (
    countryOptions.find(
      ({ value, label }) => normalized === value.toLowerCase() || normalized === label.toLowerCase(),
    )?.value ?? country
  );
}
export const countryLabel = (country: string) =>
  countryOptions.find(({ value }) => value === countryCode(country))?.label ?? country;
export const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const dates = createFormatters();
const dateParts = (date: string) => {
  const [, month, year] = dates.date(date).split(" ");
  return { month, year };
};
export const fullValidity = (from: string, to: string) => dates.date(from) + " – " + dates.date(to);
export const shortValidity = (from: string, to: string) => {
  const first = dateParts(from);
  const last = dateParts(to);
  return first.month + " " + first.year.slice(2) + " – " + last.month + " " + last.year.slice(2);
};
export function yearLabel(from: string, to: string) {
  const first = dateParts(from);
  const last = dateParts(to);
  if (from.endsWith("-04-01") && to === (Number(first.year) + 1) + "-03-31")
    return first.year + "–" + last.year.slice(2);
  if (first.year === last.year) {
    if (from.endsWith("-01-01") && to.endsWith("-12-31")) return first.year;
    return (first.month === last.month ? first.month : first.month + "–" + last.month) + " " + last.year;
  }
  return first.month + " " + first.year.slice(2) + "–" + last.month + " " + last.year.slice(2);
}
export function cardName(card: RateCard, supplier?: Supplier) {
  const label = yearLabel(card.validFrom, card.validTo);
  if (card.name.endsWith(" " + label) && !/\btariff\b/i.test(card.name))
    return card.name.slice(0, -label.length).trimEnd().replace(/\s*·$/, "") + " " + label;
  const base = /\btariff\b/i.test(card.name) ? (supplier?.name ?? families[card.kind].label) :
    card.name.replace(/\s*·?\s*\d{4}(?:[–-]\d{2})?$/, "");
  return base + " " + label;
}
export const dayMs = 86400000;
export const ordinal = (date: string) => Math.round(Date.parse(date + "T00:00:00Z") / dayMs);
export const civil = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10);
export function nextYear(date: string) {
  const year = Number(date.slice(0, 4)) + 1;
  const rest = date.slice(4);
  const next = year + rest;
  return rest === "-02-29" && civil(ordinal(next)) !== next ? year + "-02-28" : next;
}
export const vendorSuppliers = (data: SupplyData, vendorId: string) =>
  data.suppliers.filter((supplier) =>
    data.links.some((link) => link.vendorId === vendorId && link.supplierId === supplier.id),
  );
export const successor = (card: RateCard, cards: readonly RateCard[]) =>
  cards.find(
    (other) =>
      other.id !== card.id &&
      other.supplierId === card.supplierId &&
      other.vendorId === card.vendorId &&
      other.validFrom <= nextYear(card.validTo) &&
      other.validTo >= nextYear(card.validFrom) &&
      (card.pricing.kind !== "transport" ||
        other.pricing.kind !== "transport" ||
        card.pricing.method === other.pricing.method),
  );
export function daysUntilEnd(card: RateCard, cards: readonly RateCard[]) {
  const days = ordinal(card.validTo) - ordinal(today());
  return rateCardStatus(card).status === "Active" && days <= 45 && !successor(card, cards) ? days : undefined;
}
export function nextCode(prefix: string, codes: string[]) {
  const numbers = codes
    .filter((code) => code.startsWith(prefix))
    .map((code) => Number(code.slice(prefix.length)))
    .filter(Number.isFinite);
  return prefix + String(Math.max(0, ...numbers) + 1).padStart(4, "0");
}
export const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;
