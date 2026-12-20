import type { IconName } from "../icons";

/** Canonical service types a travel business buys from vendors and sells in packages. */
export type ServiceType =
  | "accommodation" | "transport" | "activity" | "flight" | "visa" | "addon"
  | "insurance" | "cruise" | "rail" | "meal" | "guide";

export interface ServiceTypeMeta {
  /** Display label (plural where the prototype uses a category name, e.g. "Activities"). */
  label: string;
  /** The one icon for this type. Never substitute another glyph. */
  icon: IconName;
  /** One line for pickers, filters and agent discovery. */
  description: string;
}

/**
 * The single source of truth for service-type labels and icons. Render with
 * `ServiceTypeLabel` / `ServiceTypeList`; use this map for filter options and pickers.
 * Order is the canonical display order.
 */
export const SERVICE_TYPES: Record<ServiceType, ServiceTypeMeta> = {
  accommodation: { label: "Accommodation", icon: "hotel", description: "Hotels, resorts, homestays and villas — rooms and meal plans." },
  transport: { label: "Transport", icon: "car", description: "Cars, coaches and transfers by road." },
  activity: { label: "Activities", icon: "compass", description: "Sightseeing, tours, experiences and entry tickets." },
  flight: { label: "Flights", icon: "plane", description: "Domestic and international air tickets." },
  visa: { label: "Visa", icon: "id-card", description: "Visa processing and travel documentation." },
  addon: { label: "Add-ons", icon: "package-plus", description: "Extras sold alongside a package: SIM cards, forex, celebrations." },
  insurance: { label: "Insurance", icon: "shield-check", description: "Travel and medical insurance policies." },
  cruise: { label: "Cruise", icon: "ship", description: "Cruises, ferries and houseboats." },
  rail: { label: "Rail", icon: "train", description: "Train tickets and rail passes." },
  meal: { label: "Meals", icon: "utensils", description: "Standalone meals and dining experiences outside a hotel plan." },
  guide: { label: "Guides", icon: "flag", description: "Tour guides, escorts and tour managers." },
};

/** Service types in canonical display order (for iteration, filters and pickers). */
export const SERVICE_TYPE_IDS = Object.keys(SERVICE_TYPES) as ServiceType[];

export function isServiceType(value: string): value is ServiceType {
  return Object.prototype.hasOwnProperty.call(SERVICE_TYPES, value);
}
