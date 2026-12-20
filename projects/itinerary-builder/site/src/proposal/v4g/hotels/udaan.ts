/**
 * Udaan Hotels & Resorts B2B rate charts, 2025-2026. Every sheet shares one layout: a "Season" and a
 * "Low season" page, each room type with DOUBLE (or 4-PAX) × EPAI/CPAI/MAPAI/APAI, an extra-mattress
 * column (12 yrs+) that may read N/A, and CNB (5 - 12). Numbers are transcribed exactly.
 */
import type {
  MealPlanCode, OccupantSupplement, RateCardG, RoomTypeG, SeasonG, SupplementAmount, SupplierNote,
} from "../rate-card-types";

export type MealRow = Partial<Record<MealPlanCode, number>>;
/** EPAI, CPAI, MAPAI, APAI in sheet order. */
export const four = (EPAI: number, CPAI: number, MAPAI: number, APAI: number): MealRow => ({ EPAI, CPAI, MAPAI, APAI });
/** MAPAI and APAI only (Tashi Gakhil prints no EPAI or CPAI rows). */
export const mapApOnly = (MAPAI: number, APAI: number): MealRow => ({ MAPAI, APAI });

export interface UdaanRoom {
  id: string;
  name: string;
  /** The printed room count, e.g. "15" from "STANDARD ROOM ( 15 )". */
  count: string;
  basis: "double" | "4-pax";
  season: MealRow;
  low: MealRow;
  extra: { season: MealRow | "n/a"; low: MealRow | "n/a" };
  cnb: { season: MealRow; low: MealRow };
  /** Room-type notes, e.g. a printed typo. */
  notes?: SupplierNote[];
  /** Cells whose printed value looks wrong: [season id, meal plan, flag text]. */
  flags?: Array<[seasonId: "season" | "low", meal: MealPlanCode, text: string]>;
}

export const udaanVendor = {
  name: "Udaan Hotels & Resorts",
  phone: "(91) 9555 033 033",
  email: "reservation@udaanhotels.com",
  address: "2nd Mile, Sevoke Road, Siliguri, West Bengal - 734001",
};

export const udaanSeasons: SeasonG[] = [
  {
    id: "season", name: "Season", kind: "season",
    asWritten: "01st April - 30th June · 25th Sept - 05th Oct · 15th Oct - 25th Oct · 16th Dec - 04th Jan",
    windows: [
      { from: "2025-04-01", to: "2025-06-30" },
      { from: "2025-09-25", to: "2025-10-05" },
      { from: "2025-10-15", to: "2025-10-25" },
      { from: "2025-12-16", to: "2026-01-04" },
    ],
  },
  {
    id: "low", name: "Low season", kind: "low",
    asWritten: "01st July - 24th Sept · 06th Oct - 14th Oct · 26th Oct - 15th Dec · 05th Jan - 31st March",
    windows: [
      { from: "2025-07-01", to: "2025-09-24" },
      { from: "2025-10-06", to: "2025-10-14" },
      { from: "2025-10-26", to: "2025-12-15" },
      { from: "2026-01-05", to: "2026-03-31" },
    ],
  },
];

const meals = (row: MealRow) => Object.keys(row) as MealPlanCode[];

function cells(rows: Array<[seasonId: string, row: MealRow | "n/a"]>, roomTypeId: string): SupplementAmount[] {
  return rows.flatMap(([seasonId, row]): SupplementAmount[] => row === "n/a"
    ? [{ roomTypeIds: [roomTypeId], seasonIds: [seasonId], amount: "n/a" }]
    : meals(row).map((meal) => ({ roomTypeIds: [roomTypeId], seasonIds: [seasonId], mealPlans: [meal], amount: row[meal]! })));
}

function roomType(room: UdaanRoom): RoomTypeG {
  const rates: RoomTypeG["rates"] = {};
  for (const [seasonId, row] of [["season", room.season], ["low", room.low]] as const) {
    for (const meal of meals(row)) {
      const flag = room.flags?.find(([s, m]) => s === seasonId && m === meal)?.[2];
      (rates[meal] ??= {})[seasonId] = { amount: row[meal]!, ...(flag && { flag }) };
    }
  }
  // N/A in every season means the room takes no extra bed; a per-season N/A is enforced by the amount.
  const noExtra = room.extra.season === "n/a" && room.extra.low === "n/a";
  return {
    id: room.id,
    name: room.name,
    inventoryNote: `${room.count} rooms (as printed)`,
    basis: room.basis,
    bedConfiguration: "unspecified",
    policy: {
      includedOccupancy: room.basis === "4-pax" ? 4 : 2,
      minorsAlone: "unknown",
      extraBedAllowed: !noExtra,
    },
    rates,
    ...(room.notes && { notes: room.notes }),
  };
}

export interface UdaanSheet {
  slug: string;
  name: string;
  city: string;
  region: string;
  file: string;
  /** Column label exactly as printed: "EXTRA MATTRESS 12 YRS+", "EXTRA MATTRESS 12 +" or "EXTRA BED". */
  extraLabel: string;
  /** The extra column's kind and age band as printed. */
  extra: { kind: "extra-mattress" | "extra-bed"; minAge?: number };
  cnbLabel: string;
  rooms: UdaanRoom[];
  notes?: SupplierNote[];
}

