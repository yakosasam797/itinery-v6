/**
 * Lumino Hotels, Munnar (Emerald Inn, Lumino Dwellings): "Room Tariff with Special Rate", 2022-23.
 * Each sheet prints a Rack Rate on CPAI (+ GST) and Special rates on CPAI and on MAP (Net) for two
 * seasons, an "Extra Bed/Pax" row, child rules "on CPAI" only, and à-la-carte extras.
 */
import type {
  ExtraItem, OccupantSupplement, RateCardG, RoomTypeG, SeasonG, SupplierNote,
} from "../rate-card-types";

const seasons: SeasonG[] = [
  {
    id: "jun-sep", name: "June–September & February–March", kind: "low",
    asWritten: "Room Tariff with Special Rate valid from 01st June 2022 to 30th September 2022 & 1st February 2023 to 31st March 2023",
    windows: [{ from: "2022-06-01", to: "2022-09-30" }, { from: "2023-02-01", to: "2023-03-31" }],
  },
  {
    id: "oct-jan", name: "October–January & April–May", kind: "season",
    asWritten: "Room Tariff with Special Rate valid from 01st October 2022 to 31st January 2023 & 1st April 2022 to 31st May 2022",
    windows: [{ from: "2022-04-01", to: "2022-05-31" }, { from: "2022-10-01", to: "2023-01-31" }],
  },
];

/** [special CPAI, special MAP] per season, plus the rack rate on CPAI. */
interface LuminoRoom {
  id: string;
  name: string;
  basis: "double" | "triple";
  rack: number;
  "jun-sep": [cpai: number, map: number];
  "oct-jan": [cpai: number, map: number];
  inventory: string;
  notes?: SupplierNote[];
}

function roomType(room: LuminoRoom): RoomTypeG {
  const cell = (seasonId: "jun-sep" | "oct-jan", index: 0 | 1) =>
    ({ amount: room[seasonId][index], ...(index === 0 && { rack: room.rack }) });
  return {
    id: room.id,
    name: room.name,
    inventoryNote: room.inventory,
    basis: room.basis,
    bedConfiguration: room.basis === "triple" ? "three-beds" : "unspecified",
    policy: {
      includedOccupancy: room.basis === "triple" ? 3 : 2,
      minorsAlone: "unknown",
      extraBedAllowed: true,
    },
    rates: {
      CPAI: { "jun-sep": cell("jun-sep", 0), "oct-jan": cell("oct-jan", 0) },
      MAPAI: { "jun-sep": cell("jun-sep", 1), "oct-jan": cell("oct-jan", 1) },
    },
    ...(room.notes && { notes: room.notes }),
  };
}

interface LuminoSheet {
  slug: string;
  name: string;
  file: string;
  address: string;
  phone: string;
  email: string;
  rooms: LuminoRoom[];
  /** Extra Bed/Pax: rack, then [CPAI, MAP] per season. */
  extraBed: { rack: number; "jun-sep": [number, number]; "oct-jan": [number, number] };
  meals: [breakfast: number, lunch: number, dinner: number];
  buffet: [breakfast: number, lunchOrDinner: number];
  campFire: string;
  inventory: string;
  notes: SupplierNote[];
}

function childRules(): OccupantSupplement[] {
  return [
    {
      id: "under-6", kind: "complimentary-child", label: "Children below 6 years will be complimentary [Share with Parents]",
      ageBand: { maxAge: 6, maxInclusive: false, asWritten: "below 6 years" },
      appliesTo: "children", bed: "no-bed", amounts: [{ amount: 0 }],
    },
    {
      id: "child-no-bed", kind: "cnb", label: "Children above 6 - 12 years without bed @ Rs. 200/- Net on CPAI",
      ageBand: { minAge: 6, minInclusive: false, maxAge: 12, asWritten: "above 6 - 12 years" },
      appliesTo: "children", bed: "no-bed", amounts: [{ mealPlans: ["CPAI"], amount: 200 }],
      note: "Printed for CPAI only; no MAP rate.",
    },
    {
      id: "child-with-bed", kind: "extra-child", label: "Children above 6 years with bed @ Rs. 400/- Net on CPAI",
      ageBand: { minAge: 6, minInclusive: false, asWritten: "above 6 years" },
      appliesTo: "children", bed: "extra-bed", amounts: [{ mealPlans: ["CPAI"], amount: 400 }],
      note: "Printed for CPAI only; no MAP rate and no upper age.",
    },
  ];
}

