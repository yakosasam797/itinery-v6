import { seedInventory } from "../../proposal/l-inventory";
import type { InventoryService } from "../../proposal/l-types";
import type {
  ActivityPricing,
  Pricing,
  RateCard,
  StayPricing,
  Supplier,
  TransportPricing,
  Vendor,
  VisaPricing,
  VisaProduct,
} from "../types";
import { fixtureCard, fy, range, vendor } from "./shared";
import { guestRules, roomType } from "./stays";

const source = {
  reference: "Itinerary Builder Bali sample inventory",
  confirmed: false,
  illustrative: true,
};
const baliVendors = new Map<string, string>([
  ["Bali Family Stays", "bali-family-stays"],
  ["Ubud Nature Hospitality", "ubud-nature-hospitality"],
  ["Valley Family Hospitality", "valley-family-hospitality"],
  ["Bali Private Transport", "bali-private-transport"],
  ["Bali Culture Hosts", "bali-culture-hosts"],
  ["Bali Family Activities", "bali-family-activities"],
]);
const localities: Record<string, [string, string]> = {
  "bali-airport-seminyak": ["Denpasar Airport", "Seminyak"],
  "bali-interhotel": ["Seminyak", "Ubud"],
  "bali-departure": ["Ubud", "Denpasar Airport"],
};
const activityDurations: Record<string, number> = {
  "culture-uluwatu": 150,
  "culture-tanah": 90,
  "culture-ubud": 240,
  "family-butterfly": 90,
  "family-workshop": 120,
};

export function baliFixtures(): {
  vendors: Vendor[];
  suppliers: Supplier[];
  cards: RateCard[];
} {
  const vendors: Vendor[] = [];
  const suppliers: Supplier[] = [];
  const cards: RateCard[] = [];
  for (const item of seedInventory()) {
    const vendorId = baliVendors.get(item.vendor);
    if (!vendorId) continue;

    const base = {
      id: item.id,
      name: item.title,
      location: item.location,
      city: item.location,
      country: "Indonesia",
      description: item.description,
      inventoryItemIds: [item.id],
    };
    let supplier: Supplier;
    let pricing: Pricing;
    switch (item.type) {
      case "Stay": {
        const stay = baliStay(item);
        supplier = {
          ...base,
          kind: "stay",
          starRating: item.id === "valley-retreat" ? undefined : 4,
          roomTypes: stay.roomTypes,
          mealPlans: stay.mealPlans,
        };
        pricing = stay;
        break;
      }
      case "Transfer": {
        const transport = baliTransport(item);
        supplier = { ...base, kind: "transport", vehicles: transport.vehicles };
        pricing = transport;
        break;
      }
      case "Experience": {
        const activity = baliActivity(item);
        supplier = {
          ...base,
          kind: "activity",
          options: activity.options.map(
            ({ rates: _rates, ...option }) => option,
          ),
        };
        pricing = activity;
        break;
      }
      default:
        continue;
    }
    if (!vendors.some((row) => row.id === vendorId)) {
      vendors.push(
        vendor(vendorId, item.vendor, [supplier.kind], {
          city: supplier.kind === "transport" ? "Denpasar" : item.location,
          country: "Indonesia",
          regionsServed: ["Bali"],
        }),
      );
    }
    suppliers.push(supplier);
    cards.push(
      fixtureCard(
        "rc-" + item.id,
        "RC-2026-" + String(300 + cards.length).padStart(4, "0"),
        vendorId,
        item.id,
        item.title + " · 2026–27",
        pricing,
        fy,
        {
          markupPercent: item.rateCard.markupPercent,
          source,
          tax: { mode: "exempt" },
          notes:
            "Illustrative contracted INR amount for this overseas supplier. Confirm local tax and supplier pricing before use.",
        },
      ),
    );
  }

  const indonesia: VisaProduct = {
    id: "indonesia-b1-evoa",
    name: "Indonesia B1 e-VOA",
    destination: "Indonesia",
    visaType: "Tourist",
    entry: "single",
    stayDays: 30,
    processing: "standard",
    nationalities: ["India", "Indian"],
    applicationCountries: ["India"],
  };
  const pricing: VisaPricing = {
    kind: "visa",
    products: [
      {
        ...indonesia,
        periods: [
          {
            id: "fy-2627",
            name: "2026–27",
            ranges: [fy],
            fees: [
              {
                id: "government",
                name: "Government visa fee allowance",
                role: "government",
                unit: "applicant",
                amount: 2900,
              },
              {
                id: "handling",
                name: "Agency service fee",
                role: "service",
                unit: "applicant",
                amount: 850,
              },
            ],
            expressSupplement: {
              id: "priority-handling",
              name: "Priority agency handling",
              role: "service",
              unit: "applicant",
              amount: 550,
              onRequest: true,
            },
          },
        ],
      },
    ],
  };
  vendors.push(
    vendor("bali-visa-desk", "Bali Visa Desk", ["visa"], {
      city: "Bengaluru",
      regionsServed: ["Indonesia"],
    }),
  );
  suppliers.push({
    id: "indonesia-evoa",
    name: "Indonesia e-VOA",
    kind: "visa",
    location: "Indonesia",
    city: "",
    country: "Indonesia",
    description: "B1 tourist e-VOA for eligible Indian passport holders.",
    inventoryItemIds: ["indonesia-evoa"],
    destination: "Indonesia",
    products: [indonesia],
    documentChecklist: [
      "Passport valid for at least six months at arrival",
      "Return or onward ticket",
    ],
  });
  cards.push(
    fixtureCard(
      "rc-visa-indonesia-evoa",
      "RC-2026-0399",
      "bali-visa-desk",
      "indonesia-evoa",
      "Indonesia e-VOA · 2026–27",
      pricing,
      fy,
      {
        markupPercent: 12,
        source: {
          reference:
            "Indonesia Immigration B1 visa information and illustrative agency fees",
          confirmed: false,
          illustrative: true,
        },
        notes:
          "Official B1 government fee is IDR 500,000. The INR amount is an illustrative agency remittance allowance. Priority refers to agency handling.",
      },
    ),
  );
  return { vendors, suppliers, cards };
}

