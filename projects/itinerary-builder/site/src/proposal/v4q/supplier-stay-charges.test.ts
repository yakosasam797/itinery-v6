import { describe, expect, it } from "vitest";
import { buildStayCharges, stayChargeAmount, stayChargesTotal, type StaySupplierCharge } from "./supplier-stay-charges";

describe("stay supplier charges", () => {
  const deluxe: StaySupplierCharge = { label: "Deluxe", basis: "night", quantity: 2, rate: 4150.10 };
  const standard: StaySupplierCharge = { label: "Standard", basis: "night", quantity: 1, rate: 3240.37 };
  const extraBed: StaySupplierCharge = { label: "Child with extra bed", basis: "stay", quantity: 1, rate: 2500.23 };
  const infant: StaySupplierCharge = { label: "Infant cot, included", basis: "stay", quantity: 1, rate: 0 };

  it("combines room nights, once-per-stay supplements and explicitly free extras", () => {
    expect(stayChargeAmount(deluxe, 3)).toBe(24900.60);
    expect(stayChargeAmount(infant, 3)).toBe(0);
    expect(stayChargesTotal([deluxe, standard, extraBed, infant], 3)).toBe(37121.94);
  });

  it("requires a valid basis, quantity and rate for every saved charge", () => {
    expect(stayChargesTotal([], 3)).toBeNull();
    expect(stayChargesTotal([deluxe], 0)).toBeNull();
    expect(stayChargesTotal([extraBed, { ...infant, label: "" }], 3)).toBeNull();
    expect(stayChargesTotal([{ ...deluxe, quantity: 1.5 }], 3)).toBeNull();
    expect(stayChargesTotal([{ ...deluxe, rate: -30 }], 3)).toBeNull();
  });

  it("requires room rates and omits blank optional supplements while keeping an explicit zero", () => {
    const room = { ...standard, id: "room" };
    const suggested = { ...extraBed, id: "bed", rate: null, optional: true } as const;
    const included = { ...infant, id: "infant", optional: true } as const;
    expect(buildStayCharges([{ ...room, rate: null }, suggested])).toBeNull();
    expect(buildStayCharges([room, suggested, included])).toEqual([standard, infant]);
  });
});
