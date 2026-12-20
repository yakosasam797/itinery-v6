import { useState } from "react";
import {
  DescriptionList,
  FormGrid,
  ItemList,
  Money,
  Panel,
  RadioGroup,
  RecordOverviewLayout,
  SelectField,
  Switch,
  TextField,
} from "@paryatech/ui";
import { defaultTaxFor, hotelGstRate, type RateCard, type TaxConfig } from "../supply";
import { matrices, matrixCells } from "./matrix-model";
import { countryCode, type EditorCard } from "./model";
import type { CardChange } from "./PriceMatrix";

const standardRates = ["0", "5", "12", "18"];
export function isTaxOverride(card: EditorCard) {
  return (
    card.taxReason !== undefined ||
    (card.tax.mode !== "exempt" &&
      card.tax.ratePercent !== undefined &&
      card.tax.ratePercent !== (defaultTaxFor(card.kind) as { ratePercent?: number }).ratePercent)
  );
}
const defaultRules = {
  stay: [
    { label: "Room price up to ₹7,500 per night", value: "5%" },
    { label: "Room price above ₹7,500 per night", value: "18%" },
  ],
  transport: [{ label: "Cab and coach hire", value: "5%" }],
  activity: [{ label: "Activities and tours", value: "18%" }],
  visa: [
    { label: "Service fee", value: "18%" },
    { label: "Embassy, centre and biometrics fees", value: "Pass-through" },
  ],
} satisfies Record<RateCard["kind"], { label: string; value: string }[]>;

function changeTaxMode(tax: TaxConfig, mode: "inclusive" | "exclusive"): TaxConfig {
  return {
    ...tax,
    mode,
    scopes: tax.scopes
      ? Object.fromEntries(
          Object.entries(tax.scopes).map(([key, value]) => [
            key,
            value.mode === "exempt" ? value : { ...value, mode },
          ]),
        )
      : undefined,
  };
}

function Example({ card }: { card: EditorCard }) {
  const first = matrices(card)
    .flatMap((spec) =>
      matrixCells(spec).map(({ row, group, column }) => ({
        label: [row.label, column.label, group.name].join(" · "),
        amount: spec.get(row.id, group.id, column.id),
        scope: spec.scopeAt?.(group.id, column.id) ?? spec.scope,
      })),
    )
    .find((cell) => cell.amount != null && cell.amount > 0);
  if (first?.amount == null)
    return (
      <Panel title="Example">
        <p className="vendors-muted">Add a price to see an example.</p>
      </Panel>
    );
  const tax = card.tax.scopes?.[first.scope] ?? card.tax;
  const rate =
    tax.mode === "exempt" ? 0 : (tax.ratePercent ?? (card.kind === "stay" ? hotelGstRate(first.amount) : 0));
  const gst = Math.round((first.amount * rate) / (tax.mode === "inclusive" ? 100 + rate : 100));
  const cost = first.amount + (tax.mode === "exclusive" ? gst : 0);
  const markup = Math.round((cost * card.markupPercent) / 100);
  const money = (value: number) => <Money value={value} currency={card.currency} />;
  return (
    <Panel title="Example" padding="none">
      <ItemList
        items={[
          { id: "base", label: first.label, value: money(first.amount) },
          {
            id: "gst",
            label: "GST " + rate + "%" + (tax.mode === "inclusive" ? " · included" : ""),
            value: money(gst),
          },
          { id: "cost", label: "Your cost", value: money(cost) },
          { id: "markup", label: "Markup " + card.markupPercent + "%", value: money(markup) },
        ]}
      />
      <div className="vendors-receipt-total">
        <ItemList items={[{ id: "selling", label: <strong>Selling price</strong>,
          value: <Money value={cost + markup} currency={card.currency} size="lg" /> }]} />
      </div>
    </Panel>
  );
}

