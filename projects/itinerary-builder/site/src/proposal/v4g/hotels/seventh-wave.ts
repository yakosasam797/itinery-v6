/**
 * Seventh Wave tariff sheets (Wayanad Village Resort, The Blossom Resort), 1 April 2022 – 31 March 2023.
 * Each category prints three columns: Rack (+ GST), Non-commissionable (+ GST) and a Final rate per room
 * per night. The Final rate is the column we buy at; the other two are kept for reference.
 */
import type {
  MealPlanCode, OccupantSupplement, RateCardG, RateCell, RoomTypeG, SeasonG, SpecialSupplement, SupplierNote,
} from "../rate-card-types";

/** [rack, non-commissionable, final] exactly as printed, plus the printed GST % when it is not 12. */
export type Triple = [rack: number, nonCommissionable: number, final: number, gstPercent?: number];

export interface SevenRoom {
  id: string;
  name: string;
  rates: Partial<Record<"normal" | "peak", Partial<Record<MealPlanCode, Triple>>>>;
}

/** Seasons shared by both sheets: "Not applicable from 1st to 31st May, 30th Sep - 8th Oct, 22nd Oct-30th Oct, Dec 21 – 31". */
export const sevenSeasons: SeasonG[] = [
  {
    id: "normal", name: "Normal tariff", kind: "normal",
    asWritten: "Applicable tariff from 1st April to 31st March 2023 (not applicable 1st to 31st May, 30th Sep - 8th Oct, 22nd Oct-30th Oct, Dec 21 – 31)",
    windows: [
      { from: "2022-04-01", to: "2022-04-30" },
      { from: "2022-06-01", to: "2022-09-29" },
      { from: "2022-10-09", to: "2022-10-21" },
      { from: "2022-10-31", to: "2022-12-20" },
      { from: "2023-01-01", to: "2023-03-31" },
    ],
  },
  {
    id: "peak", name: "Peak dates", kind: "peak",
    asWritten: "Peak Dates Tariff (Applicable from 1st to 31st May, 30 Sep-8th Oct, 22nd Oct – 30th Oct)",
    windows: [
      { from: "2022-05-01", to: "2022-05-31" },
      { from: "2022-09-30", to: "2022-10-08" },
      { from: "2022-10-22", to: "2022-10-30" },
    ],
  },
];

export const gstCheckNote = (amount: number, nonCommissionable: number, percent: number) =>
  `Final ${amount} ≠ non-commissionable ${nonCommissionable} + ${percent}% GST (${Math.round(nonCommissionable * (1 + percent / 100))}); stored as printed.`;

function cell([rack, nonCommissionable, amount, percent = 12]: Triple): RateCell {
  // Most Final rates equal the non-commissionable rate plus GST; flag the ones that do not.
  const off = Math.abs(nonCommissionable * (1 + percent / 100) - amount) > 2;
  return { amount, rack, nonCommissionable, ...(off && { flag: gstCheckNote(amount, nonCommissionable, percent) }) };
}

function sevenRoomType(room: SevenRoom): RoomTypeG {
  const rates: RoomTypeG["rates"] = {};
  for (const seasonId of ["normal", "peak"] as const) {
    for (const [meal, triple] of Object.entries(room.rates[seasonId] ?? {}) as Array<[MealPlanCode, Triple]>) {
      (rates[meal] ??= {})[seasonId] = cell(triple);
    }
  }
  return {
    id: room.id,
    name: room.name,
    basis: "single-double",
    bedConfiguration: "unspecified",
    policy: { includedOccupancy: 2, minorsAlone: "unknown", extraBedAllowed: "unknown" },
    rates,
  };
}

/** Per meal plan and season: [extra child, extra adult]. */
export type ExtraPerson = Partial<Record<"normal" | "peak", Partial<Record<MealPlanCode, [child: number, adult: number]>>>>;

