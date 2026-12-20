import { dateAt } from "./direction-model";
import { images, uid, type Service } from "./model";
import type {
  InventoryService,
  OperationalProposal,
  RateCalculation,
  RateSelection,
  RateTier,
} from "./l-types";

export const inventoryKey = "parya.inventory.l.v1";
const tier = (
  id: string,
  name: string,
  values: Partial<RateTier>,
): RateTier => ({
  id,
  name,
  mealPlan: "",
  roomRate: 0,
  singleRate: 0,
  extraAdult: 0,
  childWithBed: 0,
  childWithoutBed: 0,
  adultRate: 0,
  childRate: 0,
  infantRate: 0,
  amount: 0,
  seats: 0,
  bags: 0,
  ...values,
});
const stayPhotos: Partial<Record<string, string>> = {
  "sem-resort": images.stay,
  "ubud-nature": import.meta.env.BASE_URL + "proposal-media/ubud-retreat.jpg",
  "valley-retreat": import.meta.env.BASE_URL + "proposal-media/ubud-rice-terraces.jpg",
};

function source(
  id: string,
  vendor: string,
  title: string,
  type: string,
  location: string,
  basis: InventoryService["rateCard"]["basis"],
  tiers: RateTier[],
  description: string,
  internalNote = "",
): InventoryService {
  return {
    id,
    vendorId: `vendor-${id.split("-")[0]}`,
    vendor,
    title,
    type,
    location,
    description,
    internalNote,
    image: "",
    accessibility:
      "Easy access; ask the supplier to confirm individual mobility needs.",
    minAge: 0,
    sample: true,
    rateCard: {
      id: `RC-L-${id}`,
      vendorId: `vendor-${id.split("-")[0]}`,
      serviceId: id,
      version: 1,
      from: "2026-11-01",
      to: "2027-12-31",
      currency: "INR",
      taxPercent: type === "Stay" ? 12 : 5,
      markupPercent: type === "Flight" ? 8 : 12,
      basis,
      tiers,
    },
  };
}
export function seedInventory(): InventoryService[] {
  const stays = [
    source(
      "sem-resort",
      "Bali Family Stays",
      "Seminyak Family Resort",
      "Stay",
      "Seminyak",
      "room-night",
      [
        tier("deluxe", "Deluxe", {
          roomRate: 6200,
          singleRate: 5200,
          childWithBed: 1400,
          childWithoutBed: 700,
          extraAdult: 2400,
          mealPlan: "Breakfast included",
        }),
        tier("premium", "Premium Pool View", {
          roomRate: 7800,
          singleRate: 6500,
          childWithBed: 1800,
          childWithoutBed: 900,
          extraAdult: 2900,
          mealPlan: "Breakfast included",
        }),
      ],
      "Family-friendly four-star property with a pool and easy ground-floor access. Vegetarian breakfast is available.",
    ),
    source(
      "ubud-nature",
      "Ubud Nature Hospitality",
      "Ubud Nature Retreat",
      "Stay",
      "Ubud",
      "room-night",
      [
        tier("deluxe", "Deluxe Garden", {
          roomRate: 6700,
          singleRate: 5600,
          childWithBed: 1500,
          childWithoutBed: 750,
          extraAdult: 2500,
          mealPlan: "Breakfast included",
        }),
        tier("premium", "Premium Nature View", {
          roomRate: 8500,
          singleRate: 6900,
          childWithBed: 1900,
          childWithoutBed: 950,
          extraAdult: 3100,
          mealPlan: "Breakfast included",
        }),
      ],
      "Four-star sample retreat close to Ubud facilities. Pool, nature views and breakfast; request easy-access rooms.",
    ),
    source(
      "valley-retreat",
      "Valley Family Hospitality",
      "Ubud Valley View Retreat",
      "Stay",
      "Ubud",
      "room-night",
      [
        tier("deluxe", "Deluxe Valley View", {
          roomRate: 10500,
          singleRate: 8200,
          childWithBed: 2100,
          childWithoutBed: 1000,
          extraAdult: 3500,
          mealPlan: "Breakfast included",
        }),
        tier("premium", "Premium Valley Suite", {
          roomRate: 14000,
          singleRate: 11000,
          childWithBed: 2400,
          childWithoutBed: 1200,
          extraAdult: 3900,
          mealPlan: "Breakfast included",
        }),
      ],
      "Premium sample valley-view property with pool, vegetarian breakfast and accessible room requests. Near local facilities.",
    ),
  ].map((item) => ({
    ...item,
    image: stayPhotos[item.id] || "",
  }));
  const vehicles = (amount: number) => [
    tier("car", "Private MPV", { amount: amount - 900, seats: 4, bags: 2 }),
    tier("van", "Private premium van", { amount, seats: 6, bags: 6 }),
  ];
  const transfers = [
    source(
      "bali-airport-seminyak",
      "Bali Private Transport",
      "Private airport → Seminyak transfer",
      "Transfer",
      "Bali",
      "vehicle",
      vehicles(4500),
      "Your driver meets you at arrivals, with room for your group and luggage.",
    ),
    source(
      "bali-south",
      "Bali Private Transport",
      "Private South Bali sightseeing vehicle",
      "Transfer",
      "Bali",
      "vehicle",
      vehicles(6000),
      "Relaxed private Uluwatu outing with an easy-access plan and return to Seminyak.",
    ),
    source(
      "bali-tanah",
      "Bali Private Transport",
      "Private Tanah Lot sunset vehicle",
      "Transfer",
      "Seminyak",
      "vehicle",
      vehicles(5500),
      "Private afternoon vehicle; free morning, sunset visit and hotel return.",
    ),
    source(
      "bali-interhotel",
      "Bali Private Transport",
      "Private Seminyak → Ubud transfer",
      "Transfer",
      "Bali",
      "vehicle",
      vehicles(5500),
      "Direct private inter-hotel transfer; optional short comfort stop only.",
    ),
    source(
      "bali-ubud",
      "Bali Private Transport",
      "Private Ubud sightseeing vehicle",
      "Transfer",
      "Ubud",
      "vehicle",
      vehicles(6000),
      "Easy-paced private transport for rice terrace viewpoints, culture and market.",
    ),
    source(
      "bali-departure",
      "Bali Private Transport",
      "Private Ubud → airport transfer",
      "Transfer",
      "Bali",
      "vehicle",
      vehicles(6500),
      "Private departure transfer with luggage; allow comfortable airport check-in time.",
    ),
  ].map((item) => ({ ...item, image: import.meta.env.BASE_URL + "proposal-media/sample-transfer.jpg" }));
  const activities = [
    source(
      "culture-uluwatu",
      "Bali Culture Hosts",
      "Uluwatu sunset & Kecak",
      "Experience",
      "Bali",
      "person",
      [
        tier("standard", "Temple and dance", {
          adultRate: 1500,
          childRate: 1000,
        }),
      ],
      "Temple viewpoint and seated Kecak performance, with an option to avoid steep paths.",
      "Senior participation can be changed in Costing.",
    ),
    source(
      "culture-tanah",
      "Bali Culture Hosts",
      "Tanah Lot sunset visit",
      "Experience",
      "Seminyak",
      "person",
      [
        tier("standard", "Easy-access viewpoint", {
          adultRate: 900,
          childRate: 600,
        }),
      ],
      "Sunset from the easy-access viewpoint; no sea crossing or climbing included.",
    ),
    source(
      "culture-ubud",
      "Bali Culture Hosts",
      "Rice terrace viewpoints, temple & Ubud market",
      "Experience",
      "Ubud",
      "person",
      [
        tier("standard", "Relaxed cultural visit", {
          adultRate: 2200,
          childRate: 1400,
        }),
      ],
      "View rice terraces without a trek, one cultural temple and a short market visit. No difficult waterfall access.",
    ),
    source(
      "family-butterfly",
      "Bali Family Activities",
      "Butterfly garden family visit",
      "Experience",
      "Ubud",
      "person",
      [tier("standard", "Family entry", { adultRate: 1200, childRate: 900 })],
      "Gentle family attraction with short, level walking paths; keep the afternoon free at the resort.",
    ),
    source(
      "family-workshop",
      "Bali Family Activities",
      "Family Balinese craft workshop",
      "Experience",
      "Ubud",
      "person",
      [
        tier("standard", "Private family workshop", {
          adultRate: 2000,
          childRate: 1500,
        }),
      ],
      "Seated, child-friendly craft workshop. Choose exactly which family members join; free afternoon afterwards.",
    ),
  ].map((item) => ({
    ...item,
    image: item.id === "culture-tanah" ? images.coast : item.id === "culture-ubud"
      ? import.meta.env.BASE_URL + "proposal-media/tegallalang.jpg" : images.temple,
  }));
  const flight = source(
    "air-bali-return",
    "Bali Air Quote Desk",
    "Bengaluru ↔ Bali — return economy",
    "Flight",
    "Bali",
    "person",
    [
      tier("economy", "Economy Standard", {
        adultRate: 24500,
        childRate: 21500,
        infantRate: 3500,
        cabin: "Economy",
      }),
      tier("flex", "Economy Flex", {
        adultRate: 26500,
        childRate: 23000,
        infantRate: 4000,
        cabin: "Economy",
      }),
    ],
    "Return economy flights between Bengaluru and Denpasar.",
    "Confirm the schedule and availability with the supplier before travel.",
  );
  flight.flight = {
    origin: "BLR",
    destination: "DPS",
    stops: 1,
    checkedBaggageKg: 20,
    maxLayoverMinutes: 120,
    overnightLayover: false,
    cabin: "Economy",
    returnIncluded: true,
  };
  return [...stays, ...transfers, ...activities, flight];
}

