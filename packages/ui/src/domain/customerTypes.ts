import type { IconName } from "../icons";

/** How a customer buys from the agency. */
export type CustomerType = "b2c" | "b2b" | "sub-agent" | "corporate";

export interface CustomerTypeMeta {
  label: string;
  icon: IconName;
}

/** Canonical customer-type labels and icons (list tabs, filters, record meta). */
export const CUSTOMER_TYPES: Record<CustomerType, CustomerTypeMeta> = {
  b2c: { label: "B2C", icon: "user" },
  b2b: { label: "B2B agent", icon: "handshake" },
  "sub-agent": { label: "Sub-agent", icon: "users" },
  corporate: { label: "Corporate", icon: "building" },
};

export const CUSTOMER_TYPE_IDS = Object.keys(CUSTOMER_TYPES) as CustomerType[];

/** Sample agency configuration used by reference fixtures, not a product-wide tier policy. */
export type CustomerTier = "platinum" | "gold" | "silver" | "bronze";

export interface CustomerTierMeta {
  label: string;
  /** 1 = highest. Use for sorting, never for colour. */
  rank: number;
}

/** Example names and ranks only. Real agencies store their own names, colours and ordering. */
export const CUSTOMER_TIERS: Record<CustomerTier, CustomerTierMeta> = {
  platinum: { label: "Platinum", rank: 1 },
  gold: { label: "Gold", rank: 2 },
  silver: { label: "Silver", rank: 3 },
  bronze: { label: "Bronze", rank: 4 },
};

export const CUSTOMER_TIER_IDS = Object.keys(CUSTOMER_TIERS) as CustomerTier[];

/** Dates the agency tracks per customer/traveller for reminders. */
export type ImportantDateType = "birthday" | "anniversary" | "passport-expiry" | "visa-expiry" | "custom";

export interface ImportantDateTypeMeta {
  label: string;
  icon: IconName;
}

export const IMPORTANT_DATE_TYPES: Record<ImportantDateType, ImportantDateTypeMeta> = {
  birthday: { label: "Birthday", icon: "cake" },
  anniversary: { label: "Anniversary", icon: "heart" },
  "passport-expiry": { label: "Passport expiry", icon: "passport" },
  "visa-expiry": { label: "Visa expiry", icon: "id-card" },
  custom: { label: "Custom date", icon: "calendar" },
};

export const IMPORTANT_DATE_TYPE_IDS = Object.keys(IMPORTANT_DATE_TYPES) as ImportantDateType[];
