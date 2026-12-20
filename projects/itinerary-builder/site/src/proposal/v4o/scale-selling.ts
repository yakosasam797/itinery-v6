import { splitAmount } from "../customer/price-breakdown";
import type { DetailedSellingDraft, SellingCharge } from "../v4p/detailed";

/** Carry the proportions and traveller assignments forward when the included total changes. */
export function scaleIncludedCharges(draft: DetailedSellingDraft, includedIds: string[], total: number): DetailedSellingDraft | null {
  const lines = includedIds.flatMap((id) => (draft.charges[id] ?? []).map((charge) => ({ id, charge })));
  const amounts = splitAmount(total, lines.map(({ charge }) => charge.amount));
  if (!amounts) return null;
  const byService = new Map<string, SellingCharge[]>();
  lines.forEach(({ id, charge }, index) => {
    const charges = byService.get(id) ?? [];
    charges.push({ ...charge, amount: amounts[index] });
    byService.set(id, charges);
  });
  return { ...draft, charges: { ...draft.charges, ...Object.fromEntries(byService) } };
}