export function udaanCard(sheet: UdaanSheet): RateCardG {
  const extra: OccupantSupplement = {
    id: "extra", kind: sheet.extra.kind, label: sheet.extraLabel,
    ...(sheet.extra.minAge !== undefined
      ? { ageBand: { minAge: sheet.extra.minAge, asWritten: `${sheet.extra.minAge} yrs+` } }
      : {}),
    appliesTo: "any",
    bed: sheet.extra.kind,
    amounts: sheet.rooms.flatMap((room) => cells([["season", room.extra.season], ["low", room.extra.low]], room.id)),
    ...(sheet.extra.minAge === undefined && { note: "The sheet prints no age band for the extra bed." }),
  };
  const cnb: OccupantSupplement = {
    id: "cnb", kind: "cnb", label: sheet.cnbLabel,
    ageBand: { minAge: 5, maxAge: 12, asWritten: "5 - 12" },
    appliesTo: "any", bed: "no-bed",
    amounts: sheet.rooms.flatMap((room) => cells([["season", room.cnb.season], ["low", room.cnb.low]], room.id)),
  };
  const mealPlans = (["EPAI", "CPAI", "MAPAI", "APAI"] as const)
    .filter((meal) => sheet.rooms.some((room) => room.season[meal] !== undefined || room.low[meal] !== undefined));
  return {
    id: `g-${sheet.slug}`,
    template: "g-1",
    revision: 1,
    hotel: { id: `g-hotel-${sheet.slug}`, name: sheet.name, city: sheet.city, region: sheet.region, country: "India" },
    vendor: { id: `g-vendor-${sheet.slug}`, code: `V-${sheet.slug.toUpperCase()}`, ...udaanVendor },
    source: { file: sheet.file, title: "Season / Low season B2B rate chart 2025-2026", confirmed: false },
    currency: "INR",
    validity: { from: "2025-04-01", to: "2026-03-31", asWritten: "2025-2026" },
    seasons: udaanSeasons,
    unpriced: [],
    mealPlans,
    ...(sheet.extra.minAge !== undefined && { adultFromAge: sheet.extra.minAge }),
    roomTypes: sheet.rooms.map(roomType),
    supplements: [extra, cnb],
    specialSupplements: [],
    priceColumns: {
      priced: {
        asWritten: "B2B rate chart (DOUBLE / 4-PAX per room per night)",
        tax: { mode: "not-stated", note: "The sheet prints no GST or tax line." },
      },
    },
    inclusions: [],
    paymentTerms: [],
    cancellationPolicy: [],
    extras: [],
    notes: [
      {
        id: "years", kind: "info", needsConfirmation: false,
        text: "The sheet heads its windows \"2025-2026\" without years per window: April–December read as 2025, January–March as 2026.",
      },
      {
        id: "under-5", kind: "ambiguity", needsConfirmation: true,
        text: "No rule for children under 5 (CNB starts at 5) and no child-with-bed rate under 12.",
      },
      {
        id: "max-occupancy", kind: "ambiguity", needsConfirmation: true,
        text: "Maximum occupancy, minimum adults and minors-alone rules are not printed.",
      },
      {
        id: "terms", kind: "info", needsConfirmation: true,
        text: "No inclusions, check-in times, payment or cancellation terms on the sheet.",
      },
      ...(sheet.notes ?? []),
    ],
    manualConfirmation: [
      "Children travelling without an adult in their room.",
      "More than one extra guest in a room.",
    ],
  };
}

export const woodberry = udaanCard({
  slug: "woodberry-gangtok",
  name: "Woodberry Hotel & Spa",
  city: "Gangtok",
  region: "Sikkim",
  file: "woodberry-gangtok.pdf",
  extraLabel: "EXTRA MATTRESS 12 YRS+",
  extra: { kind: "extra-mattress", minAge: 12 },
  cnbLabel: "CNB ( 5 - 12 )",
  rooms: [
    {
      id: "standard", name: "Standard Room", count: "15", basis: "double",
      season: four(4000, 4500, 6000, 7500), low: four(2000, 2500, 4000, 5500),
      extra: { season: "n/a", low: "n/a" },
      cnb: { season: four(700, 1000, 1500, 2000), low: four(700, 1000, 1500, 2000) },
    },
    {
      id: "premium", name: "Premium Room", count: "23", basis: "double",
      season: four(4500, 5000, 6500, 8000), low: four(2500, 3000, 4500, 6000),
      extra: { season: four(1000, 1500, 2000, 2500), low: four(1000, 1500, 2000, 2500) },
      cnb: { season: four(700, 1000, 1500, 2000), low: four(700, 1000, 1500, 2000) },
    },
    {
      id: "family", name: "Family Room", count: "03", basis: "double",
      season: four(5000, 5500, 7000, 8500), low: four(3000, 3500, 5000, 6500),
      extra: { season: four(1000, 1500, 2000, 2500), low: four(1000, 1500, 2000, 2500) },
      cnb: { season: four(700, 1000, 1500, 2000), low: four(700, 1000, 1500, 2000) },
    },
    {
      id: "luxury-view-balcony", name: "Luxury View Balcony Room", count: "06", basis: "double",
      season: four(6500, 7000, 8500, 10000), low: four(3500, 4000, 5500, 7000),
      extra: { season: four(1000, 1500, 2000, 2500), low: four(1000, 1500, 2000, 2500) },
      cnb: { season: four(700, 1000, 1500, 2000), low: four(700, 1000, 1500, 2000) },
    },
  ],
  notes: [
    {
      id: "family-basis", kind: "info", needsConfirmation: false,
      text: "Family Room is priced DOUBLE (two guests), not 4-PAX.",
    },
  ],
});
