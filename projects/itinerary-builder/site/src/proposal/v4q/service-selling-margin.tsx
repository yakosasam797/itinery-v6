import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, DescriptionList, Field, FormFooter, IconButton, Money, SegmentedControl, TextField } from "@paryatech/ui";
import { splitAmount, sum } from "../customer/price-breakdown";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { commercialSummary, setCommercialPrice, type CommercialPrice } from "../v4o/commercial";
import { detailedSelling, detailedSellingContext, setDetailedSelling } from "../v4p/detailed";
import { hasUnsavedCustomerPricing } from "../v4p/detailed-selling-editor";
import { CostingRooming } from "./stay-quote-fields";
import { useEditorDirty } from "../v4s/use-editor-dirty";

const markupModes = [
  { value: "percent", label: "Percent" },
  { value: "amount", label: "Amount" },
];

export function ServiceSellingMargin({ p, optionId, service, supplierCost, disabled, onPatch, onBreakdown, onDirtyChange, inRoomRates = false, compactFields = false, onCancel, onSaved }: {
  p: OperationalProposal;
  optionId: string;
  service: Service;
  supplierCost: number | null;
  disabled: boolean;
  onPatch: (patch: Partial<OperationalProposal>, log: string, adjustFacts?: boolean) => void;
  onBreakdown?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  inRoomRates?: boolean;
  compactFields?: boolean;
  onCancel?: () => void;
  onSaved?: () => void;
}) {
  const draft = detailedSelling(p, optionId);
  const lines = draft.charges[service.id] ?? [];
  const sellingAmount = sum(lines.map(({ amount }) => amount));
  const [mode, setMode] = useState<"percent" | "amount">("percent");
  const [markup, setMarkup] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const markupInput = useRef<HTMLInputElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const markupTypeId = useId();
  useEffect(() => {
    if (compactFields) {
      const target = markupInput.current?.disabled ? cancelButton.current : markupInput.current;
      target?.focus({ preventScroll: true });
    }
  }, [compactFields]);
  useEditorDirty(onDirtyChange, markup.trim() !== "" && !saved);
  const input = Number(markup);
  const flat = compactFields && mode === "amount";
  const valid = markup.trim() !== "" && input >= 0 && (flat ? Number.isSafeInteger(input) : Number.isFinite(input) && input <= 100);
  const next = valid && supplierCost !== null
    ? Math.round(flat ? supplierCost + input : supplierCost * (1 + input / 100))
    : null;
  const hasDraft = !onDirtyChange && hasUnsavedCustomerPricing(p.id, optionId);
  const canSplit = lines.length <= 1 || sellingAmount > 0;
  const detailed = draft.mode === "detailed" && !service.optional;
  const summary = commercialSummary(p, optionId);
  const context = detailed ? detailedSellingContext(p, optionId, draft) : null;
  const remainingLinesComplete = context?.services.every(({ id, optional }) =>
    optional || id === service.id || Boolean(draft.charges[id]?.length));
  const packageReconciled = context?.issues.length === 0 && summary.missing === 0;
  const canUpdatePackage = compactFields ? packageReconciled && next !== sellingAmount : remainingLinesComplete;
  const subtotal = context && next !== null && canUpdatePackage ? context.allocated - sellingAmount + next : null;
  const newTotal = subtotal !== null ? subtotal + Math.round(subtotal * summary.taxPercent / 100) : null;
  const exceedsLimit = compactFields && ((next !== null && !Number.isSafeInteger(next))
    || (newTotal !== null && !Number.isSafeInteger(newTotal)));
  const nextPrice: CommercialPrice | null = subtotal !== null && newTotal !== null && newTotal > 0 && summary.preTaxTotal !== null
    ? summary.price?.mode === "markup"
      ? { ...summary.price, adjustment: (summary.price.adjustment ?? 0) + subtotal - summary.preTaxTotal }
      : {
          ...summary.price,
          mode: "package",
          amount: summary.price?.gstBasis === "exclusive" ? subtotal : newTotal,
          taxPercent: summary.taxPercent,
        }
    : null;
  let packageTotal: number | null = null;
  let packagePreviewError = "";
  if (compactFields && nextPrice && !exceedsLimit) {
    try {
      const pricePatch = setCommercialPrice(p, optionId, nextPrice);
      packageTotal = commercialSummary({ ...p, ...pricePatch }, optionId).sellingTotal;
    } catch (cause) {
      packagePreviewError = cause instanceof Error ? cause.message : "Could not preview the package price.";
    }
  }
  const canSave = next !== null && !hasDraft && canSplit && !exceedsLimit && !packagePreviewError;
  const needsPackageReview = next !== null && !nextPrice && (detailed || (!service.optional && summary.missing > 0))
    && (!packageReconciled || next !== sellingAmount);
  const update = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || disabled) return;
    const amounts = lines.length > 1 ? splitAmount(next, lines.map(({ amount }) => amount)) : [next];
    if (!amounts) {
      setError("Set the amount on each selling line in the customer breakdown.");
      return;
    }
    const charges = lines.length
      ? lines.map((line, index) => ({ ...line, amount: amounts[index] }))
      : [{ label: service.title, amount: next }];
    try {
      const sellingPatch = setDetailedSelling(p, optionId, { ...draft, charges: { ...draft.charges, [service.id]: charges } });
      const pricePatch = nextPrice ? setCommercialPrice({ ...p, ...sellingPatch }, optionId, nextPrice) : {};
      onPatch({ ...sellingPatch, ...pricePatch }, `Updated selling amount for ${service.title}`, false);
      setSaved(true);
      setError("");
      onSaved?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the selling amount.");
    }
  };
  const changeMarkup = (value: string) => {
    setMarkup(value);
    setSaved(false);
    setError("");
  };

  if (compactFields) return <form className="costing-room-inline-section q-costing-inline-markup" aria-label="Set markup" onSubmit={update} noValidate>
    <div className="costing-room-inline-heading">
      <h3>Set markup</h3>
      {onCancel && <IconButton ref={cancelButton} type="button" variant="ghost" size="sm" icon="x" label="Cancel" onClick={onCancel} />}
    </div>
    <div className="q-costing-inline-markup-fields">
      <div className="q-costing-inline-markup-controls">
        <Field label="Markup type" labelId={markupTypeId}>
          <SegmentedControl aria-labelledby={markupTypeId} className="q-costing-inline-markup-mode" size="md" options={markupModes} value={mode}
            disabled={disabled || supplierCost === null || hasDraft}
            onValueChange={(value) => {
              setMode(value === "amount" ? "amount" : "percent");
              changeMarkup("");
            }} />
        </Field>
        <TextField ref={markupInput} className="costing-room-amount-field" size="sm"
          label={flat ? "Markup amount" : "Markup on supplier cost"} prefix={flat ? "₹" : undefined} suffix={flat ? undefined : "%"}
          type="number" inputMode={flat ? "numeric" : "decimal"} min={0} max={flat ? undefined : 100} step={flat ? 1 : "0.01"} value={markup}
          disabled={disabled || supplierCost === null || hasDraft}
          error={markup !== "" && !valid ? flat ? "Enter a whole rupee amount of zero or more." : "Enter 0 to 100%."
            : exceedsLimit ? "Enter a smaller markup." : packagePreviewError || undefined}
          onValueChange={changeMarkup} />
      </div>
      <dl className="q-costing-inline-markup-totals">
        <div>
          <dt>Supplier cost</dt>
          <dd>{supplierCost === null ? "—" : <Money className="q-costing-inline-markup-money" value={supplierCost} />}</dd>
        </div>
        <div>
          <dt>Current selling</dt>
          <dd>{lines.length ? <Money className="q-costing-inline-markup-money" value={sellingAmount} /> : "—"}</dd>
        </div>
        <div className="q-costing-inline-markup-proposed">
          <dt>New selling</dt>
          <dd aria-live="polite">{next === null || exceedsLimit ? "—" : <Money className="q-costing-inline-markup-money" value={next} />}</dd>
        </div>
      </dl>
    </div>
    <div className="q-costing-inline-markup-footer">
      <div className="q-costing-inline-markup-feedback">
        {packageTotal !== null && <p className="q-costing-inline-markup-package" aria-live="polite">
          {summary.tcsRate ? "New package total before TCS" : "New client price"} <Money className="q-costing-inline-markup-money" value={packageTotal} />
        </p>}
        {needsPackageReview && !exceedsLimit && <p className="o-costing-muted">Package price stays the same. Review the customer breakdown.</p>}
        {supplierCost === null && <p className="o-costing-muted">Enter a supplier cost first.</p>}
        {supplierCost !== null && !canSplit && <p className="o-costing-muted">Enter the selling amounts to set the split before applying markup.</p>}
        {hasDraft && <p className="o-costing-muted">Save or discard your pending customer pricing edits to apply markup.</p>}
        {error && <p role="alert" className="o-costing-error">{error}</p>}
      </div>
      <Button type="submit" size="sm" variant="primary" disabled={disabled || !canSave}>Save markup</Button>
    </div>
  </form>;

  return <form className="o-costing-form q-costing-margin-form" onSubmit={update} noValidate>
    {service.type === "Stay" && <CostingRooming p={p} service={service} />}
    <DescriptionList columns={inRoomRates ? 2 : 1} items={[
      { label: "Selected supplier cost", value: supplierCost === null ? "Enter a supplier cost first" : <Money value={supplierCost} /> },
      { label: "Current customer selling amount", value: lines.length ? <Money value={sellingAmount} /> : "Pending" },
    ]} />
    <TextField label="Markup on supplier cost" suffix="%" min={0} max={100} step="0.01" type="number" value={markup}
      disabled={disabled || supplierCost === null || hasDraft}
      hint="Enter a percentage to calculate the selling amount."
      error={markup !== "" && !valid ? "Enter 0 to 100%." : undefined}
      onValueChange={changeMarkup} />
    {next !== null && <DescriptionList columns={1} items={[
      { label: service.optional ? "Proposed extra selling total" : "Proposed selling amount before tax", value: <Money value={next} /> },
      { label: "Margin on this service", value: <Money value={next - supplierCost!} /> },
      ...(nextPrice && newTotal !== null ? [{ label: "Proposed customer package total", value: <Money value={newTotal} /> }] : []),
    ]} />}
    {supplierCost !== null && <p className="o-costing-muted">
      {lines.length > 1
        ? sellingAmount > 0 ? "The new amount is split in the same proportions across the existing charge lines."
          : "Set each selling line in the customer breakdown when the current split is zero."
        : "The amount is saved to this option’s customer breakdown."}
      {nextPrice ? " Applying markup also updates the package total to match the breakdown." :
        detailed ? " Complete the included selling lines and set a package price to reconcile the breakdown." :
          !service.optional && " The package total is set separately."}
    </p>}
    {hasDraft && <p className="o-costing-muted">Save or discard your pending customer pricing edits to apply markup.</p>}
    {error && <p role="alert" className="o-costing-error">{error}</p>}
    {saved && <p role="status" className="o-costing-muted">Service selling amount saved.</p>}
    {onBreakdown && <div className="o-costing-form-actions">
      <Button type="button" size="sm" variant="tertiary" onClick={onBreakdown}>Open customer breakdown</Button>
    </div>}
    <FormFooter sticky={!inRoomRates}>
      <Button type="submit" size="sm" variant="primary" disabled={disabled || !canSave}>Apply service markup</Button>
    </FormFooter>
  </form>;
}