// Earlier Bali drafts and published snapshots already contain these fixture notes.
export function publicInventoryCopy(description: string): string {
  return description
    .replace(/; senior participation can be changed in Costing\./gi, ".")
    .replace(/(?:Easy access; )?ask the supplier to confirm individual mobility needs\./gi, "")
    .replace(/Schedule and availability require supplier confirmation before travel\./gi, "")
    .replace(/Cancellation charges depend on the confirmed supplier terms\./gi, "Cancellation charges are set out in the booking confirmation.")
    .replace(/the saved party and luggage/gi, "your group and luggage")
    .trim();
}

export function customerFlightSummary(flight: NonNullable<InventoryService["flight"]>, cabin = flight.cabin): string {
  const route = [flight.origin, flight.destination, ...(flight.returnIncluded ? [flight.origin] : [])].join(" → ");
  const stops = flight.stops === 0 ? "Nonstop" : `Up to ${flight.stops} stop${flight.stops === 1 ? "" : "s"}`;
  return [route, cabin, stops, `${flight.checkedBaggageKg} kg checked baggage`].filter(Boolean).join(" · ");
}
export function validInventoryImage(value: string): boolean {
  if (!value) return true;
  if (/^(?:\/(?!\/)|\.{1,2}\/)/.test(value)) return !/\s/.test(value);
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol);
  } catch {
    return false;
  }
}

