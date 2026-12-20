import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Button, Combobox, DescriptionList, EmptyState, FormFooter, FormGrid, IconButton, Money,
  MoneyField, MultiSelect, Panel, SegmentedControl, TextField,
} from "@paryatech/ui";
import { useDraft } from "../l-panels";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { isVariantQ } from "../variant";
import { useEditorDirty } from "../v4s/use-editor-dirty";
import { familiesOf, familyIdOf } from "../v4b/families-model";
import { daysForTier } from "../v4b/tiers-model";
import { commercialServiceSignature } from "../v4o/commercial";
import { CostingRooming } from "../v4q/stay-quote-fields";
import { detailedSelling, detailedSellingContext, setDetailedSelling, type DetailedSellingDraft, type SellingCharge } from "./detailed";
import "./detailed-selling-editor.css";

type SellingMode = DetailedSellingDraft["mode"];
type DraftCharge = Omit<SellingCharge, "amount"> & { id: string; amount: number | null };
type FormDraft = {
  mode: SellingMode;
  charges: Record<string, DraftCharge[]>;
  signatures: Record<string, string>;
};
type SellingContext = ReturnType<typeof detailedSellingContext>;
type SellingService = SellingContext["services"][number];
type Patch = (patch: Partial<OperationalProposal>, log: string, adjustFacts?: boolean) => void;

const modes = [
  { value: "package", label: "Package total" },
  { value: "detailed", label: "Detailed breakdown" },
];

const toForm = ({ mode, charges }: DetailedSellingDraft, signatures: FormDraft["signatures"]): FormDraft => ({
  mode,
  charges: Object.fromEntries(Object.entries(charges).map(([id, rows]) => [
    id, rows.map((row, index) => ({ ...row, id: `${id}/${index}` })),
  ])),
  signatures,
});

const lineAmount = (charges?: DraftCharge[]) => (charges ?? []).reduce((total, row) => total + (row.amount ?? 0), 0);
const validAmount = (amount: number | null): amount is number => amount !== null && Number.isSafeInteger(amount) && amount >= 0;
const validCharge = (row: DraftCharge) => Boolean(row.label.trim()) && validAmount(row.amount);
const draftKey = (proposalId: string, optionId: string) => `parya.v4p.selling.${proposalId}.${optionId}`;

export function hasUnsavedCustomerPricing(proposalId: string, optionId: string) {
  try {
    return Boolean(JSON.parse(localStorage.getItem(draftKey(proposalId, optionId)) ?? "null"));
  } catch {
    return false;
  }
}

interface ServiceChargesProps {
  service: SellingService;
  travellers: SellingContext["travellers"];
  charges: DraftCharge[];
  showErrors: boolean;
  disabled: boolean;
  compactFields: boolean;
  travellerFamilies?: ReadonlyMap<string, string>;
  rooming?: ReactNode;
  onChange: (charges: DraftCharge[]) => void;
}

