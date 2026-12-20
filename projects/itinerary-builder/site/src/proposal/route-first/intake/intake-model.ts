import type { RouteFirstFamilyRequest } from "../handoff";
import type { ProposalVehicle } from "../vehicles";
export type { RouteFirstFamilyRequest } from "../handoff";

export interface ProposalDraft {
  leadName: string;
  phone: string;
  email: string;
  destination: string;
  adults: string;
  children: string;
  infants: string;
  childAges: string[];
  childIds?: (string | undefined)[];
  rooms: string;
  adultExtraBeds: string;
  childExtraBeds: string;
  childrenWithoutBed: string;
  route: string;
  startingLocation: string;
  transport?: ProposalVehicle[];
  families?: RouteFirstFamilyRequest[];
  startDate: string;
  endDate: string;
  assignee: string;
  assignees?: string[];
}

export type ProposalErrors = Partial<Record<keyof ProposalDraft, string>>;
export type ProposalFamilyErrors = Partial<Record<keyof RouteFirstFamilyRequest, string>>;

const DAY_MS = 86_400_000;
export const MAX_CHILDREN = 999;
export const PROPOSAL_TRIP_AGES = { childMin: 2, adultMin: 12 } as const;

function dateTimestamp(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value) ? timestamp : null;
}

export function getTripDays(start: string, end: string): number | null {
  const first = dateTimestamp(start);
  const last = dateTimestamp(end);
  if (first === null || last === null || last < first) return null;
  return (last - first) / DAY_MS + 1;
}

export function getEndDate(start: string, nights?: number): string {
  const first = dateTimestamp(start);
  if (first === null || nights === undefined || !Number.isSafeInteger(nights) || nights < 0) return "";
  const end = new Date(first + nights * DAY_MS);
  return Number.isFinite(end.valueOf()) && end.getUTCFullYear() <= 9999 ? end.toISOString().slice(0, 10) : "";
}

export function setChildCount(draft: ProposalDraft, value: string): ProposalDraft {
  const count = Number(value);
  if (!/^\d+$/.test(value) || count > MAX_CHILDREN) return { ...draft, children: value };
  return {
    ...draft,
    children: value,
    childAges: Array.from({ length: count }, (_, index) => draft.childAges[index] ?? ""),
    ...(draft.childIds && { childIds: Array.from({ length: count }, (_, index) => draft.childIds?.[index]) }),
  };
}

export function isProposalChildAge(age: string, practicalIntake = false): boolean {
  return /^\d+$/.test(age) && (practicalIntake
    ? Number(age) >= PROPOSAL_TRIP_AGES.childMin && Number(age) < PROPOSAL_TRIP_AGES.adultMin
    : Number(age) <= 17);
}

/** Source queries may still put infants and ages 12–17 in the child list. */
export function withTripAgeBands(draft: ProposalDraft): ProposalDraft {
  let adults = Number(draft.adults);
  let infants = Number(draft.infants);
  const childAges = draft.childAges.filter((age) => {
    if (!isProposalChildAge(age) || isProposalChildAge(age, true)) return true;
    if (Number(age) < PROPOSAL_TRIP_AGES.childMin) infants++;
    else adults++;
    return false;
  });
  return { ...draft, adults: String(adults), infants: String(infants), children: String(childAges.length), childAges };
}

const counts = {
  adults: "the number of adults",
  children: "the number of children",
  infants: "the number of infants",
  rooms: "the number of rooms",
  adultExtraBeds: "the number of adult extra beds",
  childExtraBeds: "the number of child extra beds",
  childrenWithoutBed: "the number of children without a bed",
} as const;

function countValue(value: string): number | null {
  const count = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(count) ? count : null;
}

type RoomCounts = Pick<ProposalDraft, "rooms" | "adults" | "children" | "adultExtraBeds" | "childExtraBeds" | "childrenWithoutBed">;

export function getProposalRoomErrors(draft: RoomCounts): Partial<Record<keyof RoomCounts, string>> {
  const errors: Partial<Record<keyof RoomCounts, string>> = {};
  const rooms = countValue(draft.rooms);
  const adults = countValue(draft.adults);
  const children = countValue(draft.children);
  const adultExtraBeds = countValue(draft.adultExtraBeds);
  const childExtraBeds = countValue(draft.childExtraBeds);
  const childrenWithoutBed = countValue(draft.childrenWithoutBed);

  if (rooms === 0 && [adultExtraBeds, childExtraBeds, childrenWithoutBed].some((count) => count !== null && count > 0)) {
    errors.rooms = "Enter at least one room for these bed arrangements.";
  }
  if (adults !== null && adultExtraBeds !== null && adultExtraBeds > adults) {
    errors.adultExtraBeds = "Adult extra beds cannot exceed the number of adults.";
  }
  if (children !== null && childExtraBeds !== null && childExtraBeds > children) {
    errors.childExtraBeds = "Child extra beds cannot exceed the number of children.";
  } else if (children !== null && childExtraBeds !== null && childrenWithoutBed !== null && childExtraBeds + childrenWithoutBed > children) {
    errors.childrenWithoutBed = "Children with an extra bed and without a bed cannot exceed the number of children.";
  }
  return errors;
}