function sevenSupplements(extra: ExtraPerson, complimentary: string, unit: [child: string, adult: string]): OccupantSupplement[] {
  const amounts = (index: 0 | 1) => (["normal", "peak"] as const).flatMap((seasonId) =>
    (Object.entries(extra[seasonId] ?? {}) as Array<[MealPlanCode, [number, number]]>)
      .map(([meal, pair]) => ({ seasonIds: [seasonId], mealPlans: [meal], amount: pair[index] })));
  return [
    {
      id: "extra-child", kind: "extra-child", label: "Extra Child (6 - 11 years)",
      ageBand: { minAge: 6, maxAge: 11, asWritten: "6 - 11 years" },
      appliesTo: "any", bed: "unspecified", amounts: amounts(0),
      note: `${unit[0]}. The sheet does not say whether an extra bed comes with it.`,
    },
    {
      id: "extra-adult", kind: "extra-adult", label: "Extra Adult (12 year plus)",
      ageBand: { minAge: 12, asWritten: "12 year plus" },
      appliesTo: "any", bed: "unspecified", amounts: amounts(1),
      note: `${unit[1]}. The sheet does not say whether an extra bed comes with it.`,
    },
    {
      id: "complimentary-under-6", kind: "complimentary-child", label: complimentary,
      ageBand: { maxAge: 6, maxInclusive: false, asWritten: "below 6 years" },
      appliesTo: "children", bed: "no-bed", amounts: [{ amount: 0 }],
      maxCount: 1, maxCountScope: "not-stated",
      note: "\"01 child\": the sheet does not say per room or per booking.",
    },
  ];
}

const decemberSpecials: SpecialSupplement[] = [
  {
    id: "dec-24", name: "24th December", dates: [{ from: "2022-12-24", to: "2022-12-24" }],
    asWritten: "24th December – INR 2500 per person extra, Child-INR 1500 per child extra",
    charges: [{ per: "adult", amount: 2500 }, { per: "child", amount: 1500 }],
  },
  {
    id: "dec-31", name: "31st December", dates: [{ from: "2022-12-31", to: "2022-12-31" }],
    asWritten: "31st December – INR 2500 per person extra, Child-INR 1500 per child extra",
    charges: [{ per: "adult", amount: 2500 }, { per: "child", amount: 1500 }],
  },
];

const sharedNotes: SupplierNote[] = [
  {
    id: "extra-bed", kind: "ambiguity", needsConfirmation: true,
    text: "Extra Child and Extra Adult are priced, but the sheet never says an extra bed is provided.",
  },
  {
    id: "dec-gap", kind: "ambiguity", needsConfirmation: true,
    text: "21–31 December has no rate: excluded from the normal tariff, not listed under Peak Dates. The 24 Dec and 31 Dec supplements fall inside this gap.",
  },
  { id: "stale", kind: "stale", needsConfirmation: true, text: "Tariff valid 1 April 2022 – 31 March 2023; ask for the current sheet." },
  { id: "change", kind: "manual-confirmation", needsConfirmation: true, text: "Rates can be changed without prior notice." },
  {
    id: "minors", kind: "ambiguity", needsConfirmation: true,
    text: "Maximum occupancy, minimum adults and minors-alone rules are not printed.",
  },
];

interface SevenSheet {
  slug: string;
  name: string;
  city: string;
  region: string;
  file: string;
  rooms: SevenRoom[];
  extra: ExtraPerson;
  complimentary: string;
  unit: [child: string, adult: string];
  priced: string;
  rack: string;
  nonCommissionable: string;
  inclusions: string[];
  cancellationPolicy: string[];
  notes: SupplierNote[];
}

