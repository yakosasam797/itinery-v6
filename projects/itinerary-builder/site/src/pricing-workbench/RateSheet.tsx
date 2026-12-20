import { useState } from "react";
import { Button, DateText, ItemList, Panel, TextLink } from "@paryatech/ui";
import type { RateCard, Supplier } from "../supply";
import { cardName } from "../vendors/model";
import { matrices, visaFeesByPeriod } from "../vendors/matrix-model";
import { valuesFor } from "../vendors/PriceMatrix";
import { RateMatrixView } from "../vendors/RateMatrixView.gap";
import { round4Version } from "../proposal/variant";

export function fullCardHref(card: RateCard, tab = "prices", focus?: string, edit?: boolean) {
  const params = new URLSearchParams({
    version: round4Version(),
    module: "vendors",
    vendorView: "rate-card",
    id: card.id,
    tab,
    from: "global",
  });
  if (focus) params.set("focus", focus);
  if (edit) params.set("editing", "1");
  return "proposal.html?" + params;
}

export function SavedMarkup({ card, href = fullCardHref(card, "taxes") }: { card: RateCard; href?: string }) {
  return <ItemList items={[{
    id: card.id,
    label: "Saved markup",
    meta: <TextLink href={href}>Open Taxes & markup</TextLink>,
    value: `${card.markupPercent}%`,
  }]} />;
}

export function RateSheet({ card, supplier }: { card: RateCard; supplier?: Supplier }) {
  const [open, setOpen] = useState(false);
  const name = cardName(card, supplier);
  const specs = matrices(card)
    .map((spec) => card.kind === "visa" ? visaFeesByPeriod(spec) : spec)
    .filter((spec) => spec.rows.length && spec.groups.some((group) => group.columns.length));
  return (
    <Panel title={name} meta={<span className="pricing-date"><DateText value={card.validFrom} /> – <DateText value={card.validTo} /></span>}
      actions={<Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide rates" : "View rates"}</Button>}>
      <SavedMarkup card={card} />
      {open && <div className="pricing-stack">
        <TextLink href={fullCardHref(card)}>Open full rate card</TextLink>
        {specs.map((spec) => <RateMatrixView key={spec.id} label={spec.title} currency={card.currency}
          rows={spec.rows} groups={spec.groups} values={valuesFor(card, spec)} rowHeaderLabel={spec.rowHeaderLabel} unit={spec.unit} />)}
        {!specs.length && <p className="pricing-muted">This card has no prices set up yet.</p>}
      </div>}
    </Panel>
  );
}
