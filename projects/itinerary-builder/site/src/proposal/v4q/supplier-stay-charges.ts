/** The supplier's own basis and the quantity covered by each quoted rate. */
export interface StaySupplierCharge {
  label: string;
  basis: "night" | "stay";
  quantity: number;
  rate: number;
  kind?: "guest-supplement" | "meal-supplement";
}

export type StayChargeDraft = Omit<StaySupplierCharge, "rate"> & { id: string; rate: number | null; optional?: true };

export function stayChargeDraftsFromQuote(charges: readonly StaySupplierCharge[] = []): StayChargeDraft[] {
  return charges.map((charge, index) => ({
    ...charge, id: String(index), ...(charge.kind === "guest-supplement" && { optional: true }),
  }));
}

export function buildStayCharges(rows: readonly StayChargeDraft[]) {
  const completed: StaySupplierCharge[] = [];
  for (const { label, basis, quantity, rate, kind, optional } of rows) {
    if (rate === null) {
      if (optional) continue;
      return null;
    }
    completed.push({ label, basis, quantity, rate, ...(kind && { kind }) });
  }
  return completed;
}

function chargeMinorUnits(charge: StaySupplierCharge, nights: number) {
  const { basis, quantity, rate } = charge;
  if (!charge.label.trim() || (basis !== "night" && basis !== "stay")
    || !Number.isSafeInteger(quantity) || quantity < 1
    || !Number.isFinite(rate) || rate < 0
    || (basis === "night" && (!Number.isSafeInteger(nights) || nights < 1))) return null;
  const amount = Math.round(rate * 100) * quantity * (basis === "night" ? nights : 1);
  return Number.isSafeInteger(amount) ? amount : null;
}

export function stayChargeAmount(charge: StaySupplierCharge, nights: number) {
  const amount = chargeMinorUnits(charge, nights);
  return amount === null ? null : amount / 100;
}

/** Calculate in minor units so repeated nightly decimal rates add up exactly. */
export function stayChargesTotal(charges: readonly StaySupplierCharge[], nights: number) {
  if (!charges.length) return null;
  let total = 0;
  for (const charge of charges) {
    const amount = chargeMinorUnits(charge, nights);
    if (amount === null) return null;
    total += amount;
  }
  return Number.isSafeInteger(total) ? total / 100 : null;
}

export function stayMealSupplementTotal(charges: readonly StaySupplierCharge[], nights: number) {
  return stayChargesTotal(charges.filter(({ kind }) => kind === "meal-supplement"), nights);
}
