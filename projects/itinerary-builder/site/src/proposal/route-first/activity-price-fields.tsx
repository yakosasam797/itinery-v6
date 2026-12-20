import { Money, SegmentedControl } from "@paryatech/ui";
import type { PartySize } from "../v4b/contracts";
import { SupplierAmountField } from "../v4r/supplier-amount";
import { activityBands, activityPricing, type ActivityPricingDraft } from "./activity-pricing";
import "./staff-quote.css";

export function ActivityPriceFields({ value, party, currency, disabled, review, onChange }: {
  value: ActivityPricingDraft;
  party: PartySize;
  currency: string;
  disabled?: boolean;
  review?: boolean;
  onChange: (draft: ActivityPricingDraft) => void;
}) {
  const result = activityPricing(value, party);
  const bands = activityBands.filter(({ key }) => party[key] > 0);
  return <div className="journey-activity-pricing">
    {review && <p className="journey-activity-pricing__hint" role="status">Traveller counts changed. Review and save the updated cost.</p>}
    {bands.length > 0 && <SegmentedControl aria-label="Activity pricing" value={value.mode} disabled={disabled}
      options={[{ value: "group", label: "Whole group" }, { value: "rates", label: "Per traveller" }]}
      onValueChange={(mode) => {
        if (mode === "group" || mode === "rates") onChange({ ...value, mode });
      }} />}
    {value.mode === "group" ? <SupplierAmountField label="Group cost" optional currency={currency} value={value.group} disabled={disabled}
      onValueChange={(group) => onChange({ ...value, group })} />
      : <div className="journey-activity-pricing__bands">
        {bands.map(({ key, label }) => <SupplierAmountField key={key} label={`${label} rate × ${party[key]}`} currency={currency}
          value={value.rates[key] ?? null} disabled={disabled}
          onValueChange={(rate) => {
            const rates = { ...value.rates };
            if (rate === null) delete rates[key];
            else rates[key] = rate;
            onChange({ ...value, rates });
          }} />)}
      </div>}
    <div className="journey-activity-pricing__total" aria-live="polite">
      <span>Supplier total</span><strong>{result.amount === null ? "Pending" : <Money value={result.amount} currency={currency} />}</strong>
    </div>
    <p className="journey-activity-pricing__hint">Enter 0 for a free activity or traveller band. Leave all rates blank if pricing is pending.</p>
  </div>;
}
