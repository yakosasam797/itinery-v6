import { describe, expect, it } from "vitest";
import {
  quoteBreakdown,
  type PlannerProposal,
} from "../site/src/proposal/direction-model";
import { sample } from "../site/src/proposal/model";
const quote = () => {
  const p: PlannerProposal = sample();
  p.days = [p.days[0]];
  p.days[0].services = p.days[0].services.slice(0, 2);
  p.days[0].services[0].price = 1000;
  p.days[0].services[0].id = "included";
  p.days[0].services[1].price = 500;
  p.days[0].services[1].id = "optional";
  p.days[0].services[1].optional = true;
  return p;
};
describe("proposal quote calculations", () => {
  it("excludes optional services before applying markup and tax", () => {
    const p = quote();
    p.pricing = {
      marginMode: "overall",
      marginPercent: 10,
      taxPercent: 18,
      serviceMargins: {},
    };
    expect(quoteBreakdown(p)).toEqual({
      base: 1000,
      margin: 100,
      tax: 198,
      total: 1298,
    });
  });
  it("applies service markup only to included items", () => {
    const p = quote();
    p.pricing = {
      marginMode: "service",
      marginPercent: 0,
      taxPercent: 5,
      serviceMargins: { included: 12.5, optional: 100 },
    };
    expect(quoteBreakdown(p)).toEqual({
      base: 1000,
      margin: 125,
      tax: 56,
      total: 1181,
    });
  });
  it("uses a package price as the base and rounds the final whole-rupee quote", () => {
    const p = quote();
    p.quotedPrice = 2500;
    p.pricing = {
      marginMode: "overall",
      marginPercent: 7.5,
      taxPercent: 18,
      serviceMargins: {},
    };
    expect(quoteBreakdown(p)).toEqual({
      base: 2500,
      margin: 188,
      tax: 484,
      total: 3172,
    });
  });
  it("recovers missing service markup data without crashing", () => {
    const p = quote();
    p.pricing = {
      marginMode: "service",
      marginPercent: 0,
      taxPercent: 0,
      serviceMargins: undefined as unknown as Record<string, number>,
    };
    expect(quoteBreakdown(p).total).toBe(1000);
  });
});
