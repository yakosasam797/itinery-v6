import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, ChoiceChips, DataTable, EmptyState, EntityCell, FormGrid, IconButton, ListToolbar, MoneyCell,
  Panel, RecordOverviewLayout, TextArea, TextField, type DataTableColumn } from "@paryatech/ui";
import { operations, lineAmount, rateState, supplierCostFor, type OperationalProposal } from "./l-model";
import { RateForm, useDraft, type LCosting } from "./l-panels";
import type { Service } from "./model";
import { v4RateBlockers, v4RateFor } from "./v4-rate-quotes";
import { isInternationalTrip, tcsStaffNote } from "./l-price-breakdown";
import { QuoteSummary } from "./v4-overview";
import { paymentPlanFor } from "./v4b/payment-schedule";
import { PaymentScheduleEditor } from "./v4b/v4b-payment-schedule";
import { StaffOptionControls, useStaffOptions } from "./v4b/v4b-tier-switcher";

const typeLabels: Record<string, string> = { Stay: "Hotels", Transfer: "Transport", Flight: "Flights", Experience: "Activities", Meal: "Meals", Visa: "Visa", Extra: "Custom" };
type CostLine = { id: string; group: string; service: Service; day: number };
type CostRow = CostLine | { id: string; group: string; service?: undefined };
const phoneQuery = "(max-width: 767px)";
const compactRatesQuery = "(max-width: 1280px)";
const minFullRatesWidth = 630;
const minCompactRatesWidth = 530;

