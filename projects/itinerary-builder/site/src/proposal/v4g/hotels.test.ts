/** Spot checks: at least three printed numbers per hotel, read off each supplier PDF page. */
import { describe, expect, it } from "vitest";
import { gRateCards, gVendors, supplementAmount, type RateCardG } from ".";

const cards = gRateCards();
const card = (file: string): RateCardG => {
  const found = cards.find(({ source }) => source.file === file);
  if (!found) throw new Error(`No card for ${file}`);
  return found;
};
const base = (file: string, room: string, meal: string, season: string) =>
  card(file).roomTypes.find(({ id }) => id === room)?.rates[meal as "CPAI"]?.[season]?.amount;
const extra = (file: string, supplement: string, room: string, meal: string, season: string) =>
  supplementAmount(card(file).supplements.find(({ id }) => id === supplement)!, room, meal, season);

describe("V4 · G supplier rate cards", () => {
  it("has all 15 sheets, each with its source PDF, and one vendor per hotel", () => {
    expect(cards.map(({ source }) => source.file).sort()).toEqual([
      "alpine-gangtok.pdf", "blossom.pdf", "dekeling-darjeeling.pdf", "emerald-inn-munnar.pdf",
      "himalayan-suites-darjeeling.pdf", "keepsa-gangtok.pdf", "khang-chen-pelling.pdf", "lumino-dwellings-munnar.pdf",
      "maitree-darjeeling.pdf", "nirvana-darjeeling.pdf", "olive-pelling.pdf", "pride-sikkim-gangtok.pdf",
      "tashi-gakhil-lachung.pdf", "wayanad-village.pdf", "woodberry-gangtok.pdf",
    ]);
    const vendors = gVendors();
    expect(vendors).toHaveLength(15);
    expect(vendors.every(({ roles, categories }) => roles.includes("stay") && categories.includes("Hotel"))).toBe(true);
    expect(vendors.filter(({ city }) => city === "Gangtok").map(({ name }) => name)).toEqual([
      "Woodberry Hotel & Spa", "Alpine Resort", "Keepsa Hotel & Spa", "Pride Sikkim Hotel & Spa",
    ]);
  });

  it("Woodberry", () => {
    expect(base("woodberry-gangtok.pdf", "standard", "CPAI", "season")).toBe(4500);
    expect(base("woodberry-gangtok.pdf", "luxury-view-balcony", "APAI", "season")).toBe(10000);
    expect(base("woodberry-gangtok.pdf", "family", "MAPAI", "low")).toBe(5000);
    expect(extra("woodberry-gangtok.pdf", "extra", "standard", "CPAI", "season")).toBe("n/a");
    expect(extra("woodberry-gangtok.pdf", "extra", "premium", "CPAI", "low")).toBe(1500);
    expect(card("woodberry-gangtok.pdf").roomTypes.find(({ id }) => id === "premium")?.inventoryNote).toBe("23 rooms (as printed)");
  });

  it("Alpine", () => {
    expect(base("alpine-gangtok.pdf", "deluxe", "EPAI", "season")).toBe(3000);
    expect(base("alpine-gangtok.pdf", "premium", "APAI", "low")).toBe(6200);
    expect(base("alpine-gangtok.pdf", "luxury-balcony-fireplace", "CPAI", "season")).toBe(7500);
    expect(card("alpine-gangtok.pdf").supplements[0].label).toBe("EXTRA MATTRESS 12 +");
  });

  it("Keepsa", () => {
    expect(base("keepsa-gangtok.pdf", "premium-road-view", "CPAI", "season")).toBe(5000);
    expect(base("keepsa-gangtok.pdf", "luxury-view", "MAPAI", "low")).toBe(5000);
    expect(base("keepsa-gangtok.pdf", "luxury-suite-balcony", "APAI", "season")).toBe(10500);
    expect(card("keepsa-gangtok.pdf").roomTypes.find(({ id }) => id === "luxury-view")?.inventoryNote).toBe("21 rooms (as printed)");
  });

  it("Pride Sikkim", () => {
    expect(base("pride-sikkim-gangtok.pdf", "family-suite", "CPAI", "season")).toBe(14000);
    expect(base("pride-sikkim-gangtok.pdf", "family-suite", "APAI", "low")).toBe(15000);
    expect(base("pride-sikkim-gangtok.pdf", "standard", "EPAI", "low")).toBe(1500);
    expect(extra("pride-sikkim-gangtok.pdf", "extra", "deluxe-view-ac", "MAPAI", "season")).toBe("n/a");
    expect(card("pride-sikkim-gangtok.pdf").roomTypes.find(({ id }) => id === "family-suite")?.basis).toBe("4-pax");
  });

  it("Himalayan Suites", () => {
    expect(base("himalayan-suites-darjeeling.pdf", "kanchenjunga-suites-balcony", "EPAI", "season")).toBe(8000);
    expect(base("himalayan-suites-darjeeling.pdf", "premium-valley-view-balcony", "CPAI", "low")).toBe(4000);
    expect(base("himalayan-suites-darjeeling.pdf", "attic-kanchenjunga-view", "APAI", "season")).toBe(10000);
    expect(extra("himalayan-suites-darjeeling.pdf", "extra", "attic-kanchenjunga-view", "CPAI", "low")).toBe("n/a");
  });

  it("Nirvana", () => {
    expect(base("nirvana-darjeeling.pdf", "cottage-lawn-view", "EPAI", "season")).toBe(5500);
    expect(base("nirvana-darjeeling.pdf", "premium-view", "APAI", "season")).toBe(10000);
    expect(base("nirvana-darjeeling.pdf", "attic-view-balcony", "MAPAI", "low")).toBe(6500);
    expect(extra("nirvana-darjeeling.pdf", "cnb", "family-view-balcony", "APAI", "low")).toBe(2000);
  });

  it("Maitree", () => {
    expect(base("maitree-darjeeling.pdf", "premium-road-view", "CPAI", "season")).toBe(6000);
    expect(base("maitree-darjeeling.pdf", "luxury-family-view-balcony", "APAI", "season")).toBe(18000);
    expect(base("maitree-darjeeling.pdf", "premium-suite-road-view", "EPAI", "low")).toBe(2700);
    const extraBed = card("maitree-darjeeling.pdf").supplements[0];
    expect(extraBed.label).toBe("EXTRA BED");
    expect(extraBed.ageBand).toBeUndefined();
  });

  it("Dekeling", () => {
    expect(base("dekeling-darjeeling.pdf", "british-suite-fireplace", "CPAI", "season")).toBe(10000);
    expect(base("dekeling-darjeeling.pdf", "two-bhk-apartment", "APAI", "low")).toBe(13500);
    expect(base("dekeling-darjeeling.pdf", "deluxe-view", "EPAI", "low")).toBe(2700);
    // Printed 8000 (the step elsewhere is 1500): kept as written and flagged.
    const cell = card("dekeling-darjeeling.pdf").roomTypes.find(({ id }) => id === "family-view")!.rates.APAI!.low;
    expect(cell.amount).toBe(8000);
    expect(cell.flag).toMatch(/Stored as printed/);
  });

  it("Khang-Chen", () => {
    expect(base("khang-chen-pelling.pdf", "premium", "CPAI", "season")).toBe(5000);
    expect(base("khang-chen-pelling.pdf", "family-duplex-bathtub", "MAPAI", "low")).toBe(9500);
    expect(base("khang-chen-pelling.pdf", "luxury-view-balcony", "APAI", "season")).toBe(10500);
    // The printed typo stays as written, with a note flagged for confirmation.
    const cell = card("khang-chen-pelling.pdf").roomTypes.find(({ id }) => id === "premium")!.rates.APAI!.low;
    expect(cell.amount).toBe(55000);
    expect(cell.flag).toMatch(/probably a typo for 5500/);
    expect(card("khang-chen-pelling.pdf").notes.find(({ id }) => id === "premium-apai")?.needsConfirmation).toBe(true);
  });

  it("Olive", () => {
    expect(base("olive-pelling.pdf", "deluxe", "EPAI", "season")).toBe(4000);
    expect(base("olive-pelling.pdf", "premium-valley-view-balcony", "CPAI", "low")).toBe(3200);
    expect(base("olive-pelling.pdf", "attic-valley-view-balcony", "APAI", "season")).toBe(9500);
  });

  it("Tashi Gakhil", () => {
    expect(card("tashi-gakhil-lachung.pdf").mealPlans).toEqual(["MAPAI", "APAI"]);
    expect(base("tashi-gakhil-lachung.pdf", "deluxe", "MAPAI", "season")).toBe(6500);
    expect(base("tashi-gakhil-lachung.pdf", "premium-view-balcony", "APAI", "low")).toBe(6500);
    expect(extra("tashi-gakhil-lachung.pdf", "extra", "super-deluxe", "APAI", "season")).toBe(2500);
    expect(extra("tashi-gakhil-lachung.pdf", "extra", "deluxe", "MAPAI", "low")).toBe("n/a");
  });

  it("Wayanad Village Resort", () => {
    const silver = card("wayanad-village.pdf").roomTypes.find(({ id }) => id === "silver")!;
    expect(silver.rates.CPAI!.normal).toEqual({ amount: 5000, rack: 5200, nonCommissionable: 4464 });
    expect(base("wayanad-village.pdf", "palladium", "APAI", "peak")).toBe(9900);
    expect(base("wayanad-village.pdf", "gold", "MAPAI", "peak")).toBe(7300);
    expect(extra("wayanad-village.pdf", "extra-child", "silver", "APAI", "normal")).toBe(1300);
    expect(extra("wayanad-village.pdf", "extra-adult", "silver", "MAPAI", "peak")).toBe(1500);
    expect(card("wayanad-village.pdf").unpriced[0]).toMatchObject({ from: "2022-12-21", to: "2022-12-31" });
  });

  it("The Blossom Resort", () => {
    expect(base("blossom.pdf", "hill-view", "CPAI", "normal")).toBe(5000);
    expect(base("blossom.pdf", "suite", "APAI", "peak")).toBe(9050);
    expect(base("blossom.pdf", "one-bed-garden", "MAPAI", "peak")).toBe(7650);
    expect(base("blossom.pdf", "hill-view", "CPAI", "peak")).toBeUndefined();
    expect(extra("blossom.pdf", "extra-adult", "suite", "CPAI", "normal")).toBe(1200);
    expect(card("blossom.pdf").hotel.city).toBe("Not stated");
  });

  it("Emerald Inn", () => {
    expect(base("emerald-inn-munnar.pdf", "deluxe", "CPAI", "jun-sep")).toBe(1400);
    expect(base("emerald-inn-munnar.pdf", "suite", "MAPAI", "oct-jan")).toBe(3300);
    expect(card("emerald-inn-munnar.pdf").roomTypes.find(({ id }) => id === "premium")!.rates.CPAI!["jun-sep"].rack).toBe(3900);
    expect(extra("emerald-inn-munnar.pdf", "extra-bed-pax", "deluxe", "MAPAI", "oct-jan")).toBe(850);
    expect(extra("emerald-inn-munnar.pdf", "child-no-bed", "deluxe", "MAPAI", "oct-jan")).toBeUndefined();
  });

  it("Lumino Dwellings", () => {
    expect(base("lumino-dwellings-munnar.pdf", "galaxy", "CPAI", "jun-sep")).toBe(1200);
    expect(base("lumino-dwellings-munnar.pdf", "three-bedded", "MAPAI", "oct-jan")).toBe(3300);
    expect(extra("lumino-dwellings-munnar.pdf", "extra-bed-pax", "galaxy", "CPAI", "jun-sep")).toBe(400);
    expect(card("lumino-dwellings-munnar.pdf").roomTypes.find(({ id }) => id === "three-bedded")?.basis).toBe("triple");
    expect(card("lumino-dwellings-munnar.pdf").extras.find(({ name }) => name === "Breakfast")?.amount).toBe(150);
  });
});