function luminoCard(sheet: LuminoSheet): RateCardG {
  const extra: OccupantSupplement = {
    id: "extra-bed-pax", kind: "extra-pax", label: "Extra Bed/Pax", appliesTo: "any", bed: "extra-bed",
    amounts: (["jun-sep", "oct-jan"] as const).flatMap((seasonId) => [
      { seasonIds: [seasonId], mealPlans: ["CPAI" as const], amount: sheet.extraBed[seasonId][0] },
      { seasonIds: [seasonId], mealPlans: ["MAPAI" as const], amount: sheet.extraBed[seasonId][1] },
    ]),
    note: `Rack Rs. ${sheet.extraBed.rack}+ GST on CPAI. No age band printed.`,
  };
  const extras: ExtraItem[] = [
    { name: "Breakfast", amount: sheet.meals[0], asWritten: `Breakfast Rs. ${sheet.meals[0]}/-` },
    { name: "Lunch", amount: sheet.meals[1], asWritten: `Lunch Rs. ${sheet.meals[1]}/-` },
    { name: "Dinner", amount: sheet.meals[2], asWritten: `Dinner Rs. ${sheet.meals[2]}/-` },
    { name: "Flower decoration", amount: 750, asWritten: "Flower decoration @ Rs. 750/- Net per day" },
    { name: "Candle Light Dinner", amount: 900, asWritten: "Candle Light Dinner @ Rs.900/- Net per couple per day" },
    { name: "Honeymoon cake", amount: 500, asWritten: "Honeymoon cake @ Rs. 500/- Net" },
    { name: "Badam Milk", amount: 200, asWritten: "Badam Milk @ Rs. 200/- Net per couple." },
    { name: "Fruit basket", amount: 200, asWritten: "Fruit basket @ Rs. 200/- Net per day" },
    { name: "Homemade Chocolate", amount: 200, asWritten: "Homemade Chocolate @ Rs. 200/- Net per day" },
    { name: "Camp fire", amount: 2500, asWritten: sheet.campFire },
    { name: "Extra buffet breakfast", amount: sheet.buffet[0], asWritten: `Extra buffet breakfast will be @ Rs. ${sheet.buffet[0]}/- Net per person` },
    { name: "Extra buffet Lunch or Dinner", amount: sheet.buffet[1], asWritten: `Extra buffet Lunch or Dinner will be @ Rs. ${sheet.buffet[1]}/- Net per person` },
  ];
  return {
    id: `g-${sheet.slug}`,
    template: "g-1",
    revision: 1,
    hotel: { id: `g-hotel-${sheet.slug}`, name: sheet.name, city: "Munnar", region: "Kerala", country: "India", address: sheet.address },
    vendor: { id: `g-vendor-${sheet.slug}`, name: "Lumino Hotels", code: `V-${sheet.slug.toUpperCase()}`, phone: sheet.phone, email: sheet.email, address: sheet.address },
    source: { file: sheet.file, title: "New Tariff and Special Rates, 2022-23", confirmed: false },
    currency: "INR",
    validity: { from: "2022-04-01", to: "2023-03-31", asWritten: "1st April 2022 to 31st March 2023 (two Special Rate periods)" },
    seasons,
    unpriced: [],
    mealPlans: ["CPAI", "MAPAI"],
    roomTypes: sheet.rooms.map(roomType),
    supplements: [extra, ...childRules()],
    specialSupplements: [{
      id: "christmas-deepavali", name: "Christmas & Deepavali peak hike", dates: "not-stated",
      asWritten: `Christmas & Deepavaly Peak season hike @ Rs.900/- extra per room.`,
      charges: [{ per: "room", amount: 900 }],
    }],
    priceColumns: {
      priced: { asWritten: "Special rate on CPAI / Special rate on MAP (Rs. …/- Net)", tax: { mode: "net", note: "Printed \"Net\"" } },
      rack: { asWritten: "Rack Rate on CPAI", tax: { mode: "rack-plus-gst", note: "Printed \"+ GST\"" } },
    },
    inclusions: [`Inventory: ${sheet.inventory}`, "Multi-cuisine Restaurant"],
    paymentTerms: [
      "Please transfer the advance payment, by UPI (Gpay, Phonepay, Paytm or NEFT to our Bank Account before guest check in.",
      "All payments have to be cleared before the guest check in.",
    ],
    cancellationPolicy: [
      "Cancellation up to 14 days prior to the check in date - No charge",
      "Cancellation between 14 days to 7 days prior to the check in date - 25% of room rate",
      "Cancellation between 7 days to 72 hrs prior to the check in date - 50% of total billing for booked period",
      "Cancellation less than 72 hrs prior to the check in date - 100% of total billing for booked period",
    ],
    checkIn: "12.00 Noon",
    checkOut: "11.30 AM",
    extras,
    notes: [
      { id: "stale", kind: "stale", needsConfirmation: true, text: "Special rates valid April 2022 – March 2023; ask for the current sheet." },
      { id: "map", kind: "info", needsConfirmation: false, text: "\"Special rate on MAP\" is stored as MAPAI." },
      {
        id: "age-6", kind: "ambiguity", needsConfirmation: true,
        text: "\"below 6 years\" and \"above 6 years\" leave a child of exactly 6 uncovered.",
      },
      {
        id: "child-map", kind: "ambiguity", needsConfirmation: true,
        text: "Child rates are printed \"on CPAI\" only; there is no MAP child rate.",
      },
      {
        id: "child-with-bed-upper", kind: "ambiguity", needsConfirmation: true,
        text: "\"Children above 6 years with bed\" has no upper age, so a child of 12+ on an extra bed matches both it (Rs. 400) and Extra Bed/Pax.",
      },
      {
        id: "christmas-dates", kind: "ambiguity", needsConfirmation: true,
        text: "Christmas & Deepavali hike has no dates on the sheet.",
      },
      ...sheet.notes,
    ],
    manualConfirmation: ["Christmas & Deepavali hike dates.", "Children travelling without an adult in their room."],
  };
}