function ServiceCharges({ service, travellers, charges, showErrors, disabled, compactFields, travellerFamilies, rooming, onChange }: ServiceChargesProps) {
  const eligible = new Set(service.eligibleTravellerIds);
  const defaultPeople = new Set(service.defaultTravellerIds);
  const defaultsExcludeInfants = defaultPeople.size < eligible.size;
  const defaultSplitHint = defaultsExcludeInfants
    ? "Clearing the selection restores the default split without infants."
    : "Clearing the selection restores the default split.";
  const options = travellers.filter(({ id }) => eligible.has(id)).map(({ id, name, kind, age }) => ({
    value: id,
    label: name,
    group: travellerFamilies?.get(id),
    description: compactFields ? undefined : kind === "adult" ? "Adult"
      : [kind === "child" ? "Child" : "Infant", age === undefined ? "" : `Age ${age}`].filter(Boolean).join(" · "),
  }));
  const updateCharge = (id: string, patch: Partial<DraftCharge>) => onChange(charges.map((row) =>
    row.id === id ? { ...row, ...patch } : row));
  return <section aria-label={`Selling lines for ${service.title}`} className="p-selling-service">
    <div className="p-selling-service-head">
      <div>
        <h3>{service.title}</h3>
        {!compactFields && <p className="p-selling-help">
          {service.optional ? "Optional extra · outside the package" : "Included in the package"}
        </p>}
        {compactFields && service.optional && <p className="p-selling-help">Optional extra</p>}
      </div>
      <Money size="lg" value={lineAmount(charges)} />
    </div>
    {rooming}
    {!compactFields && charges.length === 0 && <p className="p-selling-help">
      {service.optional ? "Add a selling line to offer this extra with a price." : "Add one selling line for the service or split it into several charges."}
    </p>}
    {charges.map((charge, index) => {
      const chargeLabel = `Charge ${index + 1}`;
      const removeCharge = <IconButton icon="trash" label={`Remove charge ${index + 1}`} size="sm" variant="ghost" disabled={disabled}
        onClick={() => onChange(charges.filter((row) => row.id !== charge.id))} />;
      const field = (content: ReactNode, className: string) => compactFields ? <div className={className}>{content}</div> : content;
      const fields = <>
        {field(<TextField label="Description on proposal" value={charge.label} required disabled={disabled} maxLength={120}
          placeholder={service.rooms.length ? "e.g. Room 1 or extra bed" : "e.g. Full-price tickets"}
          error={showErrors && !charge.label.trim() ? "Enter a description for this charge." : undefined}
          onValueChange={(label) => updateCharge(charge.id, { label })} />, "p-selling-description-field")}
        {field(<MoneyField label={service.optional ? "Extra selling total" : "Selling amount before tax"} value={charge.amount}
          hint={!compactFields && service.optional ? "Final amount across the travellers selected below." : undefined}
          required disabled={disabled} error={showErrors && !validAmount(charge.amount) ? "Enter an amount in whole rupees." : undefined}
          onValueChange={(amount) => updateCharge(charge.id, { amount })} />, "p-selling-amount-field")}
        {options.length ? field(<MultiSelect label="Travellers sharing this charge" options={options}
          searchPlaceholder={compactFields ? "Search travellers" : undefined}
          value={charge.travellerIds ?? service.defaultTravellerIds}
          disabled={disabled || options.length < 2} span={compactFields ? undefined : "full"}
          hint={compactFields ? undefined : defaultSplitHint}
          onValueChange={(travellerIds) => updateCharge(charge.id, { travellerIds: travellerIds.length ? travellerIds : undefined })} />, "p-selling-travellers-field")
          : !compactFields && <p className="p-selling-help">Assign travellers to this service before splitting its price.</p>}
      </>;
      return <div className="p-selling-line" key={charge.id}
        role={compactFields ? "group" : undefined} aria-label={compactFields ? chargeLabel : undefined}>
        {compactFields ? <div className="p-selling-fields--compact">
          {fields}
          <div className="p-selling-remove-field">{removeCharge}</div>
        </div> : <>
          <div className="p-selling-line-head">
            <h4>{chargeLabel}</h4>
            {removeCharge}
          </div>
          <FormGrid columns={2}>{fields}</FormGrid>
        </>}
        {compactFields && !options.length && <p className="p-selling-help">Assign travellers to this service before splitting its price.</p>}
      </div>;
    })}
    <div className="p-selling-actions">
      <Button type="button" size="sm" variant="secondary" leadingIcon="plus" disabled={disabled}
        onClick={() => onChange([...charges, { id: uid(), label: charges.length ? "" : service.title, amount: null }])}>
        Add selling line
      </Button>
      {charges.length === 0 && service.rooms.length > 0 && <Button type="button" size="sm" variant="tertiary" disabled={disabled}
        onClick={() => onChange(service.rooms.map(({ label, travellerIds }) => {
          const guests = travellerIds.filter((id) => defaultPeople.has(id));
          return { id: uid(), label, travellerIds: guests.length ? guests : travellerIds, amount: null };
        }))}>
        Add room lines
      </Button>}
    </div>
  </section>;
}