function sevenCard(sheet: SevenSheet): RateCardG {
  return {
    id: `g-${sheet.slug}`,
    template: "g-1",
    revision: 1,
    hotel: { id: `g-hotel-${sheet.slug}`, name: sheet.name, city: sheet.city, region: sheet.region, country: "India" },
    vendor: { id: `g-vendor-${sheet.slug}`, name: "Seventh Wave", code: `V-${sheet.slug.toUpperCase()}` },
    source: { file: sheet.file, title: `${sheet.name} tariff, 1st April to 31st March 2023`, confirmed: false },
    currency: "INR",
    validity: { from: "2022-04-01", to: "2023-03-31", asWritten: "Applicable tariff from 1st April to 31st March 2023" },
    seasons: sevenSeasons,
    unpriced: [{
      from: "2022-12-21", to: "2022-12-31", kind: "no-rate",
      reason: "Excluded from the normal tariff (\"Dec 21 – 31. Peak date rates will apply\") but missing from the Peak Dates list.",
    }],
    mealPlans: (["CPAI", "MAPAI", "APAI"] as const).filter((meal) => sheet.rooms.some(({ rates }) => rates.normal?.[meal] || rates.peak?.[meal])),
    adultFromAge: 12,
    roomTypes: sheet.rooms.map(sevenRoomType),
    supplements: sevenSupplements(sheet.extra, sheet.complimentary, sheet.unit),
    specialSupplements: decemberSpecials,
    priceColumns: {
      priced: {
        asWritten: sheet.priced,
        tax: {
          mode: "gst-inclusive", ratePercent: 12, confirmed: false,
          note: "Final rates match the non-commissionable rate + GST (4464 × 1.12 = 5000); the sheet does not say GST is included.",
        },
      },
      rack: { asWritten: sheet.rack, tax: { mode: "rack-plus-gst", note: "Printed \"+ GST\"" } },
      nonCommissionable: { asWritten: sheet.nonCommissionable, tax: { mode: "gst-extra", note: "Printed \"+ GST\"" } },
    },
    inclusions: sheet.inclusions,
    paymentTerms: [],
    cancellationPolicy: sheet.cancellationPolicy,
    checkIn: "1:00 pm",
    checkOut: "11:00 am",
    extras: [],
    notes: [...sharedNotes, ...sheet.notes],
    manualConfirmation: ["Rates can be changed without prior notice.", "Children travelling without an adult in their room."],
  };
}

export const wayanad = sevenCard({
  slug: "wayanad-village",
  name: "Wayanad Village Resort",
  city: "Wayanad",
  region: "Kerala",
  file: "wayanad-village.pdf",
  rooms: [
    { id: "silver", name: "Silver Cottage", rates: {
      normal: { CPAI: [5200, 4464, 5000], MAPAI: [6200, 5357, 6000], APAI: [7200, 6250, 7000] },
      peak: { CPAI: [6000, 4910, 5500], MAPAI: [7000, 5804, 6500], APAI: [8000, 6696, 7500] },
    } },
    { id: "gold", name: "Gold Cottage", rates: {
      normal: { CPAI: [6000, 5179, 5800], MAPAI: [7000, 6071, 6800], APAI: [8000, 6964, 7800] },
      peak: { CPAI: [6800, 5625, 6300], MAPAI: [7800, 6518, 7300], APAI: [8800, 7411, 8300] },
    } },
    { id: "platinum", name: "Platinum Cottage", rates: {
      normal: { CPAI: [6800, 5893, 6600], MAPAI: [7800, 6786, 7600], APAI: [8800, 7500, 8400] },
      peak: { CPAI: [7600, 6339, 7100], MAPAI: [8600, 7232, 8100], APAI: [9600, 7712, 9100] },
    } },
    { id: "palladium", name: "Palladium Cottage", rates: {
      normal: { CPAI: [7600, 6607, 7400], MAPAI: [8600, 7500, 8400], APAI: [9600, 7966, 9400] },
      peak: { CPAI: [8400, 7054, 7900], MAPAI: [9400, 7542, 8900], APAI: [10400, 8390, 9900] },
    } },
  ],
  extra: {
    normal: { CPAI: [700, 1000], MAPAI: [1000, 1500], APAI: [1300, 2000] },
    peak: { CPAI: [700, 1000], MAPAI: [1000, 1500], APAI: [1300, 2000] },
  },
  complimentary: "01 child below 6 years will be complimentary (without extra bed)",
  unit: ["INR … per child per night", "INR … per person per night"],
  priced: "Final Rate (Per Room Per Night)",
  rack: "Rack Rate Per Room Per night",
  nonCommissionable: "Non-commissionable Rate Per Room Per Night",
  inclusions: [
    "Check in - 1:00 pm & Checkout – 11:00 am",
    "Rates are per room per night on single/double occupancy",
    "Welcome drink on arrival",
    "Plan meals will be provided only at the restaurant",
    "01 child below 6 years will be complimentary (without extra bed)",
    "Usage of swimming pool",
    "Usage of children play area",
    "Usage of games room",
    "Wi-fi in common areas and room",
    "Complimentary bonfire (Subject to weather condition)",
  ],
  cancellationPolicy: ["14 days prior to check in 100% retention applicable"],
  notes: [{
    id: "gst-check", kind: "ambiguity", needsConfirmation: true,
    text: "Four Final rates do not equal non-commissionable + 12% GST: Palladium APAI (normal 9400), Palladium MAPAI (peak 8900), Platinum APAI (peak 9100), Palladium APAI (peak 9900).",
  }],
});