export function validInventory(items: unknown): items is InventoryService[] {
  if (!Array.isArray(items) || !items.length) return false;
  const ids = new Set<string>(),
    cards = new Set<string>(),
    identities = new Set<string>();
  return items.every((s: InventoryService) => {
    if (
      !s ||
      !s.id ||
      ids.has(s.id) ||
      !s.vendorId ||
      !s.vendor ||
      !s.title ||
      !s.rateCard ||
      cards.has(s.rateCard.id)
    )
      return false;
    const identity = `${s.vendor.trim().toLowerCase()}:${s.type}:${s.title.trim().toLowerCase()}`;
    if (
      identities.has(identity) ||
      s.rateCard.serviceId !== s.id ||
      s.rateCard.vendorId !== s.vendorId
    )
      return false;
    ids.add(s.id);
    cards.add(s.rateCard.id);
    identities.add(identity);
    if (
      (s.type === "Stay" && s.rateCard.basis !== "room-night") ||
      (s.type === "Transfer" && s.rateCard.basis !== "vehicle") ||
      (s.type === "Flight" && s.rateCard.basis !== "person")
    )
      return false;
    if (
      new Set(s.rateCard.tiers.map((t) => t.id)).size !==
      s.rateCard.tiers.length
    )
      return false;
    if (
      s.type === "Flight" &&
      (!s.flight?.origin.trim() ||
        !s.flight.destination.trim() ||
        !Number.isInteger(s.flight.stops) ||
        s.flight.stops < 0 ||
        !Number.isFinite(s.flight.checkedBaggageKg) ||
        s.flight.checkedBaggageKg < 0 ||
        !Number.isFinite(s.flight.maxLayoverMinutes) ||
        s.flight.maxLayoverMinutes < 0)
    )
      return false;
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(s.rateCard.from) &&
      s.rateCard.from <= s.rateCard.to &&
      s.rateCard.currency === "INR" &&
      Number.isInteger(s.rateCard.version) &&
      s.rateCard.version > 0 &&
      s.rateCard.tiers.length > 0 &&
      s.rateCard.tiers.every(
        (t) =>
          t.id &&
          t.name &&
          [
            t.roomRate,
            t.singleRate,
            t.extraAdult,
            t.childWithBed,
            t.childWithoutBed,
            t.adultRate,
            t.childRate,
            t.infantRate,
            t.amount,
            t.seats,
            t.bags,
          ].every((n) => Number.isFinite(n) && n >= 0),
      ) &&
      [s.rateCard.taxPercent, s.rateCard.markupPercent].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 100,
      )
    );
  });
}
export function readInventory(): InventoryService[] {
  const raw = localStorage.getItem(inventoryKey);
  if (!raw) return seedInventory();
  const items: unknown = JSON.parse(raw);
  if (!validInventory(items))
    throw new Error(
      "Saved vendor inventory is invalid. Restore a valid inventory backup before quoting.",
    );
  return items.map((item) => {
    if (item.internalNote !== undefined) return item;
    const oldSamplePhoto = item.sample && item.type === "Stay" && item.image === images.stay;
    const image = oldSamplePhoto ? stayPhotos[item.id] ?? item.image : item.image;
    const description = publicInventoryCopy(item.description || "");
    const internalNote = description === item.description ? "" : item.description;
    return { ...item, description, internalNote, image };
  });
}
export function saveInventory(items: InventoryService[]) {
  if (!validInventory(items))
    throw new Error(
      "Each vendor service needs one unique, valid rate card. Check dates and non-negative rates.",
    );
  localStorage.setItem(inventoryKey, JSON.stringify(items));
  dispatchEvent(new Event("parya-l-inventory"));
}
export function inventoryOfferings(items = readInventory()): Service[] {
  return items.map((s) => ({
    id: s.id,
    inventoryItemId: s.id,
    vendorId: s.vendorId,
    vendorName: s.vendor,
    type: s.type,
    title: s.title,
    description: s.description,
    image: s.image,
    time:
      (
        {
          "culture-uluwatu": "16:30",
          "bali-south": "15:00",
          "culture-tanah": "17:00",
          "bali-tanah": "15:30",
          "bali-interhotel": "11:00",
          "family-workshop": "10:30",
        } as Record<string, string>
      )[s.id] || (s.type === "Stay" ? "14:00" : "09:00"),
    price: 0,
    cost: 0,
    layout: "image-left",
    optional: false,
    internalNote: [s.internalNote, s.accessibility].filter(Boolean).join(" "),
    budget: "Premium",
  }));
}
export function defaultSelection(
  p: OperationalProposal,
  item: InventoryService,
  day: number,
): RateSelection {
  let end = day;
  if (item.type === "Stay") {
    end = Math.min(p.days.length, day + 1);
    while (
      end < p.days.length &&
      p.days[end - 1].location === p.days[day - 1].location
    )
      end++;
  }
  if (item.type === "Flight" && item.flight?.returnIncluded)
    end = p.days.length;
  const base: RateSelection = {
    inventoryId: item.id,
    cardId: item.rateCard.id,
    cardVersion: item.rateCard.version,
    tierId: item.rateCard.tiers[0].id,
    startDay: day,
    endDay: end,
    participantIds: (p.l?.travellers || []).map((t) => t.id),
    vehicles: 1,
    bags: p.travelers,
    handBags: p.travelers,
  };
  // Choose the costliest supplied setup that actually supports the saved party.
  const options = item.rateCard.tiers.map((t) => ({
    tier: t,
    calculation: calculateRate(p, { ...base, tierId: t.id }, [item]),
  }));
  const eligible = options.filter((x) => !x.calculation.issues.length);
  const chosen = (eligible.length ? eligible : options).sort(
    (a, b) => b.calculation.supplierTotal - a.calculation.supplierTotal,
  )[0];
  return { ...base, tierId: chosen.tier.id };
}
export function calculateRate(
  p: OperationalProposal,
  selection: RateSelection,
  items = readInventory(),
): RateCalculation {
  const result: RateCalculation = {
    rows: [],
    issues: [],
    net: 0,
    supplierTax: 0,
    supplierTotal: 0,
    sell: 0,
  };
  const issue = (message: string) => {
    if (!result.issues.includes(message)) result.issues.push(message);
  };
  const add = (label: string, quantity: number, rate: number) => {
    const amount = Math.round(quantity * rate * 100) / 100;
    result.rows.push({ label, quantity, rate, amount });
    result.net += amount;
  };
  if (
    !Number.isInteger(selection.startDay) ||
    !Number.isInteger(selection.endDay) ||
    selection.startDay < 1 ||
    selection.endDay < selection.startDay ||
    selection.endDay > p.days.length
  )
    issue("Service dates must fit the itinerary.");
  if (selection.manual) {
    const m = selection.manual;
    if (
      m.supplierNet === null ||
      m.selling === null ||
      !Number.isFinite(m.supplierNet) ||
      !Number.isFinite(m.selling) ||
      m.supplierNet < 0 ||
      m.selling < 0
    )
      issue(
        "Supplier cost and selling price are required; keep this service Needs quote until confirmed.",
      );
    if (!m.confirmed || !m.reference.trim() || !m.supplier?.trim())
      issue("Record supplier name, confirmation and quote reference.");
    if (!m.validUntil || m.validUntil < dateAt(p.start, selection.endDay - 1))
      issue("Supplier quote must cover this service's travel dates.");
    if (
      !Number.isFinite(m.taxPercent) ||
      m.taxPercent < 0 ||
      m.taxPercent > 100
    )
      issue("Supplier tax must be between zero and 100 percent.");
    if (m.serviceType === "Transfer") {
      const selected = (p.l?.travellers || []).filter((t) =>
        selection.participantIds.includes(t.id),
      );
      if (
        !Number.isInteger(m.seats) ||
        !Number.isInteger(m.bagCapacity) ||
        !m.seats ||
        !m.bagCapacity
      )
        issue("Confirm the manual vehicle seat and luggage capacity.");
      if (selected.length > (m.seats || 0) * selection.vehicles)
        issue("Passengers exceed the confirmed manual vehicle capacity.");
      if (
        selection.bags + Math.ceil(selection.handBags / 2) >
        (m.bagCapacity || 0) * selection.vehicles
      )
        issue(
          "Suitcases and hand luggage exceed the confirmed manual vehicle capacity.",
        );
    }
    add("Confirmed manual supplier quote", 1, m.supplierNet ?? 0);
    result.supplierTax = Math.round(result.net * m.taxPercent) / 100;
    result.supplierTotal = result.net + result.supplierTax;
    result.sell = m.selling ?? 0;
    return result;
  }
  const item = items.find((s) => s.id === selection.inventoryId);
  result.source = item;
  if (!item) {
    issue(
      "The selected vendor service is unavailable. Request a supplier quote.",
    );
    return result;
  }
  if (
    item.location !== "Bali" &&
    !p.days
      .slice(
        selection.startDay - 1,
        Math.max(selection.startDay, selection.endDay - 1),
      )
      .some((d) =>
        d.location.toLowerCase().includes(item.location.toLowerCase()),
      )
  )
    issue("This service location does not match the selected itinerary days.");
  if (
    item.location === "Bali" &&
    !/bali|seminyak|ubud/i.test(
      p.destination + " " + p.days.map((d) => d.location).join(" "),
    )
  )
    issue(
      "This vendor service is for Bali. Select a service for the saved destination.",
    );
  const card = item.rateCard,
    tier = card.tiers.find((t) => t.id === selection.tierId);
  result.tier = tier;
  if (card.id !== selection.cardId || card.version !== selection.cardVersion)
    issue(
      "This service's rate card changed. Review and apply its current version in Costing.",
    );
  if (card.serviceId !== item.id || card.vendorId !== item.vendorId)
    issue("The rate card must belong to this exact vendor service.");
  if (!tier) {
    issue("Selected tier is unavailable on this vendor service's rate card.");
    return result;
  }
  if (
    !Number.isInteger(selection.startDay) ||
    !Number.isInteger(selection.endDay) ||
    selection.startDay < 1 ||
    selection.endDay < selection.startDay ||
    selection.endDay > p.days.length
  )
    issue("Service dates must fit the itinerary.");
  const finalChargeDay =
    item.type === "Stay" ? selection.endDay - 1 : selection.endDay;
  if (
    dateAt(p.start, selection.startDay - 1) < card.from ||
    dateAt(p.start, finalChargeDay - 1) > card.to
  )
    issue(
      `Rate card is not valid for these travel dates (${card.from} to ${card.to}).`,
    );
  const travellers = p.l?.travellers || [],
    selected = travellers.filter((t) =>
      selection.participantIds.includes(t.id),
    );
  if (
    new Set(selection.participantIds).size !==
      selection.participantIds.length ||
    selected.length !== selection.participantIds.length
  )
    issue("Select each participating traveller exactly once.");
  if (item.type === "Stay") {
    const nights = selection.endDay - selection.startDay,
      rooms = p.l?.rooms || [];
    if (nights < 1) issue("Checkout must be after check-in.");
    if (!rooms.length || rooms.length !== (p.rooms || 1))
      issue("Allocate the saved travellers to rooms before pricing the stay.");
    const ids = rooms.flatMap((r) => r.travellerIds);
    if (
      ids.length !== travellers.length ||
      new Set(ids).size !== ids.length ||
      travellers.some((t) => !ids.includes(t.id))
    )
      issue("Allocate every traveller to exactly one room.");
    rooms.forEach((room, index) => {
      const guests = travellers.filter((t) => room.travellerIds.includes(t.id));
      const adults = guests.filter(
        (t) =>
          t.category === "Adult" || (t.category === "Child" && t.age >= 12),
      );
      if (!adults.length) issue(`Room ${index + 1} needs an adult.`);
      if (guests.filter((t) => t.category !== "Infant").length > 3)
        issue(`Room ${index + 1}: this tier supports up to three guests.`);
      add(
        `Room ${index + 1} · ${tier.name} · ${tier.mealPlan}`,
        nights,
        adults.length === 1 ? tier.singleRate : tier.roomRate,
      );
      if (adults.length > 2)
        add(
          `Room ${index + 1} · extra adult`,
          nights * (adults.length - 2),
          tier.extraAdult,
        );
      guests
        .filter((t) => t.category === "Child" && t.age < 12)
        .forEach((child) => {
          const bed =
            selection.childBeds?.[child.id] ||
            room.childBeds[child.id] ||
            "With bed";
          if (
            bed === "Without bed" &&
            (room.childBeds[child.id] || "With bed") === "With bed"
          )
            issue(
              `${child.name} requires a proper bed. Review the saved traveller requirements before removing it.`,
            );
          add(
            `${child.name || "Child"}, age ${child.age} · ${bed}`,
            nights,
            bed === "With bed" ? tier.childWithBed : tier.childWithoutBed,
          );
        });
      guests
        .filter((t) => t.category === "Infant")
        .forEach((child) =>
          add(`${child.name || "Infant"} · infant`, nights, tier.infantRate),
        );
    });
  } else if (card.basis === "person") {
    if (!selected.length) issue("Choose at least one participating traveller.");
    selected.forEach((t) => {
      if (t.age < item.minAge)
        issue(
          `${t.name} does not meet the supplier's minimum age of ${item.minAge}.`,
        );
      add(
        `${t.name || t.category} · ${tier.name}`,
        1,
        t.category === "Infant"
          ? tier.infantRate
          : t.category === "Child" && t.age < 12
            ? tier.childRate
            : tier.adultRate,
      );
    });
    if (item.type === "Flight" && selected.length !== p.travelers)
      issue(
        "Include every traveller in the flight quote, or add the missing passengers separately.",
      );
  } else if (card.basis === "vehicle") {
    if (!Number.isInteger(selection.vehicles) || selection.vehicles < 1)
      issue("Use a whole number of vehicles.");
    if (!selected.length)
      issue("Choose at least one traveller for this vehicle.");
    if (selected.length > tier.seats * selection.vehicles)
      issue(
        "Passengers exceed the selected vehicle's confirmed seat capacity.",
      );
    if (
      !Number.isInteger(selection.bags) ||
      selection.bags < 0 ||
      !Number.isInteger(selection.handBags) ||
      selection.handBags < 0
    )
      issue("Enter whole, non-negative luggage counts.");
    if (
      selection.bags + Math.ceil(selection.handBags / 2) >
      tier.bags * selection.vehicles
    )
      issue(
        "Suitcases and hand luggage exceed the selected vehicle's luggage capacity.",
      );
    add(
      `${tier.name} · ${tier.seats} seats / ${tier.bags} bag-equivalents`,
      selection.vehicles,
      tier.amount,
    );
  } else add(tier.name, 1, tier.amount);
  if (!Number.isFinite(result.net) || result.net <= 0)
    issue(
      "This rate card has no supplied price for the selected requirements.",
    );
  const markup = selection.markupPercent ?? card.markupPercent;
  if (!Number.isFinite(markup) || markup < 0 || markup > 100)
    issue("Markup must be between 0 and 100 percent.");
  result.net = Math.round(result.net * 100) / 100;
  result.supplierTax = Math.round(result.net * card.taxPercent) / 100;
  result.supplierTotal =
    Math.round((result.net + result.supplierTax) * 100) / 100;
  result.sell = Math.round(result.supplierTotal * (1 + markup / 100));
  return result;
}
export function addInventoryLine(
  p: OperationalProposal,
  offering: Service,
  dayId: string,
  {
    inventory = readInventory(),
    serviceId = uid(),
    preserveVendor = false,
    quoteOnly = false,
  }: { inventory?: InventoryService[]; serviceId?: string; preserveVendor?: boolean; quoteOnly?: boolean } = {},
): Partial<OperationalProposal> {
  const index = p.days.findIndex((d) => d.id === dayId),
    item = inventory.find((s) => s.id === offering.inventoryItemId);
  const service = { ...offering, id: serviceId, price: 0, cost: 0 };
  const selection = item && !quoteOnly
    ? defaultSelection(p, item, index + 1)
    : {
        tierId: "",
        startDay: index + 1,
        endDay: index + 1,
        participantIds: (p.l?.travellers || []).map((t) => t.id),
        vehicles: 1,
        bags: p.travelers,
        handBags: p.travelers,
        manual: {
          supplierNet: null,
          taxPercent: 0,
          selling: null,
          reference: "",
          validUntil: "",
          confirmed: false,
          supplier: offering.vendorName || "",
          serviceType: offering.type,
        },
      };
  const next = {
    ...p,
    days: p.days.map((d) =>
      d.id === dayId ? { ...d, services: [...d.services, service] } : d,
    ),
  };
  return applySelection(next, service, selection, { inventory, preserveVendor });
}
export function applySelection(
  p: OperationalProposal,
  service: Service,
  selection: RateSelection,
  { inventory = readInventory(), preserveVendor = false }: {
    inventory?: InventoryService[];
    preserveVendor?: boolean;
  } = {},
): Partial<OperationalProposal> {
  const result = calculateRate(p, selection, inventory),
    item = result.source;
  const operations = p.operations!;
  return {
    days: p.days.map((d) => ({
      ...d,
      services: d.services.map((s) =>
        s.id === service.id
          ? {
              ...s,
              price: result.sell,
              cost: result.supplierTotal,
              ...(item && !preserveVendor
                ? {
                    vendorId: item.vendorId,
                    vendorName: item.vendor,
                    inventoryItemId: item.id,
                  }
                : { vendorName: selection.manual?.supplier || s.vendorName }),
            }
          : s,
      ),
    })),
    l: { ...p.l!, selections: { ...p.l!.selections, [service.id]: selection } },
    operations: {
      ...operations,
      rates: {
        ...operations.rates,
        [service.id]: result.issues.length ? "Unpriced" : "Priced",
      },
      facts: {
        ...operations.facts,
        [service.id]: {
          quantity: 1,
          basis: "Total",
          startDay: selection.startDay,
          endDay: selection.endDay,
          roomType: result.tier?.name || "",
          mealPlan: result.tier?.mealPlan || "",
          pickup: item?.type === "Flight" ? item.flight?.origin || "" : "",
          dropoff:
            item?.type === "Flight" ? item.flight?.destination || "" : "",
          confirmation: result.issues.length ? "To confirm" : "Confirmed",
        },
      },
    },
  };
}