export function CardTaxes({
  card,
  billingCountry,
  editing,
  onChange,
}: {
  card: EditorCard;
  billingCountry?: string;
  editing: boolean;
  onChange: CardChange;
}) {
  const domestic = countryCode(billingCountry) === "IN" || !billingCountry;
  const override = isTaxOverride(card);
  const rate = card.tax.mode === "exempt" ? 0 : card.tax.ratePercent;
  const [customChoice, setCustomChoice] = useState(false);
  const custom = customChoice || (rate !== undefined && !standardRates.includes(String(rate)));
  const rateValue = custom ? "custom" : String(rate ?? 18);
  const setRate = (percent: number) =>
    onChange((draft) => {
      const mode = draft.tax.mode === "inclusive" ? "inclusive" : "exclusive";
      const defaults = changeTaxMode(defaultTaxFor(draft.kind), mode);
      draft.tax =
        percent === 0
          ? { mode: "exempt" }
          : {
              mode,
              ratePercent: percent,
              scopes:
                draft.kind === "visa"
                  ? { ...defaults.scopes, service: { mode, ratePercent: percent } }
                  : undefined,
            };
      draft.taxReason ??= "";
    });
  return (
    <RecordOverviewLayout
      main={
        <>
          <Panel title="GST">
            <div className="vendors-stack">
              {!domestic ? (
                <p>No Indian GST · Local taxes are included in the supplier’s prices.</p>
              ) : editing ? (
                <>
                  <RadioGroup
                    aria-label="Prices on this card"
                    orientation="horizontal"
                    options={[
                      { value: "exclusive", label: "GST added on top" },
                      { value: "inclusive", label: "GST included in prices" },
                    ]}
                    value={card.tax.mode === "inclusive" ? "inclusive" : "exclusive"}
                    onValueChange={(mode) => {
                      if (mode !== "inclusive" && mode !== "exclusive") return;
                      onChange((draft) => {
                        draft.tax = changeTaxMode(draft.tax, mode);
                      });
                    }}
                  />
                  <Switch
                    label="Use a different GST rule for this card"
                    checked={override}
                    onCheckedChange={(checked) =>
                      onChange((draft) => {
                        const mode = draft.tax.mode === "inclusive" ? "inclusive" : "exclusive";
                        const defaults = changeTaxMode(defaultTaxFor(draft.kind), mode);
                        draft.taxReason = checked ? "" : undefined;
                        const selected = rate ?? 18;
                        draft.tax = checked
                          ? {
                              ...defaults,
                              mode,
                              ratePercent: selected,
                              scopes:
                                draft.kind === "visa"
                                  ? { ...defaults.scopes, service: { mode, ratePercent: selected } }
                                  : defaults.scopes,
                            }
                          : defaults;
                      })
                    }
                  />
                  {override && (
                    <FormGrid columns={2}>
                      <SelectField
                        label="GST rate"
                        options={[
                          { value: "0", label: "No GST" },
                          ...standardRates.slice(1).map((value) => ({ value, label: value + "%" })),
                          { value: "custom", label: "Custom" },
                        ]}
                        value={rateValue}
                        onValueChange={(value) => {
                          setCustomChoice(value === "custom");
                          setRate(value === "custom" ? -1 : Number(value));
                        }}
                      />
                      {custom && (
                        <TextField
                          label="Custom GST"
                          id="card-custom-gst"
                          type="number"
                          mono
                          suffix="%"
                          value={rate !== undefined && rate >= 0 ? rate : ""}
                          onValueChange={(value) => setRate(value.trim() ? Number(value) : -1)}
                          error={rate != null && (rate < 0 || rate > 100) ? "Enter 0–100%" : undefined}
                        />
                      )}
                      <TextField
                        id="card-tax-reason"
                        label="Reason"
                        value={card.taxReason ?? ""}
                        required
                        span="full"
                        onValueChange={(reason) =>
                          onChange((draft) => {
                            draft.taxReason = reason;
                          })
                        }
                        error={
                          !card.taxReason?.trim() ? "Add a reason for the different GST rule" : undefined
                        }
                        hint="For example, the supplier uses a composition-scheme GSTIN."
                      />
                    </FormGrid>
                  )}
                </>
              ) : (
                <p>
                  {card.tax.mode === "inclusive"
                    ? "GST included in prices"
                    : card.tax.mode === "exclusive"
                      ? "GST added on top"
                      : "No GST applied"}
                  {override && rate !== undefined ? " · " + rate + "%" : ""}
                </p>
              )}
              {domestic &&
                (!override ? (
                  <>
                    <DescriptionList columns={1} items={defaultRules[card.kind]} />
                    {card.kind === "stay" && (
                      <p className="vendors-muted">
                        The pricing engine applies GST per room-night. Extras follow the rate for that night.
                      </p>
                    )}
                  </>
                ) : (
                  !editing && (
                    <DescriptionList columns={1} items={[{ label: "Reason", value: card.taxReason }]} />
                  )
                ))}
            </div>
          </Panel>
          <Panel title="Markup">
            {editing ? (
              <TextField
                id="card-markup"
                label="Markup"
                type="number"
                value={card.markupPercent < 0 ? "" : card.markupPercent}
                mono
                suffix="%"
                onValueChange={(value) =>
                  onChange((draft) => {
                    draft.markupPercent = value.trim() ? Number(value) : -1;
                  })
                }
                error={card.markupPercent < 0 || card.markupPercent > 300 ? "Enter 0–300%" : undefined}
                hint="Added to your cost (price + GST) to get the selling price. Proposals can still change the selling price."
              />
            ) : (
              <DescriptionList
                columns={1}
                items={[{ label: "Markup on your cost", value: card.markupPercent + "%", mono: true }]}
              />
            )}
          </Panel>
        </>
      }
      rail={<Example card={card} />}
    />
  );
}
