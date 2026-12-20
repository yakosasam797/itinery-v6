import { describe, it, expect } from "vitest";
import {
  initialOperationalProposal,
  isOperationalProposal,
  operations,
  quoteFor,
  customerDocument,
  readiness,
} from "../site/src/proposal/operations-model";
import {
  calculateVendorCost,
  costingContext,
  newVendorCosting,
  vendorCards,
  validVendorCosting,
} from "../site/src/proposal/vendor-rates";
import {
  costingStatus,
  supplierMoney,
} from "../site/src/proposal/service-rate-cards";
function setup(id = "rc-acc-2627", start = "2026-12-18") {
  const p = initialOperationalProposal();
  p.start = start;
  const card = vendorCards.find((x) => x.id === id)!;
  let s = p.days.flatMap((d) => d.services).find((s) => s.type === card.type);
  if (!s) {
    s = { ...p.days[0].services[0], id: "visa-test", type: card.type };
    p.days[0].services.push(s);
  }
  const c = newVendorCosting(p, s, 1, card);
  c.endDay = card.type === "Stay" ? 4 : 1;
  const d = c.detail!;
  d.rateConfirmed = true;
  d.availabilityConfirmed = true;
  d.confirmationReference = "Supplier email REF-21";
  d.weekendRule = "Fri/Sat";
  d.weekendEvidence = "Vendor confirms Fri/Sat, REF-21";
  d.taxEvidence = "Supplier confirms no additional tax, REF-21";
  c.taxBasis = "Not applicable";
  d.pickup = "Kochi Airport";
  d.dropoff = "City hotel";
  d.requestedSession = "09:00";
  c.pickupTime = "09:00";
  const calc = () =>
    calculateVendorCost(p, s!, { ...c, reviewContext: costingContext(p, s!) });
  return { p, s: s!, c, d, calc };
}
describe("live-reference accommodation rules", () => {
  it("splits seasons and applies the explicitly confirmed Fri/Sat uplift per night", () => {
    const { p, c, calc } = setup();
    p.travelers = 3;
    p.children = 1;
    p.operations!.rooms[0].childAges = [8];
    const r = calc();
    expect(r.issues).toEqual([]);
    expect(r.subtotal).toBe(26300);
    expect(
      r.rows.filter((x) => x.key.startsWith("weekend:")).map((x) => x.date),
    ).toEqual(["2026-12-18", "2026-12-19"]);
    expect(
      r.rows.filter((x) => x.key.startsWith("room:")).map((x) => x.date),
    ).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
    c.mealPlan = "CP";
    expect(calc().subtotal).toBe(28700);
  });
  it("does not assume either conflicting weekend rule", () => {
    const { d, calc } = setup();
    d.weekendRule = "Unconfirmed";
    expect(costingStatus(calc())).toBe("Needs confirmation");
    expect(calc().rows.some((r) => r.key.startsWith("weekend:"))).toBe(false);
  });
  it("enforces hard blackout independently of manual rate overrides", () => {
    const { c, calc } = setup("rc-acc-2627", "2026-12-24");
    c.overrides["room:2026-12-25"] = { amount: 1, reason: "Discount" };
    expect(costingStatus(calc())).toBe("Cannot sell");
    expect(calc().blocking!.join(" ")).toContain("hard blackout");
  });
  it("refuses a short peak stay and excludes checkout from blackouts", () => {
    const { c, calc } = setup("rc-acc-2627", "2026-12-22");
    c.endDay = 3;
    expect(calc().blocking!.join(" ")).toContain("minimum stay");
    c.endDay = 4;
    expect(calc().blocking).toEqual([]);
    expect(calc().rows.some((r) => r.date === "2026-12-25")).toBe(false);
  });
  it("keeps an April season gap and dates outside card validity unresolved", () => {
    const gap = setup("rc-acc-2627", "2026-04-01");
    expect(
      gap.calc().missing.filter((x) => x.key.startsWith("room:")),
    ).toHaveLength(3);
    const expired = setup("rc-acc-2627", "2027-03-31");
    expect(expired.calc().blocking!.join(" ")).toContain("not valid");
  });
  it("applies mandatory gala per adult and requires child gala treatment", () => {
    const { p, c, d, calc } = setup("rc-acc-2627", "2026-12-29");
    expect(calc().rows.find((x) => x.key === "gala:2026-12-31")?.amount).toBe(
      9000,
    );
    p.travelers = 3;
    p.children = 1;
    p.operations!.rooms[0].childAges = [4];
    expect(calc().issues.join(" ")).toContain("gala treatment");
    d.galaChildrenConfirmed = true;
    expect(calc().issues).toEqual([]);
    c.endDay = 3;
    expect(calc().rows.find((x) => x.key.startsWith("gala:"))).toBeUndefined();
  });
  it("uses disjoint child bands and supplied category limits", () => {
    const { p, c, calc } = setup("rc-acc-2627", "2026-10-12");
    c.endDay = 2;
    p.travelers = 4;
    p.children = 2;
    p.operations!.rooms[0].childAges = [4, 8];
    expect(calc().subtotal).toBe(7300);
    c.beds[`${p.operations!.rooms[0].id}:1`] = "With bed";
    expect(calc().subtotal).toBe(8000);
    c.beds = {};
    p.operations!.rooms[0].childAges = [8, 9];
    expect(calc().blocking!.join(" ")).toContain("category limits");
  });
  it("preserves included tax without inventing a percentage or charging it twice", () => {
    const { c, d, calc } = setup("rc-acc-2627", "2026-10-12");
    c.taxBasis = "Included";
    c.taxPercent = null;
    d.taxEvidence = "Room and meal rates include GST, saved supplier policy";
    expect(calc().taxConfirmed).toBe(true);
    expect(calc().taxIncludedWithoutBreakdown).toBe(true);
    expect(calc().supplierTotal).toBe(calc().subtotal);
  });
});
describe("live-reference transport pricing", () => {
  it("prices one-way directions differently and night pickup once per pickup", () => {
    const { c, d, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    d.method = "One way";
    c.vehicle = "MUV";
    c.pickupTime = "22:00";
    expect(calc().subtotal).toBe(3100);
    c.route = "City Zone A → Kochi Airport";
    expect(calc().subtotal).toBe(3000);
    c.units = 2;
    expect(calc().subtotal).toBe(5500);
  });
  it("leaves excess local usage unpriced until a reasoned override", () => {
    const { c, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    c.hours = 5;
    c.km = 45;
    expect(calc().missing.map((x) => x.key)).toEqual([
      "extra-hour",
      "extra-km",
    ]);
    c.overrides["extra-hour"] = { amount: 200, reason: "Supplier quote" };
    c.overrides["extra-km"] = { amount: 15, reason: "Supplier quote" };
    expect(calc().subtotal).toBe(2075);
    expect(calc().issues).toEqual([]);
  });
  it("keeps all six airport charge treatments unresolved without inventing a night fee", () => {
    const { c, d, calc } = setup("rc-air-2026", "2026-10-12");
    d.seatsPerVehicle = 4;
    c.pickupTime = "23:00";
    expect(calc().missing).toHaveLength(6);
    expect(calc().rows.some((r) => r.key === "night-pickup")).toBe(false);
    for (const key of ["driver", "fuel", "tolls", "parking", "night", "stops"])
      d.charges[key] = {
        treatment: "Included",
        amount: null,
        reason: "Fixed fare inclusion confirmed",
      };
    expect(calc().issues).toEqual([]);
    expect(calc().subtotal).toBe(2200);
  });
  it("charges outstation km by each day's agreed minimum, without a second daily hire fare", () => {
    const { c, d, calc } = setup("rc-kerala-private-hire", "2026-10-12");
    d.method = "Outstation";
    c.endDay = 2;
    c.km = 100;
    d.dailyUsage["2"] = { km: 300, hours: 5 };
    d.minimumKmPerDay = 250;
    d.charges.driver = {
      treatment: "Included",
      amount: null,
      reason: "Driver included",
    };
    expect(calc().subtotal).toBe(7700);
    expect(calc().rows.filter((x) => x.key === "outstation")).toHaveLength(2);
    expect(calc().issues).toEqual([]);
  });
  it("applies daily hire once per vehicle-day", () => {
    const { c, d, calc } = setup("rc-kerala-private-hire", "2026-10-12");
    d.method = "Daily hire";
    c.vehicle = "MUV";
    c.endDay = 3;
    d.charges["daily-inclusions"] = {
      treatment: "Included",
      amount: null,
      reason: "Supplier confirms daily inclusions",
    };
    expect(calc().subtotal).toBe(19500);
    expect(calc().issues).toEqual([]);
  });
  it("charges the circuit once plus vehicle extras, and refuses the wrong duration", () => {
    const { c, d, calc } = setup("rc-kerala-private-hire", "2026-10-12");
    d.method = "Whole trip";
    c.route = "3-day Kerala circuit";
    c.vehicle = "Van";
    c.endDay = 3;
    expect(calc().subtotal).toBe(22200);
    expect(calc().issues).toEqual([]);
    c.endDay = 2;
    expect(costingStatus(calc())).toBe("Cannot sell");
  });
  it("limits the Christmas surcharge to one-way private hire", () => {
    const { c, d, calc } = setup("rc-kerala-private-hire", "2026-12-24");
    d.method = "One way";
    expect(calc().subtotal).toBe(2300);
    d.method = "Local";
    expect(calc().subtotal).toBe(1800);
  });
  it("checks staff seats and confirmed luggage capacity", () => {
    const { d, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    d.staffSeats = 3;
    expect(costingStatus(calc())).toBe("Cannot sell");
    d.staffSeats = 0;
    d.bags = 3;
    expect(calc().issues.join(" ")).toContain("luggage capacity");
    d.bagsPerVehicle = 2;
    expect(costingStatus(calc())).toBe("Cannot sell");
  });
});
describe("activity, visa and costing integrity", () => {
  it("separates participant sessions from unit sessions and capacity", () => {
    const { p, c, d, calc } = setup("rc-act-kayak-trail", "2026-10-12");
    p.travelers = 3;
    c.participants = 3;
    d.participantGroups[0].count = 3;
    c.option = "tandem";
    c.units = 2;
    expect(calc().subtotal).toBe(7200);
    c.sessions = 2;
    expect(calc().subtotal).toBe(14400);
    c.units = 1;
    expect(costingStatus(calc())).toBe("Cannot sell");
  });
  it("does not double charge a transfer already costed elsewhere", () => {
    const { c, d, calc } = setup("rc-act-kayak-trail", "2026-10-12");
    c.extras.transfer = 1;
    expect(calc().missing.map((x) => x.key)).toContain("activity-transfer");
    d.transferCostedElsewhere = true;
    expect(calc().subtotal).toBe(3600);
    expect(calc().missing).toEqual([]);
  });
  it("selects visa periods and optional express per applicant", () => {
    const { p, c, d, calc } = setup("rc-visa-uae", "2026-05-01");
    d.nationality = "Indian";
    d.applyFrom = "India";
    expect(calc().subtotal).toBe(16800);
    p.start = "2026-07-01";
    d.applicationDate = "2026-07-01";
    expect(calc().subtotal).toBe(17600);
    d.express = true;
    expect(calc().subtotal).toBe(26600);
    c.option = "90";
    expect(calc().missing.map((x) => x.key)).toContain("visa:3");
  });
  it("refuses unsupported passport scope and expired visa service dates", () => {
    const { d, calc } = setup("rc-visa-uae", "2026-11-01");
    d.nationality = "Other";
    expect(costingStatus(calc())).toBe("Cannot sell");
    expect(calc().blocking!.join(" ")).toContain("passport holders");
  });
  it("keeps unknown supplier tax distinct from explicit no additional tax", () => {
    const { c, d, calc } = setup("rc-act-kayak-trail", "2026-10-12");
    c.taxBasis = "Added";
    c.taxPercent = null;
    expect(calc().taxConfirmed).toBe(false);
    c.taxPercent = 5;
    expect(calc().supplierTotal).toBe(3780);
    d.taxEvidence = "";
    expect(calc().issues.join(" ")).toContain("evidence");
  });
  it("requires explicit acknowledgement of additional proposal markup", () => {
    const { p, d, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    p.pricing = {
      taxPercent: 0,
      marginMode: "overall",
      marginPercent: 10,
      serviceMargins: {},
    };
    expect(calc().issues.join(" ")).toContain("double charging");
    d.allowAdditionalMarkup = true;
    expect(calc().issues).toEqual([]);
  });
  it("persists detailed requirements and excludes them from customer data", () => {
    const { p, s, c, d } = setup("rc-kochi-local-transfers", "2026-10-12");
    c.reviewContext = costingContext(p, s);
    p.operations!.costings = { [s.id]: c };
    expect(validVendorCosting(c)).toBe(true);
    expect(isOperationalProposal(JSON.parse(JSON.stringify(p)))).toBe(true);
    expect(JSON.stringify(customerDocument(p))).not.toContain(
      d.confirmationReference,
    );
    expect(JSON.stringify(customerDocument(p))).not.toContain("rc-kochi");
    d.availabilityConfirmed = false;
    expect(quoteFor(p).complete).toBe(false);
    expect(readiness(p).length).toBeGreaterThan(0);
  });
  it("invalidates reviewed requirements after dates or travelers change", () => {
    const { p, s, c } = setup("rc-kochi-local-transfers", "2026-10-12");
    c.reviewContext = costingContext(p, s);
    p.start = "2026-10-13";
    expect(calculateVendorCost(p, s, c).issues.join(" ")).toContain("changed");
  });
  it("rejects malformed persisted detail", () => {
    const { c } = setup();
    expect(
      validVendorCosting({ ...c, detail: { ...c.detail, charges: null } }),
    ).toBe(false);
    expect(
      validVendorCosting({
        ...c,
        detail: {
          ...c.detail,
          participantGroups: [
            { id: "x", category: "Everyone", age: null, count: -1 },
          ],
        },
      }),
    ).toBe(false);
  });
  it("preserves supplier amounts to paise while rounding the final service sell once", () => {
    const { c, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    c.taxBasis = "Added";
    c.taxPercent = 5;
    c.adjustments = [
      { id: "a", label: "Negotiated charge REF-21", amount: 0.5, quantity: 1 },
    ];
    const r = calc();
    expect(r.subtotal).toBe(1800.5);
    expect(r.supplierTax).toBe(90.03);
    expect(r.supplierTotal).toBe(1890.53);
    expect(r.sell).toBe(2174);
    expect(supplierMoney(r.supplierTotal)).toBe("₹1,890.53");
  });
  it("keeps supplier cost and the source markup when a reasoned selling total is negotiated", () => {
    const { c, d, calc } = setup("rc-kochi-local-transfers", "2026-10-12");
    d.sellingOverride = { amount: 1700, reason: "" };
    expect(calc().issues.join(" ")).toContain("negotiated service selling");
    d.sellingOverride.reason = "Agency-funded discount";
    expect(calc().supplierTotal).toBe(1800);
    expect(calc().sell).toBe(1700);
    expect(c.markup).toBe(15);
    expect(costingStatus(calc())).toBe("Manual override");
    c.noCharge = true;
    expect(calc().sell).toBe(0);
    expect(calc().supplierTotal).toBe(1800);
  });
});
