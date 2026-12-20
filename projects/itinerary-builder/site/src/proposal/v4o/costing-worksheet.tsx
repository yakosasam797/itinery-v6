import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, Checkbox, ConfirmDialog, DataTable, DateText, EmptyState, IconButton, Money, MoneyField, Panel, SegmentedControl, TabBar, TextField,
  type DataTableColumn,
} from "@paryatech/ui";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { ArrangementOptions } from "../route-first/journey/arrangement-options.gap";
import { afterWorksheetMenuCloses } from "../route-first/journey/arrangements";
import { transportModeLabel } from "../route-first/transport-mode";
import type { ProposalTier } from "../v4b/contracts";
import { detailedSelling, detailedSellingContext, setDetailedSelling } from "../v4p/detailed";
import { hasUnsavedCustomerPricing } from "../v4p/detailed-selling-editor";
import { useEditorDirty } from "../v4s/use-editor-dirty";
import { isVariantAL } from "../variant";
import {
  commercialSummary, isIllustrativeQuote, selectCommercialSource, setCommercialManual, setCommercialPrice, withJourneyVisitQuote, type CommercialPrice,
} from "./commercial";
import { scaleIncludedCharges } from "./scale-selling";
import { categories, makeWorksheetQuote, worksheetRow, type CostCategory, type WorksheetRow } from "./worksheet-rates";
import "./costing-worksheet.css";

type Summary = ReturnType<typeof commercialSummary>;
type Patch = (patch: Partial<OperationalProposal>, log: string, adjustFacts?: boolean) => void;
type PriceMethod = "percent" | "flat" | "package";
type PriceDraft = { method: PriceMethod; amount: number | null };

interface CostingWorksheetProps {
  proposal: OperationalProposal;
  summary: Summary;
  category: CostCategory;
  onCategoryChange: (category: CostCategory) => void;
  options?: ProposalTier[];
  onOptionChange?: (id: string) => void;
  optionControlRef?: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  onOpenService: (id: string, editCost?: boolean, trigger?: HTMLButtonElement | null) => void;
  onAddAnotherStay?: (id: string) => void;
  onOpenWorkspace: (workspace: "package" | "customer" | "payments") => void;
  onPatch: Patch;
  onDirtyChange?: (dirty: boolean) => void;
  onItinerary: () => void;
  packageButton: RefObject<HTMLButtonElement | null>;
  customerButton: RefObject<HTMLButtonElement | null>;
  paymentButton: RefObject<HTMLButtonElement | null>;
  compact?: boolean;
  roomRatesInDialog?: boolean;
  serviceRatesInDialog?: boolean;
  headerActions?: ReactNode;
}

const rateLabels = {
  "room-night": "per room / night",
  vehicle: "per vehicle",
  guest: "per guest",
  total: "all-in total",
};
const priceMethods = [
  { value: "percent", label: "Percent" },
  { value: "flat", label: "Flat amount" },
  { value: "package", label: "Fixed" },
];
const subtotals = [
  ...categories.filter(({ value }) => value !== "all" && value !== "optional"),
  { value: "other", label: "Other services" },
] as const;
const categoryTitle = (value: CostCategory) => categories.find((category) => category.value === value)?.label ?? "Other services";
const format = createFormatters();
const money = (amount: number | null, size?: "sm" | "md" | "lg" | "xl") =>
  amount === null ? "—" : <Money value={amount} size={size} />;

function priceDraftOf(price: CommercialPrice | null): PriceDraft {
  if (price?.mode === "package") return { method: "package", amount: price.amount };
  if (price?.flatMarkup !== undefined) return { method: "flat", amount: price.flatMarkup };
  return { method: "percent", amount: price?.markupPercent ?? null };
}

function worksheetPrice(current: CommercialPrice | null, gst: number, { method, amount }: PriceDraft): CommercialPrice | null {
  if (amount === null) return null;
  const tax = { taxPercent: gst, tcsPercent: current?.tcsPercent };
  if (method === "package") return {
    ...tax, mode: "package", amount, gstBasis: current?.mode === "package" ? current.gstBasis ?? "inclusive" : "exclusive",
  };
  const previous = current?.mode === "markup" ? current : undefined;
  return {
    ...tax, mode: "markup", markupPercent: method === "percent" ? amount : 0,
    ...(method === "flat" && { flatMarkup: amount }),
    serviceFee: previous?.serviceFee, discount: previous?.discount, adjustment: previous?.adjustment,
  };
}

