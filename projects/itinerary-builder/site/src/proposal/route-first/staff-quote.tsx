import { useId, type ReactNode } from "react";
import { DateField, FormGrid, TextArea, TextField } from "@paryatech/ui";
import { isCivilDate } from "../../supply/dates";
import type { CommercialManualQuote } from "../v4o/commercial";
import { SupplierAmountField, validSupplierAmount } from "../v4r/supplier-amount";
import "./staff-quote.css";

export interface StaffQuoteDraft {
  supplier: string;
  amount: number | null;
  currency: string;
  amountInINR: number | null;
  reference: string;
  validUntil: string;
  note: string;
}

export function staffQuoteDraft(saved?: CommercialManualQuote, supplier = ""): StaffQuoteDraft {
  return {
    supplier: saved?.supplier === "Agency data" ? "" : saved?.supplier ?? supplier,
    amount: saved?.amount ?? null, currency: saved?.currency ?? "INR", amountInINR: saved?.amountInINR ?? null,
    reference: saved?.reference ?? "", validUntil: saved?.validUntil ?? "", note: saved?.note ?? "",
  };
}

export function staffQuoteIssue(draft: StaffQuoteDraft, amount = draft.amount) {
  if (amount === null) return undefined;
  if (!validSupplierAmount(amount)) return "Enter a supplier cost of zero or more.";
  if (!/^[A-Z]{3}$/.test(draft.currency)) return "Enter a three-letter currency code.";
  if (draft.amountInINR !== null && !validSupplierAmount(draft.amountInINR)) return "Enter an INR equivalent of zero or more.";
  if (draft.validUntil && !isCivilDate(draft.validUntil)) return "Enter a valid quote expiry date.";
}

export function staffQuoteValue(draft: StaffQuoteDraft, amount = draft.amount): CommercialManualQuote | null {
  if (amount === null) return null;
  return {
    supplier: draft.supplier, amount, currency: draft.currency,
    origin: draft.supplier.trim() ? "vendor-quote" : "agency-data",
    ...(draft.amountInINR !== null && { amountInINR: draft.amountInINR }),
    reference: draft.reference, validUntil: draft.validUntil, note: draft.note,
  };
}

export function StaffQuoteFields({ draft, onChange, hideAmount, amountHint, error, collapsible, simple, pricing }: {
  draft: StaffQuoteDraft;
  onChange: (draft: StaffQuoteDraft) => void;
  hideAmount?: boolean;
  amountHint?: string;
  error?: string;
  collapsible?: boolean;
  simple?: boolean;
  pricing?: ReactNode;
}) {
  const titleId = useId();
  const currencyValid = /^[A-Z]{3}$/.test(draft.currency);
  const fields = <>
    {pricing}
    <FormGrid columns={2}>
      {!hideAmount && <SupplierAmountField label="Quoted amount" optional value={draft.amount}
        currency={currencyValid ? draft.currency : "INR"} hint={amountHint ?? "Enter 0 if free. Leave blank if the cost is pending."}
        onValueChange={(amount) => onChange({ ...draft, amount, amountInINR: null })} />}
      <TextField label="Currency code" required value={draft.currency} maxLength={3}
        onValueChange={(currency) => onChange({ ...draft, currency: currency.toUpperCase().trim(), amountInINR: null })} />
      {currencyValid && draft.currency !== "INR" && <SupplierAmountField label="INR equivalent" optional value={draft.amountInINR}
        hint="Costing needs the INR equivalent to include this quote in its totals."
        onValueChange={(amountInINR) => onChange({ ...draft, amountInINR })} />}
    </FormGrid>
    {!simple && <details className="journey-staff-quote__details">
      <summary>Supplier and quote details</summary>
      <FormGrid columns={2}>
        <TextField label="Supplier name" optional value={draft.supplier} maxLength={100}
          onValueChange={(supplier) => onChange({ ...draft, supplier })} />
        <TextField label="Quote reference" optional value={draft.reference} maxLength={120}
          onValueChange={(reference) => onChange({ ...draft, reference })} />
        <DateField label="Valid until" optional value={draft.validUntil}
          onValueChange={(validUntil) => onChange({ ...draft, validUntil })} />
        <TextArea label="Quote note" optional span="full" rows={2} value={draft.note} maxLength={200}
          onValueChange={(note) => onChange({ ...draft, note })} />
      </FormGrid>
    </details>}
    {error && <p className="lb-error" role="alert">{error}</p>}
  </>;

  if (collapsible) return <details className="journey-staff-quote-disclosure" open={error ? true : undefined}>
    <summary>Supplier cost<span>Staff only</span></summary>
    <div className="journey-staff-quote-disclosure__fields">{fields}</div>
  </details>;

  return <section className="journey-staff-quote" aria-labelledby={titleId}>
    <div className="journey-staff-quote__head">
      <h3 id={titleId}>Supplier cost</h3>
      <span>Staff only</span>
    </div>
    {fields}
  </section>;
}
