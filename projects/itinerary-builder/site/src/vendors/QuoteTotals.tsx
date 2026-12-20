import { Divider, ItemList, Money } from "@paryatech/ui";
import type { QuoteResult } from "../supply";

export function QuoteTotals({
  result, markupPercent, compact = false,
}: {
  result: QuoteResult;
  markupPercent?: number;
  compact?: boolean;
}) {
  const money = (value: number) => <Money value={value} currency={result.currency} />;
  const lines = new Map(result.lines.map((line) => [line.id, line]));
  const taxes = new Map<string, { label: string; amount: number; nights: number; included: boolean }>();
  for (const row of result.taxRows) {
    if (!row.ratePercent || !row.amount || row.mode === "exempt") continue;
    const key = row.ratePercent + ":" + row.mode;
    const current = taxes.get(key);
    const line = lines.get(row.lineId);
    taxes.set(key, {
      label: "GST " + row.ratePercent + "%",
      included: row.mode === "inclusive",
      amount: (current?.amount ?? 0) + row.amount,
      nights: (current?.nights ?? 0) + (line?.taxScope === "room" ? line.quantity : 0),
    });
  }
  const gst = [...taxes.entries()].map(([id, tax]) => ({
    id,
    label: tax.label + (tax.nights ? " on " + tax.nights + (tax.nights === 1 ? " room-night" : " room-nights") : "") + (tax.included ? " · included" : ""),
    value: money(tax.amount),
  }));
  const { total, sellEstimate } = result;
  const blocked = total == null || sellEstimate == null;
  const knownCost = result.subtotal + result.taxRows.reduce((sum, row) => sum + (row.added ?? 0), 0);
  const hasKnownCost = result.lines.some((line) => line.amount != null && line.paidBy !== "customer");
  const items = [
    ...(!blocked || gst.length ? [{ id: "supplier-price", label: "Supplier price", value: money(result.subtotal) }] : []),
    ...(gst.length ? gst : !blocked ? [{
      id: "gst",
      label: "GST",
      value: result.taxRows.some(({ mode }) => mode === "inclusive") ? "Included" : "Not applicable",
    }] : []),
    ...(blocked ? [{
      id: "known",
      label: "Known so far",
      value: hasKnownCost ? money(knownCost) : <span aria-label="Not priced">—</span>,
    }] : [
      { id: "cost", label: "Your cost", value: money(total) },
      {
        id: "markup",
        label: markupPercent === undefined ? "Markup" : "Markup " + markupPercent + "%",
        value: money(sellEstimate - total),
      },
    ]),
  ];
  if (compact)
    return (
      <><dl className="vendors-quote-compact">
        {items.map(({ id, label, value }) => (
          <div key={id}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {!blocked && <><dl className="vendors-quote-compact"><div className="vendors-quote-compact-total"><dt>Selling price</dt><dd>{money(sellEstimate)}</dd></div></dl><Divider /></>}
      </>
    );
  return (
    <>
      <ItemList items={items} />
      {!blocked && (
        <div className="vendors-receipt-total" id="vendor-price-total" tabIndex={-1} aria-live="polite">
          <ItemList items={[{ id: "selling", label: <strong>Selling price</strong>,
            value: <Money value={sellEstimate} currency={result.currency} size="lg" /> }]} />
        </div>
      )}
    </>
  );
}
