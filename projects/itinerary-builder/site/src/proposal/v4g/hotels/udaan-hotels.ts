/**
 * The other ten Udaan Hotels & Resorts sheets (Woodberry lives in `udaan.ts`). Every number is
 * transcribed from the PDF; values that look wrong stay as printed and carry a flag.
 */
import { four, mapApOnly, udaanCard, type MealRow, type UdaanRoom } from "./udaan";

/** The extra-bed column every Udaan sheet prints when the room takes one (EPAI → APAI). */
const EXTRA = four(1000, 1500, 2000, 2500);
const CNB = four(700, 1000, 1500, 2000);

/** One Udaan room: season and low-season rows, and whether the extra column reads N/A on both pages. */
function room(
  id: string, name: string, count: string, season: MealRow, low: MealRow,
  options: { basis?: "double" | "4-pax"; extra?: "n/a"; flags?: UdaanRoom["flags"] } = {},
): UdaanRoom {
  const mapApSheet = Object.keys(season).length === 2; // Tashi Gakhil prints MAPAI and APAI only
  const extra = options.extra ?? (mapApSheet ? mapApOnly(2000, 2500) : EXTRA);
  const cnb = mapApSheet ? mapApOnly(1500, 2000) : CNB;
  return {
    id, name, count, basis: options.basis ?? "double", season, low,
    extra: { season: extra, low: extra },
    cnb: { season: cnb, low: cnb },
    ...(options.flags && { flags: options.flags }),
  };
}

const mattress12 = {
  extraLabel: "EXTRA MATTRESS 12 YRS+",
  extra: { kind: "extra-mattress" as const, minAge: 12 },
  cnbLabel: "CNB ( 5 - 12 )",
};