export const blossom = sevenCard({
  slug: "blossom",
  name: "The Blossom Resort",
  city: "Not stated",
  region: "Not stated",
  file: "blossom.pdf",
  rooms: [
    { id: "hill-view", name: "Hill View", rates: {
      normal: { CPAI: [5200, 4464, 5000], MAPAI: [6000, 5000, 5600], APAI: [6500, 5536, 6200] },
      peak: { MAPAI: [6500, 6116, 6850], APAI: [7000, 6652, 7450] },
    } },
    { id: "one-bed-garden", name: "One Bed Garden", rates: {
      normal: { CPAI: [6000, 5179, 5800], MAPAI: [6800, 5714, 6400], APAI: [7000, 6250, 7000] },
      peak: { MAPAI: [7000, 6830, 7650], APAI: [7499, 7366, 8250] },
    } },
    { id: "suite", name: "Suite", rates: {
      normal: { CPAI: [6800, 5893, 6600], MAPAI: [7600, 6429, 7200], APAI: [7499, 6964, 7800] },
      peak: { MAPAI: [7499, 7500, 8400], APAI: [8000, 7669, 9050, 18] },
    } },
  ],
  extra: {
    normal: { CPAI: [600, 1200], MAPAI: [800, 1500], APAI: [1000, 2000] },
    peak: { MAPAI: [800, 1500], APAI: [1000, 2000] },
  },
  complimentary: "01 child below 06 years complimentary (without extra bed)",
  unit: ["… Per Child per night", "… Per adult per night"],
  priced: "Final Rate (Per room per Night)",
  rack: "Rack Rate Per room per Night- GST Extra",
  nonCommissionable: "Non-Commissionable rate- GST Extra",
  inclusions: [
    "Check in -1:00 PM & Check out – 11:00 AM",
    "Rates are per room per night on single/double Occupancy",
    "Welcome drink on arrival",
    "Plan meals will be provided only at the restaurant",
    "01 child below 06 years complimentary (without extra bed)",
    "Usage of swimming pool and Indoor games",
    "Wi-Fi in common areas and rooms",
  ],
  cancellationPolicy: [
    "100 percent cancellation charges will be levied if cancelled in between 15 day(s) before check-in date and before on check-in date",
    "Free Cancellation if cancelled in between booking date and 15 day(s) before check-in date",
  ],
  notes: [
    {
      id: "location", kind: "ambiguity", needsConfirmation: true,
      text: "The sheet prints no city or address. Location must be confirmed before this hotel can match a destination.",
    },
    {
      id: "peak-cpai", kind: "info", needsConfirmation: false,
      text: "Peak Dates Tariff prints MAPAI and APAI only: no CPAI rate on peak dates.",
    },
    {
      id: "gst-18", kind: "ambiguity", needsConfirmation: true,
      text: "Suite prints 18% GST on two cells (MAPAI rack 7600 + 18 %, peak APAI 8000 + 18 % and 7669 + 18 %); every other cell is 12%.",
    },
    {
      id: "suite-rack", kind: "ambiguity", needsConfirmation: true,
      text: "Suite APAI rack 7499 is lower than its MAPAI rack 7600, and peak MAPAI non-commissionable (7500) is above its rack (7499).",
    },
    {
      id: "same-as-wayanad", kind: "info", needsConfirmation: false,
      text: "CPAI rows repeat Wayanad Village Resort's Silver, Gold and Platinum CPAI numbers exactly.",
    },
  ],
});