export function DetailedSellingEditor({ proposal, optionId, optionName, disabled, onPatch, initialServiceId, onlyServiceId, onDirtyChange, formId }: {
  proposal: OperationalProposal; optionId: string; optionName: string; disabled: boolean; onPatch: Patch;
  initialServiceId?: string;
  onlyServiceId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  formId?: string;
}) {
  const singleService = onlyServiceId !== undefined;
  const context = useMemo(() => detailedSellingContext(proposal, optionId), [proposal, optionId]);
  const signatures = useMemo(() => Object.fromEntries(context.services.map(({ id, optional }) => [
    id, JSON.stringify([commercialServiceSignature(proposal, id), optional]),
  ])), [context.services, proposal]);
  const current = useMemo(() => toForm(detailedSelling(proposal, optionId), signatures), [proposal, optionId, signatures]);
  const [dirty, setDirty, storageError] = useDraft<FormDraft | null>(onDirtyChange ? null : draftKey(proposal.id, optionId), () => null);
  useEditorDirty(onDirtyChange, Boolean(dirty));
  const [selectedServiceId, setSelectedServiceId] = useState(initialServiceId ?? "");
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const stale = dirty && Object.entries(dirty.charges).some(([id, rows]) =>
    rows.length && dirty.signatures?.[id] !== signatures[id]);
  const form = dirty ? { ...dirty, mode: singleService ? current.mode : dirty.mode, signatures, charges: {
    ...current.charges,
    ...Object.fromEntries(Object.entries(dirty.charges).filter(([id]) =>
      signatures[id] !== undefined && dirty.signatures?.[id] === signatures[id])),
  } } : current;
  const services = context.services.filter(({ id, optional }) => onlyServiceId !== undefined
    ? id === onlyServiceId : form.mode === "detailed" || optional || id === initialServiceId);
  const service = services.find(({ id }) => id === selectedServiceId) ?? services[0];
  const families = singleService ? familiesOf(proposal) : [];
  const familyNames = new Map(families.map(({ id, name }) => [id, name]));
  const travellerFamilies = families.length > 1 ? new Map(proposal.l?.travellers.map((person) =>
    [person.id, familyNames.get(familyIdOf(proposal, person)) || "Other travellers"])) : undefined;
  const stay = isVariantQ() && service && daysForTier(proposal, optionId).flatMap((day) => day.services)
    .find(({ id, type }) => id === service.id && type === "Stay");
  const included = context.services.filter(({ optional }) => !optional);
  const assigned = included.reduce((total, { id }) => total + lineAmount(form.charges[id]), 0);
  const missing = included.filter(({ id }) => !form.charges[id]?.length || form.charges[id].some((row) => !validCharge(row)));
  const difference = context.target === null ? null : context.target - assigned;
  const change = (next: FormDraft) => {
    setDirty(onlyServiceId === undefined ? next : {
      ...next, charges: { [onlyServiceId]: next.charges[onlyServiceId] ?? [] },
    });
    setSaved(false);
    setError("");
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (disabled || (singleService && !service)) return;
    const invalid = services.find(({ id }) => form.charges[id]?.some((row) => !validCharge(row)));
    if (invalid) {
      setSelectedServiceId(invalid.id);
      setAttempted(true);
      setError("Finish or remove the incomplete selling lines.");
      return;
    }
    const charges = Object.fromEntries(context.services.map(({ id, optional }) => [
      id,
      (form.charges[id] ?? []).filter((row) => form.mode === "detailed" || optional || validCharge(row))
        .map(({ label, amount, travellerIds }) => ({ label, amount: amount!, travellerIds })),
    ]));
    try {
      onPatch(setDetailedSelling(proposal, optionId, { mode: form.mode, charges }), `Saved customer pricing for ${optionName}`, false);
      setDirty(null);
      setAttempted(false);
      setSaved(true);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Customer pricing could not be saved. Try again.");
    }
  };
  const discard = () => {
    setDirty(null);
    setError("");
    setAttempted(false);
  };

  const servicePicker = service && !singleService && <Combobox label="Service" value={service.id} onValueChange={setSelectedServiceId}
    searchPlaceholder="Find a service" options={services.map(({ id, title, optional }) => ({
      value: id, label: title, description: optional ? "Optional extra" : form.charges[id]?.length ? "Selling lines entered" : "Needs selling lines",
    }))} />;
  const priceReview = form.mode === "detailed" && <div className="p-selling-review">
    <DescriptionList columns={3} items={[
      { label: "Package before tax", value: context.target === null ? "Set the selling price first" : <Money value={context.target} /> },
      { label: "Assigned to included services", value: <Money value={assigned} /> },
      { label: difference !== null && difference < 0 ? "Over the package total" : "Still to assign",
        value: difference === null ? "Pending" : <Money value={Math.abs(difference)} /> },
    ]} />
    {missing.length > 0 && <p className="p-selling-help">
      {missing.length} {missing.length === 1 ? "included service needs" : "included services need"} a selling line.
    </p>}
    {!dirty && context.issues.length > 0 && <p className="p-selling-help">{context.issues[0]}</p>}
  </div>;
  const editor = <>
    <form id={formId} className="p-selling-form" noValidate onSubmit={save} onReset={(event) => {
      event.preventDefault();
      discard();
    }}>
      {!singleService && <div className="p-selling-control">
        <SegmentedControl aria-label="Customer price presentation" options={modes} value={form.mode} disabled={disabled}
          onValueChange={(mode) => change({ ...form, mode: mode === "detailed" ? "detailed" : "package" })} />
        <p className="p-selling-help">{form.mode === "detailed"
          ? "Enter selling amounts for the customer proposal. The breakdown must match the package before you publish."
          : "Customers see the total and any separately priced extras."}</p>
      </div>}
      {!singleService && priceReview}
      {stale && <p role="status" className="p-selling-help">{singleService ? "Room details changed. Review the selling lines before saving."
        : "Some itinerary services changed. Review their selling lines before saving."}</p>}
      {service ? <>
        {servicePicker}
        <ServiceCharges key={service.id} service={service} travellers={context.travellers} charges={form.charges[service.id] ?? []}
          disabled={disabled} showErrors={attempted && Boolean(error)}
          rooming={stay && !singleService && <CostingRooming p={proposal} service={stay} />}
          compactFields={singleService} travellerFamilies={travellerFamilies}
          onChange={(rows) => change({ ...form, charges: { ...form.charges, [service.id]: rows } })} />
      </> : singleService ? <p className="p-selling-help">This accommodation is unavailable in this option.</p> : form.mode === "detailed"
        ? <EmptyState size="sm" icon="route" title="No services to break down" description="Add itinerary services before building a detailed quote." />
        : <p className="p-selling-help">This option has no extras to price.</p>}
      {singleService && priceReview}
      {(error || storageError) && <p role="alert" className="p-selling-error">{error || storageError}</p>}
      {saved && <p role="status" className="p-selling-help">{context.issues.length ? "Pricing draft saved." : "Customer pricing saved."}</p>}
      {!formId && <FormFooter sticky={false}>
        {dirty && <Button type="reset" size="sm" variant="tertiary" disabled={disabled}>Discard edits</Button>}
        <Button type="submit" size="sm" variant="primary" disabled={disabled || !dirty || (singleService && !service)}>Save customer pricing</Button>
      </FormFooter>}
    </form>
  </>;
  return singleService ? editor : <Panel title={`Customer price breakdown · ${optionName}`}>{editor}</Panel>;
}