export const alpine = udaanCard({
  slug: "alpine-gangtok", name: "Alpine Resort", city: "Gangtok", region: "Sikkim", file: "alpine-gangtok.pdf",
  extraLabel: "EXTRA MATTRESS 12 +", extra: { kind: "extra-mattress", minAge: 12 }, cnbLabel: "CNB ( 5 - 12 )",
  rooms: [
    room("deluxe", "Deluxe Room", "06", four(3000, 3500, 5000, 6500), four(2000, 2500, 4000, 5500)),
    room("deluxe-view", "Deluxe View Room", "02", four(3500, 4000, 5500, 7000), four(2500, 3000, 4500, 6000)),
    room("premium", "Premium Room", "04", four(4000, 4500, 6000, 7500), four(2700, 3200, 4700, 6200)),
    room("premium-valley-view", "Premium Valley View Room", "06", four(4500, 5000, 6500, 8000), four(3000, 3500, 5000, 6500)),
    room("cottage", "Cottage Room", "02", four(4500, 5000, 6500, 8000), four(3000, 3500, 5000, 6500)),
    room("family", "Family Room", "01", four(4500, 5000, 6500, 8000), four(3000, 3500, 5000, 6500)),
    room("family-duplex-balcony", "Family Duplex Room with Balcony", "04", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("luxury-balcony", "Luxury Room with Balcony", "02", four(6000, 6500, 8000, 9500), four(3500, 4000, 5500, 7000)),
    room("luxury-balcony-fireplace", "Luxury Room with Balcony & Fireplace", "05", four(7000, 7500, 9000, 10500), four(4500, 5000, 6500, 8000)),
  ],
  notes: [
    { id: "family-basis", kind: "info", needsConfirmation: false, text: "Family Room and Family Duplex Room are priced DOUBLE (two guests), not 4-PAX." },
    {
      id: "duplex-low", kind: "ambiguity", needsConfirmation: true,
      text: "Family Duplex Room with Balcony drops to the Family Room's low-season rates (3000 EPAI) although it is 1000 dearer in season.",
    },
  ],
});

export const keepsa = udaanCard({
  slug: "keepsa-gangtok", name: "Keepsa Hotel & Spa", city: "Gangtok", region: "Sikkim", file: "keepsa-gangtok.pdf",
  ...mattress12,
  rooms: [
    room("premium-road-view", "Premium Road View Room", "03", four(4500, 5000, 6500, 8000), four(2500, 3000, 4500, 6000)),
    room("luxury-road-view", "Luxury Road View Room", "05", four(5000, 5500, 7000, 8500), four(2700, 3200, 4700, 6200)),
    room("luxury-view", "Luxury View Room", "21", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("luxury-road-facing-balcony", "Luxury Road Facing with Balcony", "05", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("luxury-view-balcony", "Luxury View Room with Balcony", "05", four(6500, 7000, 8500, 10000), four(3500, 4000, 5500, 7000)),
    room("luxury-suite-balcony", "Luxury Suite Room with Balcony", "03", four(7000, 7500, 9000, 10500), four(4000, 4500, 6000, 7500)),
  ],
});

export const pride = udaanCard({
  slug: "pride-sikkim-gangtok", name: "Pride Sikkim Hotel & Spa", city: "Gangtok", region: "Sikkim", file: "pride-sikkim-gangtok.pdf",
  ...mattress12,
  rooms: [
    room("standard", "Standard Room", "03", four(3000, 3500, 5000, 6500), four(1500, 2000, 3500, 5000), { extra: "n/a" }),
    room("deluxe", "Deluxe Room", "03", four(3500, 4000, 5500, 7000), four(2000, 2500, 4000, 5500), { extra: "n/a" }),
    room("deluxe-view-ac", "Deluxe View Room with A/C", "02", four(4000, 4500, 6000, 7500), four(2500, 3000, 4500, 6000), { extra: "n/a" }),
    room("premium-ac", "Premium Room with A/C", "09", four(4000, 4500, 6000, 7500), four(2500, 3000, 4500, 6000)),
    room("premium-view-ac", "Premium View Room with A/C", "09", four(4500, 5000, 6500, 8000), four(3000, 3500, 5000, 6500)),
    room("luxury-view-ac", "Luxury View Room with A/C", "09", four(6000, 6500, 8000, 9500), four(3500, 4000, 5500, 7000)),
    room("family-suite", "Family Suite Room with A/C & Balcony", "05", four(13000, 14000, 17000, 20000), four(8000, 9000, 12000, 15000), { basis: "4-pax" }),
  ],
  notes: [{ id: "four-pax", kind: "info", needsConfirmation: false, text: "Family Suite is priced 4-PAX: four guests in the base rate." }],
});

export const himalayan = udaanCard({
  slug: "himalayan-suites-darjeeling", name: "Himalayan Suites & Spa", city: "Darjeeling", region: "West Bengal", file: "himalayan-suites-darjeeling.pdf",
  ...mattress12,
  rooms: [
    room("kanchenjunga-suites-balcony", "Kanchenjunga Suites with Balcony", "28", four(8000, 8500, 10000, 11500), four(4500, 5000, 6500, 8000)),
    room("premium-valley-view-balcony", "Premium Valley View with Balcony", "07", four(7500, 8000, 9500, 11000), four(3500, 4000, 5500, 7000)),
    room("premium-kanchenjunga-view", "Premium Kanchenjunga View Room", "03", four(7500, 8000, 9500, 11000), four(3500, 4000, 5500, 7000)),
    room("attic-kanchenjunga-view", "Attic Kanchenjunga View Room", "06", four(6500, 7000, 8500, 10000), four(3000, 3500, 5000, 6500), { extra: "n/a" }),
  ],
});

export const nirvana = udaanCard({
  slug: "nirvana-darjeeling", name: "Nirvana Resort & Spa", city: "Darjeeling", region: "West Bengal", file: "nirvana-darjeeling.pdf",
  ...mattress12,
  rooms: [
    room("cottage-lawn-view", "Cottage Lawn View Room", "04", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("premium-view", "Premium View Room", "04", four(6500, 7000, 8500, 10000), four(3000, 3500, 5000, 6500)),
    room("premium-view-balcony", "Premium View Room with Balcony", "08", four(7000, 7500, 9000, 10500), four(3500, 4000, 5500, 7000)),
    room("premium-view-lawn", "Premium View Room with Lawn", "03", four(7000, 7500, 9000, 10500), four(3500, 4000, 5500, 7000)),
    room("family-view-balcony", "Family View Room with Balcony", "01", four(8000, 8500, 10000, 11500), four(4000, 4500, 6000, 7500)),
    room("attic-view-balcony", "Attic View Room with Balcony", "02", four(7500, 8000, 9500, 11000), four(4500, 5000, 6500, 8000)),
  ],
  notes: [{ id: "family-basis", kind: "info", needsConfirmation: false, text: "Family View Room with Balcony is priced DOUBLE (two guests), not 4-PAX." }],
});

export const maitree = udaanCard({
  slug: "maitree-darjeeling", name: "Maitree Hotel & Spa", city: "Darjeeling", region: "West Bengal", file: "maitree-darjeeling.pdf",
  extraLabel: "EXTRA BED", extra: { kind: "extra-bed" }, cnbLabel: "CNB ( 5 - 12 )",
  rooms: [
    room("premium-road-view", "Premium Road View Room", "16", four(5500, 6000, 7500, 9000), four(2500, 3000, 4500, 6000)),
    room("premium-suite-road-view", "Premium Suite Room Road View", "04", four(6000, 6500, 8000, 9500), four(2700, 3200, 4700, 6200)),
    room("premium-view", "Premium View Room", "10", four(6000, 6500, 8000, 9500), four(3000, 3500, 5000, 6500)),
    room("premium-plus-view", "Premium Plus View Room", "03", four(6500, 7000, 8500, 10000), four(3500, 4000, 5500, 7000)),
    room("premium-plus-view-standing-balcony", "Premium Plus View Room with Standing Balcony", "03", four(7000, 7500, 9000, 10500), four(4000, 4500, 6000, 7500)),
    room("luxury-view", "Luxury View Room", "05", four(7000, 7500, 9000, 10500), four(4000, 4500, 6000, 7500)),
    room("attic-view-balcony", "Attic View Room with Balcony", "05", four(7500, 8000, 9500, 11000), four(4000, 4500, 6000, 7500)),
    room("luxury-family-view", "Luxury Family View Room", "03", four(9000, 10000, 13000, 16000), four(6000, 7000, 10000, 13000), { basis: "4-pax" }),
    room("luxury-family-view-balcony", "Luxury Family View Room with Balcony", "01", four(11000, 12000, 15000, 18000), four(7000, 8000, 11000, 14000), { basis: "4-pax" }),
  ],
  notes: [{
    id: "extra-bed-age", kind: "info", needsConfirmation: false,
    text: "The column reads \"EXTRA BED\" with no age band (other Udaan sheets print \"EXTRA MATTRESS 12 YRS+\"), so any guest on an extra bed prices at it.",
  }],
});

export const dekeling = udaanCard({
  slug: "dekeling-darjeeling", name: "Dekeling Resort & Spa", city: "Darjeeling", region: "West Bengal", file: "dekeling-darjeeling.pdf",
  ...mattress12,
  rooms: [
    room("deluxe", "Deluxe Room", "02", four(4000, 4500, 6000, 7500), four(2000, 2500, 4000, 5500), { extra: "n/a" }),
    room("deluxe-view", "Deluxe View Room", "01", four(5000, 5500, 7000, 8500), four(2700, 3200, 4700, 6200), { extra: "n/a" }),
    room("premium-view", "Premium View Room", "05", four(6000, 6500, 8000, 9500), four(3000, 3500, 5000, 6500)),
    room("luxury-view", "Luxury View Room", "08", four(6500, 7000, 8500, 10000), four(3500, 4000, 5500, 7000)),
    room("luxury-view-balcony", "Luxury View Room with Balcony", "02", four(8000, 8500, 10000, 11500), four(4000, 4500, 6000, 7500)),
    room("british-suite-fireplace", "British Suite Room with Fireplace", "04", four(9500, 10000, 11500, 13000), four(5500, 6000, 7500, 9000)),
    room("family-view", "Family View Room", "03", four(6500, 7000, 8500, 10000), four(3500, 4000, 5500, 8000), {
      flags: [["low", "APAI", "Low-season APAI 8000 is 2500 above MAPAI 5500; every other row steps 1500. Stored as printed; confirm."]],
    }),
    room("luxury-family-view-balcony", "Luxury Family View Room with Balcony", "01", four(10000, 11000, 14000, 17000), four(6000, 7000, 10000, 13000), { basis: "4-pax" }),
    room("two-bhk-apartment", "02 BHK Apartment", "02", four(14000, 15000, 18000, 21000), four(6500, 7500, 10500, 13500), { basis: "4-pax" }),
  ],
  notes: [{
    id: "family-view-apai", kind: "typo", needsConfirmation: true,
    text: "Family View Room low-season APAI reads 8000 (MAPAI 5500 + 2500); the usual step is 1500. Stored as printed.",
    scope: { roomTypeId: "family-view", mealPlan: "APAI", seasonId: "low" },
  }],
});

export const khangChen = udaanCard({
  slug: "khang-chen-pelling", name: "Khang-Chen View Resort & Spa", city: "Pelling", region: "Sikkim", file: "khang-chen-pelling.pdf",
  ...mattress12,
  rooms: [
    room("premium", "Premium Room", "06", four(4500, 5000, 6500, 8000), four(2000, 2500, 4000, 55000), {
      flags: [["low", "APAI", "Low-season APAI printed 55000, probably a typo for 5500. Stored as printed; confirm with the hotel."]],
    }),
    room("premium-view", "Premium View Room", "02", four(5000, 5500, 7000, 8500), four(2500, 3000, 4500, 6000)),
    room("luxury-view", "Luxury View Room", "08", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("luxury-view-balcony", "Luxury View Room with Balcony", "08", four(7000, 7500, 9000, 10500), four(3500, 4000, 5500, 7000)),
    room("family-duplex-bathtub", "Family Duplex Room with Bathtub", "01", four(11000, 12000, 15000, 18000), four(5500, 6500, 9500, 12500), { basis: "4-pax" }),
  ],
  notes: [{
    id: "premium-apai", kind: "typo", needsConfirmation: true,
    text: "Premium Room low-season APAI reads 55000, probably a typo for 5500. Stored as printed.",
    scope: { roomTypeId: "premium", mealPlan: "APAI", seasonId: "low" },
  }],
});

export const olive = udaanCard({
  slug: "olive-pelling", name: "Olive Hotel & Spa", city: "Pelling", region: "Sikkim", file: "olive-pelling.pdf",
  ...mattress12,
  rooms: [
    room("deluxe", "Deluxe Room", "05", four(4000, 4500, 6000, 7500), four(2000, 2500, 4000, 5500)),
    room("super-deluxe", "Super Deluxe Room", "03", four(4500, 5000, 6500, 8000), four(2500, 3000, 4500, 6000)),
    room("premium-road-facing-balcony", "Premium Road Facing with Balcony", "06", four(4500, 5000, 6500, 8000), four(2500, 3000, 4500, 6000)),
    room("premium-valley-view-balcony", "Premium Valley View with Balcony", "09", four(5000, 5500, 7000, 8500), four(2700, 3200, 4700, 6200)),
    room("attic-road-facing-balcony", "Attic Road Facing with Balcony", "03", four(5500, 6000, 7500, 9000), four(3000, 3500, 5000, 6500)),
    room("attic-valley-view-balcony", "Attic Valley View with Balcony", "03", four(6000, 6500, 8000, 9500), four(3500, 4000, 5500, 7000)),
  ],
});

export const tashiGakhil = udaanCard({
  slug: "tashi-gakhil-lachung", name: "Tashi Gakhil", city: "Lachung", region: "Sikkim", file: "tashi-gakhil-lachung.pdf",
  extraLabel: "EXTRA MATTRESS 12 YRS+", extra: { kind: "extra-mattress", minAge: 12 }, cnbLabel: "CNB (05 - 12)",
  rooms: [
    room("deluxe", "Deluxe Room", "04", mapApOnly(6500, 8000), mapApOnly(4000, 5500), { extra: "n/a" }),
    room("super-deluxe", "Super Deluxe Room", "02", mapApOnly(7000, 8500), mapApOnly(4500, 6000)),
    room("premium-view", "Premium View Room", "07", mapApOnly(7000, 8500), mapApOnly(4500, 6000)),
    room("premium-view-balcony", "Premium View Room with Balcony", "05", mapApOnly(7500, 9000), mapApOnly(5000, 6500)),
  ],
  notes: [{ id: "meal-plans", kind: "info", needsConfirmation: false, text: "MAPAI and APAI only: no EPAI or CPAI rows." }],
});
