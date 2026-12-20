import { expect, test } from "vitest";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { vendorQuoteRequestText } from "../v4r/vendor-quote-request-model";
import { calculateTransportCost, transportCapacityWarnings, transportCostLines, type TransportPricing, type TransportQuote } from "./transport-cost";

const vehicle = { model: "Toyota Innova Crysta", exactModel: true, count: 2, seatsPerVehicle: 6, bagsPerVehicle: 4, checkedBags: 9, handBags: 5 };
const quote = (pricing: TransportPricing): TransportQuote => ({ vehicle, pricing });

test("a fixed fare charges each requested vehicle and applies group fees once", () => {
  expect(calculateTransportCost(quote({ kind: "fixed", rate: 1375.5, fees: 300.23 }))).toBe(3051.23);
});

test("a local package applies both hourly and distance overages to every vehicle", () => {
  const pricing = { kind: "local", rate: 2500, includedHours: 8, hours: 9.5, includedKm: 80, km: 114.5, extraHourRate: 350, extraKmRate: 18, fees: 200 } as const;
  expect(calculateTransportCost(quote(pricing))).toBe(7492);
  expect(calculateTransportCost(quote({ ...pricing, extraHourRate: undefined }))).toBeNull();
});

test("outstation bills the greater of the hire minimum or actual and garage distance", () => {
  const pricing = { kind: "outstation", days: 3, rate: 18.5, km: 380, garageKm: 80, minimumKm: 250, driverAllowance: 500, fees: 700 } as const;
  expect(calculateTransportCost(quote(pricing))).toBe(31450);
  expect(transportCostLines(quote({ ...pricing, km: 900 }))).toContainEqual({ label: "Billable kilometres", quantity: 980, amountInCents: 3626000 });
});

test("daily hire pools the distance allowance and applies driver allowance and overage", () => {
  const pricing = { kind: "daily", days: 2, rate: 2500, km: 390, includedKm: 160, extraKmRate: 15, driverAllowance: 300, fees: 400 } as const;
  expect(calculateTransportCost(quote(pricing))).toBe(13700);
  expect(calculateTransportCost(quote({ ...pricing, days: 2.5 }))).toBeNull();
});

test("fractional distance rounds each vehicle charge once and rejects invalid rates", () => {
  const pricing = { kind: "outstation", days: 1, rate: 1.01, km: 0.5 } as const;
  expect(calculateTransportCost(quote(pricing))).toBe(1.02);
  expect(calculateTransportCost(quote({ ...pricing, rate: -1 }))).toBeNull();
  expect(calculateTransportCost(quote({ ...pricing, rate: 1.015 }))).toBeNull();
  expect(calculateTransportCost({ ...quote(pricing), vehicle: { ...vehicle, count: 0 } })).toBeNull();
});

test("the vendor sees typed requirements and passenger seats without agency rates", () => {
  const proposal = { start: "2027-02-06", days: [{ location: "Jaipur" }], travelers: 13 } as OperationalProposal;
  const service = { id: "pickup", title: "Airport pickup", type: "Transfer", time: "12:00" } as Service;
  const entered: TransportQuote = {
    ...quote({ kind: "outstation", days: 3, km: 616, rate: 18.27, driverAllowance: 789, fees: 213 }),
    purpose: "airport-pickup", pickup: "Jaipur airport", dropoff: "Hotel",
  };
  const text = vendorQuoteRequestText(proposal, service, 0, entered);
  expect(text).toContain("Airport pickup");
  expect(text).toContain("Jaipur airport → Hotel");
  expect(text).toContain("2 vehicles, Toyota Innova Crysta (exact model required), 6 passenger seats per vehicle, excluding driver");
  expect(text).toContain("9 checked, 5 hand luggage");
  expect(text).toContain("616 km per vehicle");
  expect(text).toContain("Per kilometre");
  for (const amount of ["18.27", "789", "213"]) expect(text).not.toContain(amount);
  expect(transportCapacityWarnings(proposal, service, entered)).toHaveLength(2);
});