export function V4Costing({ p, onPatch, onTab, onDirtyChange, initialServiceId, onEditRateCard, onManageOptions }: Parameters<typeof LCosting>[0] & { onManageOptions?: () => void }) {
  const { options, tier, view, isB, setSelected } = useStaffOptions(p);
  const record = operations(p);
  const international = isInternationalTrip(p);
  const services: CostLine[] = view.days.flatMap((day, index) => day.services.map((service) => ({ id: service.id, service, group: service.type, day: index + 1 })));
  const groups = [...new Set(services.map(({ group }) => group))];
  const [scope, setScope] = useState(["all"]);
  const [search, setSearch] = useState("");
  const [viewport, setViewport] = useState(() => ({
    phone: window.matchMedia?.(phoneQuery).matches ?? false,
    compactRates: window.matchMedia?.(compactRatesQuery).matches ?? false,
  }));
  const ratesArea = useRef<HTMLDivElement>(null);
  const [ratesWidth, setRatesWidth] = useState(Infinity);
  const compactRates = viewport.compactRates || ratesWidth < minFullRatesWidth;
  const cardRates = viewport.phone || ratesWidth < minCompactRatesWidth;
  const [editing, setEditing] = useState(initialServiceId || "");
  const editor = useRef<HTMLDivElement>(null);
  const [formError, setFormError] = useState("");
  const key = `parya.l.terms.${p.id}`;
  const [terms, setTerms, error] = useDraft(key, () => ({
    terms: p.terms, inclusions: p.inclusions, exclusions: p.exclusions,
    pricing: { tcsPercent: 2, tcsEffectiveFrom: "2026-04-01", ...(p.pricing || { taxPercent: 0, marginMode: "overall" as const, marginPercent: 0, serviceMargins: {} }) },
    reviewed: record.ratesReviewed,
  }));
  useEffect(() => {
    const phone = window.matchMedia?.(phoneQuery);
    const compactRates = window.matchMedia?.(compactRatesQuery);
    if (!phone || !compactRates) return;
    const sync = () => setViewport({ phone: phone.matches, compactRates: compactRates.matches });
    phone.addEventListener("change", sync);
    compactRates.addEventListener("change", sync);
    return () => {
      phone.removeEventListener("change", sync);
      compactRates.removeEventListener("change", sync);
    };
  }, []);
  useEffect(() => {
    const area = ratesArea.current;
    if (!area || typeof ResizeObserver === "undefined") return;
    const sync = () => setRatesWidth(area.clientWidth);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!record.ratesReviewed) setTerms((current) => current.reviewed ? { ...current, reviewed: false } : current);
  }, [p.updated, record.ratesReviewed, setTerms]);
  const edit = (service: Service) => {
    if (v4RateFor(p, service)?.mode === "card" && onEditRateCard) onEditRateCard(service);
    else setEditing(service.id);
  };
  const active = services.find(({ id }) => id === editing);
  useEffect(() => {
    if (editing) editor.current?.scrollIntoView({ block: "start" });
  }, [editing]);
  const rows: CostRow[] = groups.filter((type) => scope[0] === "all" || scope.includes(type)).flatMap((group) => {
    const matching = services.filter((row) => row.group === group && `${row.service.title} ${row.service.vendorName || ""}`.toLowerCase().includes(search.trim().toLowerCase()));
    return matching.length ? [{ id: `type-${group}`, group }, ...matching] : [];
  });
  const amount = (service: Service, value: number) => rateState(p, service) === "Unpriced" ? "—" : <MoneyCell amount={value} />;
  const source = (service: Service) => {
    const rate = v4RateFor(p, service);
    const blocked = rate && rate.mode !== "manual" && v4RateBlockers(rate)[0];
    if (rateState(p, service) === "Unpriced") return <span title={blocked || undefined}>Rate needed</span>;
    return rate?.pin && rate.mode !== "manual" ? "Rate card" : "Manual";
  };
  const columns: DataTableColumn<CostRow>[] = [
    { id: "service", header: "Service", width: "minmax(112px, 2fr)", cell: (row) => row.service
      ? <EntityCell className={isB ? "v4b-rate-service" : undefined} title={row.service.title} subtitle={<>Day {row.day}
        {(isB || compactRates) && row.service.vendorName && <> · <span title={row.service.vendorName}>{row.service.vendorName}</span></>}
        {compactRates && <> · {source(row.service)}</>}{row.service.optional && " · Optional"}
      </>} />
      : <strong className="v4-cost-group">{typeLabels[row.group] || row.group}</strong> },
    ...(compactRates ? [] : [
      ...isB ? [] : [{ id: "vendor", header: "Vendor", width: "minmax(0px, 1fr)", cell: ({ service }: CostRow) => service &&
        <span className="v4-cost-vendor" title={service.vendorName}>{service.vendorName || "—"}</span> }],
      { id: "source", header: "Source", width: "minmax(105px, 0.8fr)", cell: ({ service }) => service && source(service) },
    ] satisfies DataTableColumn<CostRow>[]),
    { id: "supplier", header: "Supplier", width: "minmax(108px, 1fr)", align: "end", cell: ({ service }) => service && amount(service, supplierCostFor(p, service)) },
    { id: "selling", header: "Selling", width: "minmax(108px, 1fr)", align: "end", cell: ({ service }) => service && amount(service, lineAmount(p, service)) },
    { id: "action", header: "Edit costing", headerHidden: true, align: "end",
      width: isB ? "calc(var(--pt-space-3-5) + var(--pt-size-control-sm) + var(--pt-page-pad, var(--pt-space-4)))" : "minmax(122px, 1fr)",
      cell: ({ service }) => service && (isB
        ? <IconButton size="sm" variant="ghost" icon="pencil" label={`Edit costing for ${service.title}`} disabled={record.archived} onClick={() => edit(service)} />
        : <Button size="sm" variant="tertiary" disabled={record.archived} onClick={() => edit(service)}>Edit costing</Button>) },
  ];
  const percent = (field: "marginPercent" | "taxPercent" | "tcsPercent", value: string) => setTerms((current) => ({ ...current, pricing: { ...current.pricing, [field]: Number(value) } }));
  const inRange = (value: number) => Number.isFinite(value) && value >= 0 && value <= 100;
  const summary = <QuoteSummary proposal={p} tierId={isB ? tier.id : undefined} options={options} onFixRate={edit} />;
  return <RecordOverviewLayout main={<div className="v4-stack" aria-label="Proposal costing" ref={ratesArea}>
    {options.length > 1 && <StaffOptionControls proposal={p} options={options} selected={tier.id} onChange={(id) => {
      setSelected(id);
      setScope(["all"]);
      setEditing("");
      onDirtyChange(false);
    }} onPatch={onPatch} onManage={onManageOptions} disabled={record.archived} />}
    <Panel title="Service rates" padding="none">
      <div className="v4-cost-toolbar"><ListToolbar aria-label="Costing filters" search={{ value: search, onValueChange: setSearch, placeholder: "Search service rates" }} filters={<ChoiceChips aria-label="Filter service rates" multiple={false} value={scope} onValueChange={setScope}
        options={[{ value: "all", label: `All (${services.length})` }, ...groups.map((group) => ({ value: group, label: `${typeLabels[group] || group} (${services.filter((row) => row.group === group).length})` }))]} />} /></div>
      <DataTable className="v4-cost-rates" label="Service rates" density="compact" mobileLayout={cardRates ? "cards" : "scroll"} columns={columns} rows={rows} getRowId={(row) => row.id}
        empty={services.length
          ? <EmptyState variant="no-results" title="No matching service rates" action={<Button onClick={() => { setSearch(""); setScope(["all"]); }}>Clear filters</Button>} />
          : <EmptyState title="No service rates yet" description="Add a service to start costing this proposal." action={<Button onClick={() => onTab("Itinerary")}>Open itinerary</Button>} />} />
    </Panel>
    {active && <div ref={editor}>
      <Panel title={`Edit costing · ${active.service.title}`}>
        <RateForm key={active.id} p={p} s={active.service} day={active.day} manualOnly onPatch={onPatch}
          onCancel={() => { setEditing(""); onDirtyChange(false); }} onDirtyChange={onDirtyChange} />
      </Panel>
    </div>}
    {isB && <PaymentScheduleEditor key={tier.id} proposal={p} tier={tier} plan={paymentPlanFor(p, tier.id)} disabled={record.archived}
      onSave={(tiers, title) => onPatch({ tiers }, title)} />}
    <Panel title="Pricing and terms">
      <form className="v4-stack-small" noValidate onSubmit={(event) => {
        event.preventDefault();
        if (!terms.terms.trim() || ![terms.pricing.marginPercent, terms.pricing.taxPercent, terms.pricing.tcsPercent].every(inRange)) { setFormError("Review pricing and terms before saving."); return; }
        onPatch({ terms: terms.terms, inclusions: terms.inclusions, exclusions: terms.exclusions, pricing: terms.pricing,
          operations: { ...record, ratesReviewed: terms.reviewed } }, "Saved pricing and terms");
        localStorage.removeItem(key);
        setFormError("");
      }}>
        <FormGrid columns={2}>
          <TextField type="number" label="Additional proposal markup" suffix="%" min={0} max={100} value={terms.pricing.marginPercent}
            error={formError && !inRange(terms.pricing.marginPercent) ? "Enter 0 to 100%." : undefined} onChange={(event) => percent("marginPercent", event.target.value)} />
          <TextField type="number" label="Customer tax" suffix="%" min={0} max={100} value={terms.pricing.taxPercent}
            error={formError && !inRange(terms.pricing.taxPercent) ? "Enter 0 to 100%." : undefined} onChange={(event) => percent("taxPercent", event.target.value)} />
        </FormGrid>
        {international && <>
          <FormGrid columns={2}>
            <TextField type="number" label="Overseas package TCS" suffix="%" min={0} max={100} value={terms.pricing.tcsPercent}
              error={formError && !inRange(terms.pricing.tcsPercent) ? "Enter 0 to 100%." : undefined} onChange={(event) => percent("tcsPercent", event.target.value)} />
            <TextField type="date" label="TCS effective date" value={terms.pricing.tcsEffectiveFrom}
              onChange={(event) => setTerms({ ...terms, pricing: { ...terms.pricing, tcsEffectiveFrom: event.target.value || "2026-04-01" } })} />
          </FormGrid>
          <p className="v4-muted">{tcsStaffNote}</p>
        </>}
        <TextArea label="Inclusions" rows={2} value={terms.inclusions} onChange={(event) => setTerms({ ...terms, inclusions: event.target.value })} />
        <TextArea label="Exclusions" rows={2} value={terms.exclusions} onChange={(event) => setTerms({ ...terms, exclusions: event.target.value })} />
        <TextArea label="Payment and cancellation terms" rows={3} value={terms.terms}
          error={formError && !terms.terms.trim() ? "Enter the payment and cancellation terms." : undefined} onChange={(event) => setTerms({ ...terms, terms: event.target.value })} />
        <Checkbox label="I reviewed the saved rates, dates, party and terms" checked={terms.reviewed} onCheckedChange={(reviewed) => setTerms({ ...terms, reviewed })} />
        {(error || formError) && <p role="alert" className="v4-muted">{error || formError}</p>}
        <div><Button type="submit" variant="primary" disabled={record.archived}>Save pricing &amp; terms</Button></div>
      </form>
    </Panel>
  </div>} rail={options.length > 1 ? <div className="v4-stack">
    {summary}
    <Panel title="Option totals" padding="none">
      <DataTable label="Option totals" rows={options} getRowId={({ id }) => id} density="compact" bleed={false} columns={[
        { id: "option", header: "Option", width: "minmax(0, 1fr)", cell: ({ name }) => name },
        { id: "price", header: "Trip price", width: "minmax(0, 1fr)", align: "end", cell: ({ tripPrice }) => tripPrice === null ? "—" : <MoneyCell amount={tripPrice} /> },
        { id: "payable", header: "To pay incl. TCS", width: "minmax(0, 1.25fr)", align: "end", cell: ({ payable }) => payable === null ? "—" : <MoneyCell amount={payable} /> },
      ]} layout="fit" />
    </Panel>
  </div> : summary} />;
}