function sourceText({ manual, source, quoteExpired, missingTransportCoverage, activityNeedsReview, supplierCost }: WorksheetRow, useRoomRateDialog?: boolean) {
  if (missingTransportCoverage) return "Review coverage";
  if (quoteExpired) return "Cost expired";
  if (activityNeedsReview) return "Review traveller counts";
  if (supplierCost === null) return "Needs cost";
  if (source === "rate-card") return useRoomRateDialog ? null : "Rate card";
  if (manual?.coveredByServiceId) return "Covered by hire";
  if (isIllustrativeQuote(manual)) return "Example cost";
  if (manual?.currency && manual.currency !== "INR") return `${manual.currency} quote`;
  return null;
}

export function CostingWorksheet({
  proposal, summary, category, onCategoryChange, disabled, onOpenService, onAddAnotherStay, onOpenWorkspace, serviceRatesInDialog,
  onPatch, onDirtyChange, onItinerary, packageButton, customerButton, paymentButton, compact, roomRatesInDialog, headerActions,
  options, onOptionChange, optionControlRef,
}: CostingWorksheetProps) {
  const tabsId = useId();
  const priceMethodId = useId();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [rate, setRate] = useState<{ id: string; amount: number | null }>();
  const [rateError, setRateError] = useState("");
  const [price, setPrice] = useState<PriceDraft>();
  const [priceError, setPriceError] = useState("");
  const [costError, setCostError] = useState("");
  const [syncBreakdown, setSyncBreakdown] = useState(true);
  const rateInput = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const summaryHeading = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => summary.services.map((row) => worksheetRow(proposal, row, summary.optionId)),
    [proposal, summary.services, summary.optionId]);
  const activeRate = rate && rows.find(({ service }) => service.id === rate.id);
  const rateDirty = Boolean(activeRate && rate && activeRate.rate !== rate.amount);
  const savedPrice = priceDraftOf(summary.price);
  const activePrice = price ?? savedPrice;
  const priceDirty = Boolean(price && (price.method !== savedPrice.method || price.amount !== savedPrice.amount));
  const ready = summary.required > 0 && summary.missing === 0;
  const included = rows.filter(({ required }) => required);
  const optional = rows.filter(({ required }) => !required);
  const visible = category === "all" ? rows : rows.filter((row) => row.category === category);
  const total = (services: WorksheetRow[]) => services.some(({ supplierCost }) => supplierCost !== null)
    ? Math.round(services.reduce((sum, { supplierCost }) => sum + (supplierCost ?? 0), 0) * 100) / 100 : null;

  useEditorDirty(onDirtyChange, rateDirty || priceDirty);

  function navigate(action: () => void, scope: "all" | "rate" = "all") {
    const run = () => {
      setRate(undefined);
      setRateError("");
      if (scope === "all") {
        setPrice(undefined);
        setPriceError("");
        setSyncBreakdown(true);
      }
      action();
    };
    if (rateDirty || (scope === "all" && priceDirty)) setPending(() => run);
    else run();
  }

  function openServiceFromMenu(row: WorksheetRow, editCost = false) {
    const { id, title } = row.service;
    if (!serviceRatesInDialog) {
      navigate(() => onOpenService(id, editCost));
      return;
    }
    const trigger = sheet.current?.querySelector(`[data-cost-service="${CSS.escape(id)}"]`)?.closest('[role="row"]')
      ?.querySelector<HTMLButtonElement>(`[aria-label="${CSS.escape(`Actions for ${title}`)}"]`);
    afterWorksheetMenuCloses(() => navigate(() => onOpenService(id, editCost, trigger)));
  }

  function closeRate() {
    setRateError("");
    setRate(undefined);
    const id = rate?.id;
    if (id) requestAnimationFrame(() => sheet.current?.querySelector<HTMLButtonElement>(`[data-rate-trigger="${CSS.escape(id)}"]`)?.focus());
  }

  function editRate(row: WorksheetRow) {
    navigate(() => {
      setRate({ id: row.service.id, amount: row.rate });
      requestAnimationFrame(() => {
        rateInput.current?.focus();
        rateInput.current?.select();
      });
    }, "rate");
  }

  function saveRate(event: FormEvent<HTMLFormElement>, row: WorksheetRow) {
    event.preventDefault();
    if (disabled || !rate || rate.amount === null) {
      setRateError("Enter a cost.");
      return;
    }
    if (rate.amount === row.rate) {
      closeRate();
      return;
    }
    try {
      const quote = makeWorksheetQuote(proposal, row, rate.amount);
      const patch = row.service.type === "Place" || row.service.type === "Experience"
        ? { commercialOptions: withJourneyVisitQuote(proposal, row.service.id, quote).commercialOptions }
        : setCommercialManual(proposal, summary.optionId, row.service.id, quote);
      onPatch(patch, `Saved supplier cost for ${row.service.title}`, false);
      closeRate();
    } catch (error) {
      setRateError(error instanceof Error ? error.message : "Could not save this cost.");
    }
  }

  function amendPrice(next: PriceDraft) {
    setPrice(next);
    setPriceError("");
  }

  function resetRateCard(row: WorksheetRow) {
    try {
      onPatch(selectCommercialSource(proposal, summary.optionId, row.service.id, "rate-card"), `Restored rate-card cost for ${row.service.title}`, false);
      setCostError("");
    } catch (error) {
      setCostError(error instanceof Error ? error.message : "Could not restore the rate-card cost.");
    }
  }

  function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !ready) return;
    try {
      const next = worksheetPrice(summary.price, summary.taxPercent, activePrice);
      if (!next) throw new Error("Enter a price or markup.");
      onPatch(pricePatch(next), "Saved option selling price", false);
      setPrice(undefined);
      setPriceError("");
      setSyncBreakdown(true);
    } catch (error) {
      setPriceError(error instanceof Error ? error.message : "Could not save the price.");
    }
  }

  const pricePresentation = detailedSelling(proposal, summary.optionId);
  const detailed = pricePresentation.mode === "detailed" ? detailedSellingContext(proposal, summary.optionId, pricePresentation) : null;
  const canSync = Boolean(detailed?.allocated && included.every(({ service }) => pricePresentation.charges[service.id]?.length)
    && !hasUnsavedCustomerPricing(proposal.id, summary.optionId));

  function pricePatch(next: CommercialPrice) {
    const patch = setCommercialPrice(proposal, summary.optionId, next);
    if (!canSync || !syncBreakdown) return patch;
    const priced = { ...proposal, ...patch };
    const target = commercialSummary(priced, summary.optionId).preTaxTotal;
    if (target === null || target === detailed?.allocated) return patch;
    const scaled = scaleIncludedCharges(pricePresentation, included.map(({ service }) => service.id), target);
    if (!scaled) throw new Error("Could not match the customer breakdown to the new price.");
    return setDetailedSelling(priced, summary.optionId, scaled);
  }

  function pricePreview() {
    if (!priceDirty) return proposal;
    const next = worksheetPrice(summary.price, summary.taxPercent, activePrice);
    if (!next || !ready) return undefined;
    try {
      return { ...proposal, ...pricePatch(next) };
    } catch {
      return undefined;
    }
  }
  const previewProposal = pricePreview();
  const preview = previewProposal === proposal ? summary : previewProposal && commercialSummary(previewProposal, summary.optionId);
  const breakdown = previewProposal && preview?.tcsRate ? priceBreakdownFor(previewProposal, summary.optionId) : undefined;
  const clientPrice = breakdown?.tcs?.payable ?? preview?.sellingTotal ?? null;
  const showNights = category === "accommodation";
  const practicalCosting = isVariantAL();
  const transportColumns = category === "transport" && practicalCosting;
  const rateCell = (row: WorksheetRow) => {
    if (rate?.id === row.service.id) return <form className="costing-sheet-rate-form" onSubmit={(event) => saveRate(event, row)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeRate();
        }
      }} noValidate>
      <MoneyField ref={rateInput} label={<span className="costing-sheet-visually-hidden">{`Rate for ${row.service.title}`}</span>}
        value={rate.amount} placeholder="" required onValueChange={(amount) => {
          setRate({ id: row.service.id, amount });
          setRateError("");
        }} error={rateError || undefined} />
      <div className="costing-sheet-rate-actions">
        <IconButton type="button" icon="x" label="Cancel rate edit" size="sm" variant="ghost" onClick={closeRate} />
        <IconButton type="submit" icon="check" label="Save rate" size="sm" variant="outline" />
      </div>
    </form>;
    const roomRates = roomRatesInDialog && row.service.type === "Stay";
    const label = row.rate === null ? "Enter rate" : money(row.rate, "sm");
    const simpleRate = !roomRates && !disabled && row.canEditRate;
    const editLabel = `${row.rate === null ? "Enter" : "Edit"} rate for ${row.service.title}`;
    const title = row.rate === null && !simpleRate ? undefined : rateLabels[row.rateUnit];
    return <div className="costing-sheet-rate">
      {simpleRate && !serviceRatesInDialog ? <Button type="button" size="xs" variant="link" aria-label={editLabel}
        data-rate-trigger={row.service.id} onClick={() => editRate(row)}>{label}</Button>
        : <Button type="button" size="xs" variant="link" aria-label={simpleRate ? editLabel : `${roomRates ? "Room rates" : "Cost details"} for ${row.service.title}`}
          data-cost-details={row.service.id} onClick={(event) => {
            const trigger = event.currentTarget;
            navigate(() => onOpenService(row.service.id, false, trigger));
          }}>
          {simpleRate ? label : roomRates && row.rate === null ? "Room rates" : row.rate === null ? row.supplierCost === null ? "Details"
            : row.service.type === "Stay" ? "Room rates" : transportColumns ? "Rate details" : "Rate breakdown" : label}
        </Button>}
      {title && <span className="costing-sheet-meta">{title}</span>}
    </div>;
  };
  const columns: DataTableColumn<WorksheetRow>[] = [
    { id: "service", header: category === "accommodation" ? "Accommodation" : category === "transport" ? "Route / leg" : "Service",
      width: transportColumns ? "minmax(204px, 2.3fr)" : "minmax(0, 3fr)",
      cell: (row) => <div className="costing-sheet-service" data-cost-service={row.service.id}>
        <strong>{(transportColumns && row.transportPlan?.route) || row.service.title}</strong>
        {!transportColumns && <span className="costing-sheet-meta">{row.details}</span>}
      </div> },
    ...(transportColumns ? [
      { id: "transport-type", header: "Transport type", width: "minmax(124px, 1fr)",
        cell: ({ service }) => <span className="costing-sheet-transport-text">{transportModeLabel(service)}</span> },
      { id: "transport-service", header: "Vehicle / service", width: "minmax(150px, 1.25fr)",
        cell: ({ transportPlan }) => <span className="costing-sheet-transport-text">{transportPlan?.vehicle || "—"}</span> },
      { id: "transport-date", header: "Travel dates", width: "minmax(122px, 1fr)",
        cell: ({ transportPlan }) => <span className="costing-sheet-transport-text">{transportPlan
          ? transportPlan.checkOut ? format.dateRange(transportPlan.checkIn, transportPlan.checkOut) : <DateText value={transportPlan.checkIn} />
          : "—"}</span> },
    ] satisfies DataTableColumn<WorksheetRow>[] : []),
    { id: "units", header: category === "accommodation" ? "Rooms" : category === "activities" ? "Guests" : "Units",
      width: transportColumns ? "minmax(64px, 0.5fr)" : "minmax(0, 1fr)", align: "end",
      cell: (row) => transportColumns || category === "accommodation" || category === "activities" ? row.units || "—" : row.unitLabel },
    ...(showNights ? [{ id: "nights", header: "Nights", width: "minmax(0, 1fr)", align: "end" as const, cell: (row: WorksheetRow) => row.nights || "—" }] : []),
    { id: "rate", header: "Rate", width: transportColumns ? "minmax(108px, 1fr)" : "minmax(0, 1.65fr)", align: "end", cell: rateCell },
    { id: "total", header: "Total cost", width: transportColumns ? "minmax(90px, 1fr)" : "minmax(0, 1.45fr)", align: "end", cell: (row) => {
      const source = sourceText(row, roomRatesInDialog && row.service.type === "Stay");
      return <div className="costing-sheet-rate">
        {row.supplierCost !== null && money(row.supplierCost)}
        {source && <span className="costing-sheet-meta" data-needs-cost={row.supplierCost === null || undefined}>{source}</span>}
      </div>;
    } },
  ];

  const jumpToSummary = <Button size="sm" variant="tertiary" leadingIcon="wallet" className="costing-sheet-jump"
    onClick={() => {
      summaryHeading.current?.focus();
      summaryHeading.current?.scrollIntoView({ block: "start" });
    }}>Jump to price summary</Button>;

  const sheetHeader = <header className="costing-sheet-heading" data-header-actions={headerActions ? "" : undefined}
    data-titleless={practicalCosting || undefined} data-transport-columns={transportColumns || undefined}>
    {!practicalCosting && <h2>Costing sheet</h2>}
    {jumpToSummary}
    {headerActions && <div className="costing-sheet-heading-actions">{headerActions}</div>}
  </header>;

  return <section ref={sheet} className="costing-sheet" aria-label="Proposal costing">
    {!practicalCosting && sheetHeader}
    <div className="costing-sheet-tabs">
      <TabBar idPrefix={tabsId} aria-label="Costing categories" variant="secondary" value={category}
        items={categories.map(({ value, label }) => ({ value, label,
          ...(compact ? {} : { count: value === "all" ? rows.length : rows.filter((row) => row.category === value).length }),
        }))}
        onValueChange={(value) => navigate(() => onCategoryChange(value as CostCategory), "rate")} />
      {options && options.length > 1 && onOptionChange && (category === "accommodation" || category === "transport")
        && <div className="costing-sheet-options" ref={optionControlRef}>
          <ArrangementOptions scope="costing" label="Costing" options={options} value={summary.optionId} disabled={disabled}
            onValueChange={(id) => { if (id !== summary.optionId) navigate(() => onOptionChange(id)); }} />
        </div>}
    </div>
    {practicalCosting && sheetHeader}
    <div className="costing-sheet-columns" data-transport-columns={transportColumns || undefined}>
      <div role="tabpanel" aria-labelledby={`${tabsId}-${category}`} className="costing-sheet-lines">
        <Panel padding="none">
          {costError && <p className="costing-sheet-error" role="alert">{costError}</p>}
          <DataTable label={`${categoryTitle(category)} costing`} columns={columns} rows={visible}
            getRowId={({ service }) => service.id} getRowLabel={({ service }) => service.title}
            density="compact" layout={transportColumns ? "scroll" : "fit"} mobileLayout="cards" bleed={false} loading={false}
            rowActions={(row) => [{
              id: "details", label: disabled ? "View cost details" : "Cost details", icon: "receipt",
              onSelect: () => openServiceFromMenu(row),
            }, ...(!disabled ? [{
              id: "quote", label: row.supplierCost === null ? "Enter supplier cost" : "Edit supplier cost", icon: "pencil" as const,
              onSelect: () => openServiceFromMenu(row, true),
            }] : []), ...(!disabled && onAddAnotherStay && row.service.type === "Stay" ? [{
              id: "add-hotel", label: "Add another hotel", icon: "plus" as const,
              onSelect: () => navigate(() => onAddAnotherStay(row.service.id)),
            }] : []), ...(!disabled && !(roomRatesInDialog && row.service.type === "Stay") && row.source !== "rate-card" && row.rateCard ? [{
              id: "use-rate-card", label: "Restore rate-card cost", icon: "file-check" as const,
              onSelect: () => navigate(() => resetRateCard(row), "rate"),
            }] : [])]}
            empty={<EmptyState size="sm" icon={category === "accommodation" ? "bed" : category === "transport" ? "car" : "route"}
              title={category === "all" ? "No services to cost" : category === "optional" ? "No optional costs" : `No ${categoryTitle(category).toLowerCase()} to cost`}
              description={compact ? undefined : "Costs appear here as services are added to the itinerary."}
              action={<Button size="sm" variant="secondary" onClick={onItinerary}>Open itinerary</Button>} />} />
        </Panel>
      </div>
      <aside className="costing-sheet-summary" aria-label="Price summary">
        <div tabIndex={-1} ref={summaryHeading} className="costing-sheet-summary-focus">
          <Panel title="Price summary" meta="INR">
            <dl className="costing-sheet-totals">
              {subtotals.map(({ value, label }) => {
                const group = included.filter((row) => row.category === value);
                if (!group.length && value === "other") return null;
                return <div key={value}><dt>{label}</dt><dd>{money(total(group))}</dd></div>;
              })}
              <div className="costing-sheet-base"><dt>{ready ? "Base cost" : "Base cost recorded"}</dt>
                <dd>{money(summary.costed ? summary.supplierTotal : null)}</dd></div>
              {optional.length > 0 && <div><dt>Optional costs <span className="costing-sheet-meta">Excluded</span></dt><dd>{money(total(optional))}</dd></div>}
            </dl>
            {!ready && <p className="costing-sheet-meta">{summary.required === 0
              ? "Add a required service to price this option."
              : `${summary.missing} required ${summary.missing === 1 ? "cost is" : "costs are"} missing.`}</p>}
            <form className="costing-sheet-markup" onSubmit={savePrice} noValidate>
              <div className="costing-sheet-price-method">
                <span id={priceMethodId}>Pricing method</span>
                <SegmentedControl aria-labelledby={priceMethodId} size="sm" options={priceMethods} value={activePrice.method} disabled={disabled || !ready}
                  onValueChange={(method) => amendPrice({ method: method as PriceMethod, amount: method === savedPrice.method ? savedPrice.amount : null })} />
              </div>
              {activePrice.method === "percent"
                ? <TextField label="Markup" suffix="%" type="number" min={0} max={100} step="0.01" value={activePrice.amount ?? ""}
                  disabled={disabled || !ready} onValueChange={(value) => amendPrice({ method: "percent", amount: value ? Number(value) : null })}
                  error={priceError || undefined} />
                : <MoneyField label={activePrice.method === "flat" ? "Markup amount" : summary.price?.mode === "package" && summary.price.gstBasis !== "exclusive"
                  ? "Fixed amount including GST" : "Fixed amount before GST"}
                  value={activePrice.amount} disabled={disabled || !ready} placeholder="" onValueChange={(amount) => amendPrice({ ...activePrice, amount })}
                  error={priceError || undefined} />}
              {priceDirty && canSync && preview?.preTaxTotal != null && preview.preTaxTotal !== detailed?.allocated &&
                <Checkbox checked={syncBreakdown} onCheckedChange={setSyncBreakdown} label="Update customer breakdown" />}
              {priceDirty && <div className="costing-sheet-price-actions">
                <Button size="sm" type="button" variant="secondary" onClick={() => {
                  setPrice(undefined);
                  setPriceError("");
                  setSyncBreakdown(true);
                }}>Cancel</Button>
                <Button size="sm" type="submit" variant="primary" disabled={!ready}>Save price</Button>
              </div>}
            </form>
            <dl className="costing-sheet-totals costing-sheet-client" aria-live="polite">
              <div><dt>Margin amount</dt><dd>{money(preview?.margin ?? null)}</dd></div>
              {preview?.customerTax ? <div><dt>GST ({preview.taxPercent}%)</dt><dd>{money(preview.customerTax)}</dd></div> : null}
              {breakdown?.tcs?.amount ? <div><dt>TCS ({preview?.tcsRate}%)</dt><dd>{money(breakdown.tcs.amount)}</dd></div> : null}
              <div className="costing-sheet-client-total"><dt>Client price</dt><dd>{clientPrice === null ? "Pending" : money(clientPrice, "xl")}</dd></div>
            </dl>
            {detailed && preview?.preTaxTotal != null && previewProposal
              && detailedSellingContext(previewProposal, summary.optionId).issues.length > 0
              && <p className="costing-sheet-meta">Review the customer breakdown before sharing this price.</p>}
            <details className="costing-sheet-price-tools">
              <summary>Pricing details</summary>
              <Button ref={packageButton} size="sm" variant="tertiary" disabled={!ready} onClick={() => navigate(() => onOpenWorkspace("package"))}>
                {disabled ? "View taxes and adjustments" : "Taxes and adjustments"}
              </Button>
              <Button ref={customerButton} size="sm" variant="tertiary" onClick={() => navigate(() => onOpenWorkspace("customer"))}>Customer breakdown</Button>
              <Button ref={paymentButton} size="sm" variant="tertiary" onClick={() => navigate(() => onOpenWorkspace("payments"))}>Payment schedule</Button>
            </details>
          </Panel>
        </div>
      </aside>
    </div>
    <ConfirmDialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) setPending(null); }}
      title="Discard unsaved costing changes?" description="Save your changes first to apply them to this proposal."
      confirmLabel="Discard changes" cancelLabel="Keep editing" onConfirm={() => pending?.()} />
  </section>;
}