export const FAMILY_COUNT_FIELDS = ["adults", "infants", "rooms", "adultExtraBeds", "childExtraBeds", "childrenWithoutBed"] as const;

export function setProposalFamilies(draft: ProposalDraft, families: RouteFirstFamilyRequest[]): ProposalDraft {
  if (!families.length) return { ...draft, families: undefined };
  const childAges = families.flatMap((family) => family.childAges);
  const childIds = families.some((family) => family.childIds)
    ? families.flatMap((family) => family.childAges.map((_, index) => family.childIds?.[index]))
    : undefined;
  const totals = Object.fromEntries(FAMILY_COUNT_FIELDS.map((field) => [
    field, String(families.reduce((total, family) => total + (countValue(family[field]) ?? 0), 0)),
  ])) as Pick<ProposalDraft, typeof FAMILY_COUNT_FIELDS[number]>;
  return { ...draft, ...totals, children: String(childAges.length), childAges, ...(childIds && { childIds }), families };
}

export function getProposalFamilyErrors(families: readonly RouteFirstFamilyRequest[], submitted: boolean, practicalIntake = false) {
  const roomsPlanned = families.some((family) => Number(family.rooms) > 0);
  const names = families.map(({ name }) => name.trim().toLowerCase());
  return families.map((family, index): ProposalFamilyErrors => {
    const children = family.childAges.length;
    const errors: ProposalFamilyErrors = getProposalRoomErrors({ ...family, children: String(children) });
    const name = names[index];
    if (submitted && !name) errors.name = "Enter a family name.";
    if (name && names.indexOf(name) !== names.lastIndexOf(name)) errors.name = "Use a different name for each family.";
    if (submitted && Number(family.adults) < 1) errors.adults = "Enter at least one adult for this family.";
    if (submitted && family.childAges.some((age) => !isProposalChildAge(age, practicalIntake))) errors.childAges = "Select each child's age.";
    if (submitted && roomsPlanned && Number(family.rooms) === 0) errors.rooms = "Enter rooms for each family, or set all rooms to zero.";
    if (Number(family.rooms) > Number(family.adults) + children) errors.rooms = "Rooms cannot exceed the adults and children in this family.";
    return errors;
  });
}

export function validateProposalDraft(draft: ProposalDraft, routeMode: "stops" | "endpoints" = "stops", practicalIntake = false): ProposalErrors {
  const errors: ProposalErrors = getProposalRoomErrors(draft);
  if (!draft.leadName.trim()) errors.leadName = "Enter the lead passenger’s name.";
  const phone = draft.phone.trim();
  if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
    errors.phone = "Enter a valid phone number.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) errors.email = "Enter a valid email address.";
  if (!draft.destination.trim()) errors.destination = "Enter a destination.";

  for (const field of Object.keys(counts) as (keyof typeof counts)[]) {
    if (countValue(draft[field]) === null) {
      errors[field] = `Enter ${counts[field]} as a whole number.`;
    }
  }
  const children = Number(draft.children);
  if (children > MAX_CHILDREN) errors.children = `Enter ${MAX_CHILDREN} children or fewer.`;
  if (!errors.children && (draft.childAges.length !== children || draft.childAges.some((age) => !isProposalChildAge(age, practicalIntake)))) {
    errors.childAges = practicalIntake ? "Enter each child’s age in years (2–11)." : "Enter each child’s age in years (0–17).";
  }
  if (!errors.adults && !errors.children && !errors.infants && Number(draft.adults) + children + Number(draft.infants) === 0) {
    errors.adults = "Enter at least one traveller.";
  }
  if (draft.families && getProposalFamilyErrors(draft.families, true, practicalIntake).some((family) => Object.keys(family).length > 0)) {
    errors.families = "Check the highlighted family details.";
  }
  if (routeMode === "stops" && !draft.route.trim()) {
    errors.route = "Enter the route in travel order.";
  }
  if (dateTimestamp(draft.startDate) === null) errors.startDate = "Enter a start date.";
  if (dateTimestamp(draft.endDate) === null) errors.endDate = "Enter an end date.";
  else if (!errors.startDate && getTripDays(draft.startDate, draft.endDate) === null) errors.endDate = "End date must be on or after the start date.";
  return errors;
}
