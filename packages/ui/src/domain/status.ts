import type { StatusTone } from "../primitives";

export type StatusDomain =
  | "vendor" | "service" | "rateCard" | "booking" | "payment" | "invoice"
  | "task" | "customer" | "query" | "package" | "document" | "ledger" | "member" | "proposal";

export interface StatusMeta {
  /** Sentence-case label shown in the chip. */
  label: string;
  tone: StatusTone;
}

/*
 * Tone rules (from the vendor prototype):
 *   success — the good end state: Active, Published, Confirmed, Settled, Paid, Done, Completed, Won, Verified
 *   warning — work in flight / needs attention soon: Draft, In progress, Part paid, Partially paid, Upcoming, Pending, Quoted, On hold
 *   danger  — broken, late or terminal-negative: Expired, Blocked, Overdue, Cancelled, Rejected, Lost, Failed, Missing, Suspended
 *   info    — live but neutral-positive: Open, New, On trip, To collect, Due, Sent, Lead, Scheduled, Invited
 *   neutral — dormant: Inactive, Archived, Refunded, Void, Deactivated
 */
const MAP = {
  vendor: {
    active: { label: "Active", tone: "success" },
    onboarding: { label: "Onboarding", tone: "info" },
    draft: { label: "Draft", tone: "warning" },
    "setup-incomplete": { label: "Setup incomplete", tone: "warning" },
    inactive: { label: "Inactive", tone: "neutral" },
    archived: { label: "Archived", tone: "neutral" },
    blocked: { label: "Blocked", tone: "danger" },
  },
  service: {
    active: { label: "Active", tone: "success" },
    draft: { label: "Draft", tone: "warning" },
    inactive: { label: "Inactive", tone: "neutral" },
    archived: { label: "Archived", tone: "neutral" },
  },
  rateCard: {
    published: { label: "Published", tone: "success" },
    scheduled: { label: "Scheduled", tone: "info" },
    draft: { label: "Draft", tone: "warning" },
    expired: { label: "Expired", tone: "danger" },
    archived: { label: "Archived", tone: "neutral" },
  },
  booking: {
    pending: { label: "Pending", tone: "warning" },
    confirmed: { label: "Confirmed", tone: "success" },
    upcoming: { label: "Upcoming", tone: "warning" },
    "on-trip": { label: "On trip", tone: "info" },
    completed: { label: "Completed", tone: "success" },
    "on-hold": { label: "On hold", tone: "warning" },
    cancelled: { label: "Cancelled", tone: "danger" },
  },
  payment: {
    "to-collect": { label: "To collect", tone: "info" },
    due: { label: "Due", tone: "info" },
    "part-paid": { label: "Part paid", tone: "warning" },
    paid: { label: "Paid", tone: "success" },
    settled: { label: "Settled", tone: "success" },
    overdue: { label: "Overdue", tone: "danger" },
    failed: { label: "Failed", tone: "danger" },
    refunded: { label: "Refunded", tone: "neutral" },
  },
  invoice: {
    draft: { label: "Draft", tone: "warning" },
    sent: { label: "Sent", tone: "info" },
    "partially-paid": { label: "Partially paid", tone: "warning" },
    paid: { label: "Paid", tone: "success" },
    overdue: { label: "Overdue", tone: "danger" },
    void: { label: "Void", tone: "neutral" },
  },
  task: {
    open: { label: "Open", tone: "info" },
    "in-progress": { label: "In progress", tone: "warning" },
    blocked: { label: "Blocked", tone: "danger" },
    overdue: { label: "Overdue", tone: "danger" },
    done: { label: "Done", tone: "success" },
  },
  customer: {
    lead: { label: "Lead", tone: "info" },
    active: { label: "Active", tone: "success" },
    vip: { label: "VIP", tone: "info" },
    inactive: { label: "Inactive", tone: "neutral" },
    blocked: { label: "Blocked", tone: "danger" },
  },
  query: {
    new: { label: "New", tone: "info" },
    "in-progress": { label: "In progress", tone: "warning" },
    quoted: { label: "Quoted", tone: "warning" },
    "on-hold": { label: "On hold", tone: "warning" },
    won: { label: "Won", tone: "success" },
    lost: { label: "Lost", tone: "danger" },
  },
  package: {
    published: { label: "Published", tone: "success" },
    draft: { label: "Draft", tone: "warning" },
    archived: { label: "Archived", tone: "neutral" },
  },
  // Covers a single document (verified, valid…) and a traveller's readiness roll-up (ready, action-needed…).
  document: {
    verified: { label: "Verified", tone: "success" },
    valid: { label: "Valid", tone: "success" },
    ready: { label: "Ready", tone: "success" },
    pending: { label: "Pending", tone: "warning" },
    "expiring-soon": { label: "Expiring soon", tone: "warning" },
    "action-needed": { label: "Action needed", tone: "warning" },
    expired: { label: "Expired", tone: "danger" },
    missing: { label: "Missing", tone: "danger" },
    rejected: { label: "Rejected", tone: "danger" },
  },
  // Customer ledger entry kinds (from the agency's side): credit = payment received.
  ledger: {
    credit: { label: "Credit", tone: "success" },
    debit: { label: "Debit", tone: "info" },
    refund: { label: "Refund", tone: "warning" },
    adjustment: { label: "Adjustment", tone: "neutral" },
  },
  // Workspace team members (Settings › Team).
  member: {
    active: { label: "Active", tone: "success" },
    invited: { label: "Invited", tone: "info" },
    deactivated: { label: "Deactivated", tone: "neutral" },
    suspended: { label: "Suspended", tone: "danger" },
  },
  // Proposals sent from a query (experimental, since 1.0.0-rc.0): expired = superseded when another proposal wins or the query is lost.
  proposal: {
    draft: { label: "Draft", tone: "warning" },
    sent: { label: "Sent", tone: "info" },
    viewed: { label: "Viewed", tone: "info" },
    accepted: { label: "Accepted", tone: "success" },
    declined: { label: "Declined", tone: "danger" },
    expired: { label: "Expired", tone: "neutral" },
  },
} as const satisfies Record<StatusDomain, Record<string, StatusMeta>>;

/** Known status keys for a domain (kebab-case), e.g. `StatusKey<"booking">` = "confirmed" | "on-trip" | … */
export type StatusKey<D extends StatusDomain> = Extract<keyof (typeof MAP)[D], string>;

/**
 * Canonical status → label + tone per domain. Keys are kebab-case.
 * Render with `StatusBadge`; read with `statusMeta()` (which normalises and falls back).
 */
export const STATUS_MAP: Record<StatusDomain, Readonly<Record<string, StatusMeta>>> = MAP;

/** Status domains in display order. */
export const STATUS_DOMAINS = Object.keys(MAP) as StatusDomain[];

/** "On trip", "on_trip", "ON-TRIP", "onTrip" → "on-trip". */
export function normalizeStatusKey(status: string): string {
  return status
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
}

/**
 * Label and tone for a status. Accepts the kebab key or any casing/spacing of it.
 * Unknown statuses fall back to a sentence-cased label with the `neutral` tone
 * (never throws, never guesses a colour).
 */
export function statusMeta(domain: StatusDomain, status: string): StatusMeta {
  const key = normalizeStatusKey(status);
  const known = STATUS_MAP[domain]?.[key];
  if (known) return known;
  const words = key.split("-").filter(Boolean).join(" ");
  const label = words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
  return { label, tone: "neutral" };
}