function baliStay(item: InventoryService): StayPricing {
  const tiers = item.rateCard.tiers;
  const seasons = [
    { id: "low", name: "Low", ranges: [fy] },
    {
      id: "high",
      name: "High",
      ranges: [
        range("2026-07-01", "2026-08-31"),
        range("2026-12-20", "2027-01-05"),
      ],
    },
  ];
  const matrix = (key: "roomRate" | "singleRate") =>
    Object.fromEntries(
      tiers.map((tier) => [
        tier.id,
        { CP: { low: tier[key], high: tier[key] } },
      ]),
    );
  return {
    kind: "stay",
    roomTypes: tiers.map((tier) => roomType(tier.id, tier.name, 2, 3, 1)),
    mealPlans: [{ id: "CP", name: tiers[0].mealPlan }],
    seasons,
    prices: matrix("roomRate"),
    singleOccupancyPrices: matrix("singleRate"),
    minimumNights: [],
    guestRules: tiers.flatMap((tier) => [
      ...guestRules(
        tier.id,
        tier.extraAdult,
        tier.childWithBed,
        tier.childWithoutBed,
        2,
        0,
        tier.infantRate,
        1,
      ),
    ]),
    supplements: [],
  };
}

function baliTransport(item: InventoryService): TransportPricing {
  const tiers = item.rateCard.tiers;
  const vehicles = tiers.map((tier) => ({
    id: tier.id,
    name: tier.name,
    seats: tier.seats,
    bags: tier.bags,
    airConditioned: true,
  }));
  const base = {
    kind: "transport" as const,
    vehicles,
    charges: [],
    coverageAreas: ["Bali"],
    timezone: "Asia/Makassar",
  };
  const route = localities[item.id];
  if (route)
    return {
      ...base,
      method: "fixed-transfer",
      routes: [
        {
          id: item.id,
          from: route[0],
          to: route[1],
          prices: Object.fromEntries(
            tiers.map((tier) => [tier.id, tier.amount]),
          ),
        },
      ],
    };
  return {
    ...base,
    method: "daily-hire",
    excessRule: "both",
    carryUnusedKm: false,
    carryUnusedHours: false,
    plannedUsageIncluded: true,
    rates: Object.fromEntries(
      tiers.map((tier) => [
        tier.id,
        {
          pricePerDay: tier.amount,
          includedKmPerDay: null,
          includedHoursPerDay: null,
        },
      ]),
    ),
    excessRates: {},
  };
}

function baliActivity(item: InventoryService): ActivityPricing {
  return {
    kind: "activity",
    options: item.rateCard.tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      durationMinutes: activityDurations[item.id],
      minParticipants: 1,
      maxParticipants: 12,
      rates: (["adult", "child", "infant"] as const).map((category) => ({
        id: category,
        method: "person",
        category,
        amount:
          item.id === "family-butterfly" && category === "adult" ? null : tier[
            category === "adult"
              ? "adultRate"
              : category === "child"
                ? "childRate"
                : "infantRate"
          ],
      })),
    })),
  };
}
