import { describe, expect, it } from "vitest";
import {
  calculateVendorCost,
  costingContext,
  newVendorCosting,
  validVendorCosting,
  vendorCards,
  type VendorCosting,
} from "../site/src/proposal/vendor-rates";
import {
  initialOperationalProposal,
  operations,
  quoteFor,
  lineAmount,
  customerDocument,
  freeze,
  copyProposal,
  isOperationalProposal,
  readiness,
} from "../site/src/proposal/operations-model";
import { withoutService } from "../site/src/proposal/itinerary-timeline-model";

function setup(
  type = "Stay",
  cardId = type === "Stay"
    ? "hill-retreat"
    : type === "Transfer"
      ? "kochi-transfers"
      : "backwater-kayak",
) {
  const p = initialOperationalProposal();
  p.start = "2026-09-15";
  const s = p.days.flatMap((d) => d.services).find((s) => s.type === type)!;
  const card = vendorCards.find((c) => c.id === cardId)!;
  const c = newVendorCosting(p, s, 1, card);
  c.startDay = 1;
  c.endDay = type === "Stay" ? 3 : 1;
  c.taxBasis = "Not applicable";
  c.taxPercent = 0;
  const calc = () =>
    calculateVendorCost(p, s, { ...c, reviewContext: costingContext(p, s) });
  return { p, s, c, calc };
}
describe("vendor accommodation costing", () => {
  it("splits nights across seasons and excludes checkout", () => {
    const { calc } = setup();
    const r = calc();
    expect(r.issues).toEqual([]);
    expect(r.subtotal).toBe(10300);
    expect(r.sell).toBe(11845);
    expect(r.rows.map((r) => r.date)).toEqual(["2026-09-15", "2026-09-16"]);
  });
  it("multiplies rooms and resolves the selected meal plan", () => {
    const { p, c, calc } = setup();
    p.rooms = 2;
    p.travelers = 4;
    p.operations!.rooms.push({ ...p.operations!.rooms[0], id: "second" });
    c.mealPlan = "AP";
    expect(calc().subtotal).toBe(27400);
  });
  it("prices child beds nightly and preserves missing vs explicit free", () => {
    const { p, c, calc } = setup();
    p.travelers = 3;
    p.children = 1;
    const room = p.operations!.rooms[0];
    room.childAges = [7];
    room.childBeds = "With bed";
    expect(calc().subtotal).toBe(12700);
    room.childBeds = "Without bed";
    expect(calc().issues.join(" ")).toContain("rate not supplied");
    expect(calc().missing[0].key).toBe("child-without");
    c.overrides["child-without"] = {
      amount: 0,
      reason: "Supplier confirmed complimentary child meals",
    };
    expect(calc().issues).toEqual([]);
    expect(calc().subtotal).toBe(10300);
  });
  it("uses supplier adult bands for a twelve-year-old and supplied free sharing for age four", () => {
    const { p, c, calc } = setup();
    p.travelers = 3;
    p.children = 1;
    p.operations!.rooms[0].childAges = [12];
    expect(calc().subtotal).toBe(13900);
    p.operations!.rooms[0].childAges = [4];
    expect(calc().subtotal).toBe(10300);
    c.beds[`${p.operations!.rooms[0].id}:0`] = "With bed";
    expect(calc().missing[0].key).toBe("child-young-bed");
  });
  it("checks supplier per-category guest limits including infants", () => {
    const { p, calc } = setup();
    p.travelers = 4;
    p.infants = 2;
    p.operations!.rooms[0].infants = 2;
    expect(calc().issues.join(" ")).toContain(
      "one guest per extra-guest category",
    );
  });
  it("adds mandatory heating and does not invent winter rates", () => {
    const { p, c, calc } = setup();
    p.start = "2026-11-29";
    expect(calc().subtotal).toBe(12600);
    p.start = "2026-12-01";
    expect(calc().missing.map((v) => v.key)).toContain("room");
    expect(calc().subtotal).toBe(1000);
    c.overrides.room = {
      amount: 6000,
      reason: "Winter rate confirmed by supplier",
    };
    expect(calc().subtotal).toBe(13000);
    expect(calc().issues).toEqual([]);
  });
  it("keeps optional supplements out until selected and requires an unknown supplement rate", () => {
    const { c, calc } = setup();
    c.extras.bonfire = 1;
    expect(calc().subtotal).toBe(11800);
    c.extras.permit = 1;
    expect(calc().missing.map((v) => v.key)).toContain("extra:permit");
  });
  it("applies weekday multipliers only to nightly room rates", () => {
    const { p, s, c } = setup();
    const card = { ...vendorCards[0], weekdays: [2, 2, 2, 2, 2, 2, 2] };
    c.extras.bonfire = 1;
    expect(
      calculateVendorCost(p, s, { ...c, reviewContext: costingContext(p, s) }, [
        card,
      ]).subtotal,
    ).toBe(22100);
  });
});
describe("vendor activity and transport costing", () => {
  it("separates activity per-person and per-unit calculations and enforces capacity", () => {
    const { p, c, calc } = setup("Experience");
    p.start = "2026-10-20";
    expect(calc().subtotal).toBe(3600);
    c.option = "tandem";
    c.sessions = 2;
    expect(calc().subtotal).toBe(7200);
    p.travelers = 3;
    c.participants = 3;
    expect(calc().issues.join(" ")).toContain("2 places for 3 participants");
    c.units = 2;
    expect(calc().subtotal).toBe(14400);
    expect(calc().issues).toEqual([]);
  });
  it("enforces activity group adult minimum and maximum", () => {
    const { p, c, calc } = setup("Experience", "hill-walk");
    p.start = "2026-10-20";
    expect(calc().subtotal).toBe(2400);
    c.adults = 1;
    expect(calc().issues.join(" ")).toContain("at least 2 adults");
    c.adults = 2;
    c.participants = 9;
    p.travelers = 9;
    expect(calc().issues.join(" ")).toContain("at most 8");
  });
  it("uses directional route prices and exact night pickup boundaries", () => {
    const { p, c, calc } = setup("Transfer");
    p.start = "2026-10-20";
    c.pickupTime = "14:00";
    expect(calc().subtotal).toBe(1800);
    c.route = "City Zone A → Kochi Airport";
    expect(calc().subtotal).toBe(1700);
    c.pickupTime = "22:00";
    expect(calc().subtotal).toBe(2200);
    c.pickupTime = "05:59";
    expect(calc().subtotal).toBe(2200);
    c.pickupTime = "06:00";
    expect(calc().subtotal).toBe(1700);
  });
  it("checks seats and scales vehicles and trips without multiplying a per-pickup charge by vehicles", () => {
    const { p, c, calc } = setup("Transfer");
    p.start = "2026-10-20";
    p.travelers = 5;
    c.participants = 5;
    c.pickupTime = "23:00";
    expect(calc().issues.join(" ")).toContain("4 seats for 5 passengers");
    c.units = 2;
    c.sessions = 2;
    expect(calc().subtotal).toBe(8200);
    expect(calc().issues).toEqual([]);
  });
  it("does not treat package overage as included and calculates confirmed extra hours/km", () => {
    const { p, c, calc } = setup("Transfer");
    p.start = "2026-10-20";
    c.mode = "Local";
    c.pickupTime = "10:00";
    c.hours = 5;
    c.km = 45;
    expect(calc().missing.map((v) => v.key)).toEqual([
      "extra-hour",
      "extra-km",
    ]);
    c.overrides["extra-hour"] = {
      amount: 100,
      reason: "Supplier extra-hour quote",
    };
    c.overrides["extra-km"] = { amount: 10, reason: "Supplier extra-km quote" };
    expect(calc().subtotal).toBe(1950);
    expect(calc().issues).toEqual([]);
  });
});
describe("vendor commercial rules and lifecycle", () => {
  it("does not silently treat unconfirmed or unspecified supplier tax as zero", () => {
    const { c, calc } = setup("Experience");
    c.taxBasis = "Unconfirmed";
    c.taxPercent = null;
    expect(calc().issues.join(" ")).toContain("Confirm supplier tax");
    c.taxBasis = "Added";
    expect(calc().issues.join(" ")).toContain("unspecified tax is not zero");
  });
  it("applies added supplier tax then markup once; included tax is not added again", () => {
    const { p, c, calc } = setup("Experience");
    p.start = "2026-10-20";
    c.taxBasis = "Added";
    c.taxPercent = 18;
    c.markup = 15;
    expect(calc().supplierTotal).toBe(4248);
    expect(calc().sell).toBe(4885);
    c.taxBasis = "Included";
    expect(calc().supplierTotal).toBe(3600);
    expect(calc().supplierNet).toBe(3050.85);
    expect(calc().sell).toBe(4140);
  });
  it("no-charge decisions retain supplier cost and do not erase missing-rate issues", () => {
    const { p, c, calc } = setup("Experience");
    p.start = "2026-10-20";
    c.noCharge = true;
    expect(calc().sell).toBe(0);
    expect(calc().supplierTotal).toBe(3600);
    c.taxBasis = "Unconfirmed";
    expect(calc().issues).not.toEqual([]);
  });
  it("checks every service date against validity including seasonal crossovers", () => {
    const { p, c, calc } = setup();
    p.start = "2027-03-31";
    c.overrides.room = { amount: 4000, reason: "Confirmed March rate" };
    expect(calc().issues.join(" ")).toContain("not valid for 2027-04-01");
    c.endDay = 2;
    expect(calc().issues).toEqual([]);
  });
  it("recalculates and requires review when party, rooms or dates change", () => {
    const { p, s, c } = setup();
    c.reviewContext = costingContext(p, s);
    p.start = "2026-09-16";
    const r = calculateVendorCost(p, s, c);
    expect(r.subtotal).toBe(11600);
    expect(r.issues.join(" ")).toContain("Review and save");
  });
  it("persists valid source selections, feeds quotes, and excludes supplier metadata from customer documents", () => {
    const { p, s, c } = setup("Experience");
    p.start = "2026-10-20";
    p.pricing = {
      taxPercent: 5,
      marginMode: "overall",
      marginPercent: 10,
      serviceMargins: {},
    };
    p.days = p.days.map((d, i) => ({ ...d, services: i === 0 ? [s] : [] }));
    c.reviewContext = costingContext(p, s);
    p.operations!.costings = { [s.id]: c };
    p.operations!.rates[s.id] = "Priced";
    expect(validVendorCosting(c)).toBe(true);
    expect(isOperationalProposal(p)).toBe(true);
    expect(lineAmount(p, s)).toBe(3600);
    expect(quoteFor(p).total).toBe(4158);
    const doc = JSON.stringify(customerDocument(p));
    expect(doc).not.toContain("RC-ACT");
    expect(doc).not.toContain("costings");
    expect(doc).not.toContain("supplierTax");
    const frozen = freeze(p);
    const before = JSON.stringify(frozen);
    c.participants = 1;
    c.adults = 1;
    expect(JSON.stringify(frozen)).toBe(before);
    const copy = copyProposal(p);
    expect(Object.values(copy.operations!.costings!)).toHaveLength(1);
    expect(readiness(copy).join(" ")).toContain("Review and save");
    const removed = { ...p, ...withoutService(p, p.days[0].id, s.id) };
    expect(removed.operations!.costings?.[s.id]).toBeUndefined();
  });
  it("blocks incomplete included rates even with a package price, while excluding optional issues", () => {
    const { p, s, c } = setup("Experience");
    p.start = "2026-10-20";
    c.taxBasis = "Unconfirmed";
    c.reviewContext = costingContext(p, s);
    p.operations!.costings = { [s.id]: c };
    p.quotedPrice = 100000;
    expect(quoteFor(p).complete).toBe(false);
    s.optional = true;
    expect(quoteFor(p).complete).toBe(true);
  });
  it("rejects malformed stored structures and invalid overrides without confusing zero with missing", () => {
    const { c, calc } = setup();
    expect(validVendorCosting({ ...c, units: Infinity })).toBe(false);
    expect(validVendorCosting({ ...c, beds: null })).toBe(false);
    c.overrides.room = { amount: 0, reason: "" };
    expect(calc().issues.join(" ")).toContain("a reason");
  });
});