export const emerald = luminoCard({
  slug: "emerald-inn-munnar",
  name: "Emerald Inn",
  file: "emerald-inn-munnar.pdf",
  address: "Silent Valley Road, Near, NH-49, Munnar",
  phone: "09526528444 | 09526527111",
  email: "emeraldinnmunnar@gmail.com",
  inventory: "19 well appointed rooms [12Deluxe + 5 Premium + 2Suite rooms]",
  rooms: [
    { id: "deluxe", name: "Deluxe Rooms", basis: "double", rack: 3400, "jun-sep": [1400, 1900], "oct-jan": [1800, 2300], inventory: "12 rooms (as printed)" },
    { id: "premium", name: "Premium Rooms", basis: "double", rack: 3900, "jun-sep": [1800, 2300], "oct-jan": [2300, 2800], inventory: "5 rooms (as printed)" },
    { id: "suite", name: "Suite Rooms", basis: "double", rack: 4600, "jun-sep": [2200, 2700], "oct-jan": [2800, 3300], inventory: "2 rooms (as printed)" },
  ],
  extraBed: { rack: 800, "jun-sep": [500, 750], "oct-jan": [600, 850] },
  meals: [100, 250, 250],
  buffet: [100, 250],
  campFire: "Camp fire –Rs.2500/-",
  notes: [{
    id: "double", kind: "info", needsConfirmation: false,
    text: "\"We have an inventory of 19 Double Rooms\": every room type is read as Double occupancy.",
  }],
});

export const lumino = luminoCard({
  slug: "lumino-dwellings-munnar",
  name: "Lumino Dwellings",
  file: "lumino-dwellings-munnar.pdf",
  address: "Opp.KTDC Tea County, Munnar",
  phone: "09526528444 | 09526528333",
  email: "luminodwellings@gmail.com.com",
  inventory: "26 well appointed rooms [14 Galaxy + 10 Premium + 2 Three bedded rooms]",
  rooms: [
    { id: "galaxy", name: "Galaxy Room", basis: "double", rack: 3300, "jun-sep": [1200, 1800], "oct-jan": [1500, 2300], inventory: "14 rooms (as printed)" },
    { id: "premium", name: "Premium Room", basis: "double", rack: 3800, "jun-sep": [1700, 2300], "oct-jan": [2200, 2800], inventory: "10 rooms (as printed)" },
    {
      id: "three-bedded", name: "Three Bedded Room", basis: "triple", rack: 4500, "jun-sep": [2100, 2700], "oct-jan": [2700, 3300], inventory: "2 rooms (as printed)",
      notes: [{
        id: "triple", kind: "ambiguity", needsConfirmation: true,
        text: "Triple occupancy is read from the room name only; the sheet states no occupancy and counts it among \"26 Double Rooms\".",
      }],
    },
  ],
  extraBed: { rack: 750, "jun-sep": [400, 700], "oct-jan": [500, 800] },
  meals: [150, 300, 300],
  buffet: [150, 300],
  campFire: "Camp fire @ Rs.2500/-",
  notes: [{
    id: "typos", kind: "typo", needsConfirmation: true,
    text: "Contact details as printed: \"luminodwellings@gmail.com.com\" and \"www.luminodweliings.com\" look mistyped.",
  }],
});
