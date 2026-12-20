import type { IconName } from "../icons";

/** How a vendor relates to the services it supplies. */
export type VendorType =
  | "direct" | "dmc" | "wholesaler" | "airline" | "hotel-chain"
  | "transporter" | "activity-operator" | "visa-agent";

export interface VendorTypeMeta {
  label: string;
  icon: IconName;
}

/** Canonical vendor-type labels and icons. Use for vendor filters, pickers and record meta. */
export const VENDOR_TYPES: Record<VendorType, VendorTypeMeta> = {
  direct: { label: "Direct supplier", icon: "handshake" },
  dmc: { label: "DMC", icon: "briefcase" },
  wholesaler: { label: "Wholesaler", icon: "warehouse" },
  airline: { label: "Airline", icon: "plane" },
  "hotel-chain": { label: "Hotel chain", icon: "building" },
  transporter: { label: "Transporter", icon: "van" },
  "activity-operator": { label: "Activity operator", icon: "compass" },
  "visa-agent": { label: "Visa agent", icon: "passport" },
};

export const VENDOR_TYPE_IDS = Object.keys(VENDOR_TYPES) as VendorType[];
