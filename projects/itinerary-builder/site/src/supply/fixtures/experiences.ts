import type {
  ActivityOption,
  ActivityPricing,
  Amount,
  SupplierFor,
  VisaFee,
  VisaPricing,
  VisaProduct,
} from "../types";
import { fixtureCard, range, winter } from "./shared";

const option = (
  id: string,
  name: string,
  durationMinutes: number,
  minParticipants: number,
  maxParticipants: number,
): ActivityOption => ({
  id,
  name,
  durationMinutes,
  minParticipants,
  maxParticipants,
});

const kayak: ActivityPricing = {
  kind: "activity",
  options: [
    {
      ...option("kayak-guided", "Guided backwater kayaking", 120, 1, 12),
      rates: [
        { id: "kayak-guided", method: "person", category: "all", amount: 1800 },
      ],
    },
    {
      ...option("kayak-rental", "Kayak hire", 120, 1, 12),
      rates: [
        {
          id: "kayak-single",
          method: "unit",
          unit: "Kayak",
          basis: "session",
          capacityPerUnit: 1,
          amount: 2500,
        },
        {
          id: "kayak-tandem",
          method: "unit",
          unit: "Tandem kayak",
          basis: "session",
          capacityPerUnit: 2,
          amount: 3600,
        },
      ],
    },
  ],
};
const trek: ActivityPricing = {
  kind: "activity",
  options: [
    {
      ...option("trek-shared", "Shared ridge trek", 180, 1, 10),
      rates: [
        {
          id: "trek-adult",
          method: "person",
          category: "adult",
          minAge: 12,
          amount: 1800,
        },
        {
          id: "trek-child",
          method: "person",
          category: "child",
          minAge: 6,
          maxAge: 11,
          amount: 1100,
        },
      ],
    },
    {
      ...option("trek-private", "Private ridge trek", 180, 1, 10),
      rates: [
        {
          id: "trek-private",
          method: "group",
          minGroup: 1,
          maxGroup: 10,
          amount: 9800,
        },
      ],
    },
  ],
};
const safari: ActivityPricing = {
  kind: "activity",
  options: [
    {
      ...option("safari-jeep", "Private jeep safari", 240, 1, 6),
      rates: [
        {
          id: "safari-jeep",
          method: "unit",
          unit: "Jeep",
          basis: "session",
          capacityPerUnit: 6,
          amount: 6800,
        },
      ],
    },
  ],
};

function activity(
  id: string,
  name: string,
  city: string,
  description: string,
  pricing: ActivityPricing,
): SupplierFor<"activity"> {
  const options = pricing.options.map(
    ({ id, name, durationMinutes, minParticipants, maxParticipants }) => ({
      id,
      name,
      durationMinutes,
      minParticipants,
      maxParticipants,
    }),
  );
  return {
    id,
    name,
    kind: "activity",
    city,
    location: city,
    country: "India",
    description,
    inventoryItemIds: [],
    options,
  };
}

export const referenceActivitySuppliers = [
  activity(
    "backwater-kayak",
    "Backwater Kayak",
    "Alleppey",
    "Guided trips and single or tandem kayak hire.",
    kayak,
  ),
  activity(
    "munnar-trek",
    "Munnar Ridge Trek",
    "Munnar",
    "Shared or private guided ridge walks.",
    trek,
  ),
  activity(
    "periyar-safari",
    "Periyar Wildlife Safari",
    "Thekkady",
    "Private jeep hire for a guided safari session.",
    safari,
  ),
];
export const referenceActivityCards = [
  fixtureCard(
    "rc-act-kayak-trail",
    "RC-ACT-KAYAK-TRAIL",
    "trailmakers",
    "backwater-kayak",
    "Backwater kayak rates",
    kayak,
    winter,
  ),
  fixtureCard(
    "rc-act-trek-trail",
    "RC-ACT-TREK-TRAIL",
    "trailmakers",
    "munnar-trek",
    "Munnar trek supplier rates",
    trek,
    winter,
  ),
  fixtureCard(
    "rc-act-safari-summit",
    "RC-ACT-SAFARI-SUMMIT",
    "summit",
    "periyar-safari",
    "Private jeep safari tariff",
    safari,
    winter,
  ),
];

const uaeDates = range("2026-04-01", "2026-09-30");

function visaFee(
  role: VisaFee["role"],
  name: string,
  amount: Amount,
  unit: VisaFee["unit"] = "applicant",
): VisaFee {
  return { id: role, role, name, amount, unit };
}

function feeRows([government, centre, service, biometrics]: [
  Amount,
  Amount,
  Amount,
  Amount,
]): VisaFee[] {
  return [
    visaFee("government", "Government fee", government),
    visaFee("centre", "Visa centre fee", centre),
    visaFee("service", "Vendor service fee", service),
    visaFee("biometrics", "Biometrics fee", biometrics),
    visaFee("other", "Document review", 0, "case"),
  ];
}

function atlasProduct(
  stayDays: number,
  entry: VisaProduct["entry"],
  current: Parameters<typeof feeRows>[0],
  announced: Parameters<typeof feeRows>[0],
): VisaPricing["products"][number] {
  const expressSupplement: VisaFee = {
    id: "express",
    role: "service",
    name: "Express processing",
    amount: 4500,
    unit: "applicant",
    onRequest: true,
  };
  return {
    id: "tourist-" + stayDays,
    name: "UAE Tourist Visa · " + stayDays + " days",
    destination: "United Arab Emirates",
    visaType: "Tourist",
    entry,
    stayDays,
    processing: "standard",
    nationalities: ["India", "Indian"],
    applicationCountries: ["India"],
    periods: [
      {
        id: "current",
        name: "Current",
        ranges: [range(uaeDates.from, "2026-06-30")],
        fees: feeRows(current),
        expressSupplement,
      },
      {
        id: "announced",
        name: "Announced",
        ranges: [range("2026-07-01", uaeDates.to)],
        fees: feeRows(announced),
        expressSupplement,
      },
    ],
  };
}

const atlasProducts = [
  atlasProduct(30, "single", [3200, 1800, 2500, 900], [3400, 1900, 2600, 900]),
  atlasProduct(60, "single", [4800, 1800, 2800, 900], [5100, 1900, 2900, 900]),
  atlasProduct(
    90,
    "multiple",
    [7200, 2200, 3200, 1200],
    [7600, 2300, 3400, null],
  ),
];
export const atlasSupplier: SupplierFor<"visa"> = {
  id: "uae-visa",
  name: "UAE Tourist Visa",
  kind: "visa",
  location: "UAE",
  city: "",
  country: "United Arab Emirates",
  description:
    "30-, 60- and 90-day tourist visa options for applicants in India.",
  inventoryItemIds: [],
  destination: "United Arab Emirates",
  products: atlasProducts.map(({ periods: _periods, ...product }) => product),
  documentChecklist: [],
};
export const atlasCard = fixtureCard(
  "rc-visa-uae",
  "RC-2026-0218",
  "atlas-visa",
  atlasSupplier.id,
  "Visa services tariff · UAE · 2026",
  { kind: "visa", products: atlasProducts },
  uaeDates,
  {
    markupPercent: 15,
    notes:
      "Captured fee amounts. Service-fee GST uses the prototype default. Confirm the document checklist and processing time with Atlas.",
  },
);
