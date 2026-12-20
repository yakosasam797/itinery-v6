import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, DataTable, DateCell, DateText, EmptyState, EntityCell, FormGrid, Icon, Modal, Money, Panel, QuantityField, SelectField, Tag, TextField, TimeField } from "@paryatech/ui";
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { type Service, uid } from "../model";
import { daysForTier, tiersOf } from "../v4b/tiers-model";
import { dayDateLabel } from "../v4-itinerary";
import type { JBuilderProps } from "../v4j/j-builder";
import { makeDifferentIn } from "../v4j/options";
import { insertByTime } from "../v4l/l-day-model";
import { clearCommercialQuote, commercialSummary, setCommercialManual, type CommercialManualQuote, type CommercialServiceRow } from "../v4o/commercial";
import { isVariantAL } from "../variant";
import { SupplierAmountField, validSupplierAmount } from "../v4r/supplier-amount";
import { afterWorksheetMenuCloses, WorksheetHeaderActions } from "./journey/arrangements";

const bases = [
  { value: "group", label: "Per group" },
  { value: "person", label: "Per person" },
  { value: "couple", label: "Per couple" },
];
const pricingNote = /^Supplement: (group|person|couple) × (\d+)(?:\n|$)/;

interface SupplementDraft {
  id?: string;
  dayId: string;
  title: string;
  time: string;
  basis: string;
  quantity: number;
  rate: number | null;
  pricingChanged: boolean;
  pricingOnly: boolean;
  manual?: CommercialManualQuote;
}

export function Supplements({ proposal, optionId, disabled, worksheet, namedSupplements, headerControls, editRequest, onPatch, onRemove }: {
  proposal: OperationalProposal;
  optionId: string;
  disabled: boolean;
  worksheet?: boolean;
  namedSupplements?: boolean;
  headerControls?: ReactNode;
  editRequest?: { serviceId: string; onOpened: () => void };
  onPatch: JBuilderProps["onPatch"];
  onRemove: JBuilderProps["onRemove"];
}) {
  const [draft, setDraft] = useState<SupplementDraft>();
  const shared = isVariantAL();
  const [error, setError] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const focusService = useRef<string | undefined>(undefined);
  const returnControl = useRef<HTMLElement | null>(null);
  const item = worksheet && !namedSupplements ? "extra" : "supplement";
  const plural = `${item}s`;
  const title = item === "extra" ? "Extra" : "Supplement";
  const options = proposal.days.map(({ id, location }, index) => {
    const dateLabel = `Day ${index + 1} · ${dayDateLabel(dateAt(proposal.start, index), " ")}`;
    return { value: id, label: worksheet && !location ? dateLabel : `${dateLabel} · ${location}` };
  });
  const supplements = commercialSummary(proposal, optionId).services.filter(({ service }) => service.type === "Extra");
  const edit = (dayId: string, row?: CommercialServiceRow, trigger?: HTMLElement, pricingOnly = false) => {
    const { service, supplierCost, manual, source } = row ?? {};
    focusService.current = service?.id;
    returnControl.current = trigger ?? null;
    const details = manual?.note?.match(pricingNote);
    const recordedQuantity = Number(details?.[2] ?? 1);
    const quantity = Number.isSafeInteger(recordedQuantity) && recordedQuantity > 0 ? recordedQuantity : 1;
    const savedQuote = shared && source === "manual" ? manual : undefined;
    const amount = savedQuote?.amount ?? supplierCost;
    setError("");
    setDraft({ id: service?.id, dayId, title: service?.title ?? "", time: service?.time ?? "", basis: details?.[1] ?? "group",
      quantity, rate: amount == null ? null : Math.round(amount / quantity * 100) / 100, pricingChanged: false, pricingOnly, manual: savedQuote });
  };
  useLayoutEffect(() => {
    if (!editRequest) return;
    const row = supplements.find(({ service }) => service.id === editRequest.serviceId);
    const owner = row && proposal.days[row.dayIndex];
    if (row && owner && !disabled) edit(owner.id, row);
    editRequest.onOpened();
  }, [disabled, edit, editRequest, proposal.days, supplements]);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || disabled) return;
    const title = draft.title.trim();
    if (!title) { setError(`Enter a name for this ${item}.`); return; }
    if (worksheet && !proposal.days.some(({ id }) => id === draft.dayId)) { setError(`Choose a day for this ${item}.`); return; }
    const amount = draft.rate === null ? null : Math.round(draft.rate * 100) * draft.quantity / 100;
    if (amount !== null && (!validSupplierAmount(draft.rate!) || !validSupplierAmount(amount) || !Number.isSafeInteger(draft.quantity) || draft.quantity < 1)) {
      setError("Check the cost and quantity.");
      return;
    }
    const manual = draft.manual;
    const unchangedPricing = shared && draft.id !== undefined && !draft.pricingChanged;
    const memo = manual?.note?.replace(pricingNote, "");
    const quote: CommercialManualQuote | undefined = unchangedPricing ? manual : amount === null ? undefined : {
      ...manual, supplier: manual?.supplier ?? "", amount, currency: manual?.currency ?? "INR", origin: manual?.origin ?? "agency-data",
      amountInINR: amount === manual?.amount ? manual?.amountInINR : undefined,
      note: [`Supplement: ${draft.basis} × ${draft.quantity}`, memo].filter(Boolean).join("\n"),
    };
    const savePricing = (updated: OperationalProposal, serviceId: string) => quote ? setCommercialManual(updated, optionId, serviceId, quote)
      : clearCommercialQuote(updated, optionId, serviceId);
    if (draft.pricingOnly && draft.id) {
      try {
        onPatch(savePricing(proposal, draft.id), `Saved supplier cost for ${title}`);
        setDraft(undefined);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Couldn’t save the supplier cost.");
      }
      return;
    }
    const existing = daysForTier(proposal, optionId).flatMap(({ services }) => services).find(({ id }) => id === draft.id);
    const isolated = existing ? makeDifferentIn(proposal, existing.id, optionId) : undefined;
    const source = isolated?.proposal ?? proposal;
    const service: Service = isolated ? { ...isolated.service, title, time: draft.time } : {
      id: uid(), type: "Extra", title, description: "", time: draft.time, price: 0, cost: 0, image: "",
      layout: "text", internalNote: "", optional: false, pricePending: true,
      ...(!shared && tiersOf(proposal).length > 1 && { tierIds: [optionId] }),
    };
    const priorDay = source.days.find(({ services }) => services.some(({ id }) => id === service.id));
    const rescheduled = priorDay?.id !== draft.dayId || existing?.time !== draft.time;
    const linked = rescheduled ? priorDay?.plan?.find(({ serviceId }) => serviceId === service.id) : undefined;
    const days = source.days.map((day) => {
      if (day.id !== priorDay?.id && day.id !== draft.dayId) return day;
      const sameDay = day.id === priorDay?.id && day.id === draft.dayId;
      const services = sameDay ? day.services.map((current) => current.id === service.id ? service : current)
        : day.id === draft.dayId ? [...day.services, service] : day.services.filter(({ id }) => id !== service.id);
      const remaining = linked ? day.plan?.filter(({ id }) => id !== linked.id) : day.plan;
      const plan = linked && day.id === draft.dayId
        ? insertByTime(remaining ?? [], { ...linked, time: service.time }, (line) => line.serviceId
          ? services.find(({ id }) => id === line.serviceId)?.time ?? "" : line.time)
        : remaining;
      return { ...day, services, plan };
    });
    const updated = { ...source, days };
    try {
      const pricing = unchangedPricing && !quote ? {} : savePricing(updated, service.id);
      if (existing) focusService.current = service.id;
      onPatch({ ...updated, ...pricing }, existing ? `Edited ${title}` : `Added ${item}: ${title}`);
      setDraft(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Couldn’t save this ${item}.`);
    }
  }

  const updatePricing = (patch: Partial<Pick<SupplementDraft, "basis" | "quantity" | "rate">>) => {
    setDraft((current) => current && { ...current, ...patch, pricingChanged: true });
    setError("");
  };
  const fields = draft && <FormGrid columns={2}>
    {!draft.pricingOnly && <>
      <TextField label="Name" span={worksheet ? "full" : undefined} placeholder={worksheet ? "e.g. Museum admission" : undefined} required value={draft.title}
        onValueChange={(title) => setDraft({ ...draft, title })} />
      <SelectField label="Day" required options={options} value={draft.dayId} onValueChange={(dayId) => setDraft({ ...draft, dayId })} />
      {shared && <TimeField label="Time" optional value={draft.time} onValueChange={(time) => setDraft({ ...draft, time })} />}
    </>}
    <SelectField label="Cost basis" options={bases} value={draft.basis} onValueChange={(basis) => updatePricing({
      basis, quantity: basis === "person" ? Math.max(1, proposal.travelers) : 1,
    })} />
    <QuantityField label="Quantity" value={draft.quantity} min={1} max={9999} onValueChange={(quantity) => updatePricing({ quantity })} />
    <SupplierAmountField label="Supplier rate" optional currency={draft.manual?.currency} value={draft.rate} onValueChange={(rate) => updatePricing({ rate })} />
    {draft.pricingOnly && draft.rate !== null && validSupplierAmount(draft.rate * draft.quantity) && draft.quantity > 1 && <p>
      Supplier total <Money value={Math.round(draft.rate * 100) * draft.quantity / 100} currency={draft.manual?.currency} />
    </p>}
  </FormGrid>;
  const addExtra = () => { if (options[0]) edit(options[0].value); };

  if (worksheet) return <>
    <Panel className="journey-worksheet" title={`${title}s`} padding="none"
      actions={<WorksheetHeaderActions controls={headerControls}>
        <Button ref={addButton} id="journey-extras-add" size="sm" variant={shared ? "secondary" : "primary"} leadingIcon="plus" aria-haspopup="dialog"
          disabled={disabled || !options.length} onClick={addExtra}>Add {item}</Button>
      </WorksheetHeaderActions>}>
      <DataTable<CommercialServiceRow> label={`Trip ${plural}`} rows={supplements} getRowId={({ service }) => service.id}
        getRowLabel={({ service }) => service.title} activeRowId={draft?.id} bleed={false} density="compact" mobileLayout="cards" loading={false}
        columns={[
          { id: "name", header: title, width: "minmax(190px, 2fr)",
            cell: ({ service }) => <EntityCell data-extra-id={service.id} title={service.title} media={{ icon: "ticket" }}
              tags={shared && service.optional ? <Tag size="sm">Optional</Tag> : undefined} /> },
          { id: "day", header: "Day", width: "minmax(116px, 1fr)",
            cell: ({ dayIndex }) => <span className="journey-worksheet__text">
              {[`Day ${dayIndex + 1}`, proposal.days[dayIndex]?.location].filter(Boolean).join(" · ")}
            </span> },
          { id: "date", header: "Date", width: "minmax(116px, 1fr)",
            cell: (row) => {
              const date = dateAt(proposal.start, row.dayIndex);
              return shared && !disabled ? <Button size="xs" variant="tertiary" trailingIcon="calendar" aria-haspopup="dialog"
                aria-label={`Edit day for ${row.service.title}`} onClick={(event) => edit(proposal.days[row.dayIndex].id, row, event.currentTarget)}>
                <DateText value={date} mono />
              </Button> : <DateCell value={date} />;
            } },
          shared ? { id: "supplier-cost", header: "Supplier cost", width: "minmax(126px, 0.8fr)", align: "end",
            cell: (row) => {
              const { supplierCost, service, dayIndex } = row;
              const cost = supplierCost === null ? null : <Money value={supplierCost} />;
              return disabled ? cost ?? "Pending" : <Button variant="tertiary" size="xs" leadingIcon={cost === null ? "plus" : "pencil"}
                aria-label={`${cost === null ? "Enter" : "Edit"} supplier cost for ${service.title}`} aria-haspopup="dialog"
                onClick={(event) => edit(proposal.days[dayIndex].id, row, event.currentTarget, true)}>{cost ?? "Enter cost"}</Button>;
            } } : { id: "cost-status", header: "Cost status", width: "minmax(112px, 0.8fr)",
            cell: ({ supplierCost }) => supplierCost === null ? "Needs cost" : "Costed" },
        ]}
        rowActions={disabled ? undefined : (row) => {
          const { dayIndex, service } = row;
          const day = proposal.days[dayIndex];
          return [
            { id: "edit", label: `Edit ${item}`, icon: "pencil", onSelect: () => afterWorksheetMenuCloses(() => edit(day.id, row)) },
            { id: "remove", label: `Remove ${item}`, icon: "trash", destructive: true, onSelect: () => afterWorksheetMenuCloses(() => onRemove(day, service)) },
          ];
        }}
        empty={<EmptyState size="sm" icon="ticket" title={`No ${plural} added`} description={`Add permits, entry tickets, or other trip ${plural}.`} />} />
    </Panel>
    {draft && !disabled && <Modal open title={draft.pricingOnly ? "Supplement cost" : `${draft.id ? "Edit" : "Add"} ${item}`} size={draft.pricingOnly ? "sm" : "md"}
      description={draft.pricingOnly ? draft.title : shared ? undefined : "Choose a day and enter the supplier cost if known."}
      onOpenChange={(open) => { if (!open) setDraft(undefined); }} onSubmit={save}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const row = focusService.current && document.querySelector(`[data-extra-id="${CSS.escape(focusService.current)}"]`)?.closest('[role="row"]');
        const trigger = returnControl.current?.isConnected ? returnControl.current
          : row ? row.querySelector<HTMLElement>('[aria-haspopup="menu"]') : addButton.current;
        trigger?.focus({ preventScroll: true });
      }}
      footer={<><Button variant="secondary" onClick={() => setDraft(undefined)}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={draft.pricingOnly && !draft.pricingChanged}>
          {draft.pricingOnly ? "Save cost" : draft.id ? "Save changes" : `Add ${item}`}
        </Button></>}>
      {fields}
      {error && <p className="route-first-extra-error" role="alert">{error}</p>}
    </Modal>}
  </>;

  return <section className="route-first-supplements">
    <Panel title="Supplements" actions={<Button size="sm" variant="primary" leadingIcon="plus" disabled={disabled}
      onClick={() => edit(options[0]?.value ?? "")}>Add supplement</Button>}>
      {draft && <form onSubmit={save} className="route-first-supplement-form">
        {fields}
        {error && <p role="alert">{error}</p>}
        <div className="route-first-supplement-actions">
          <Button onClick={() => setDraft(undefined)}>Cancel</Button>
          <Button type="submit" variant="primary">Save supplement</Button>
        </div>
      </form>}
      {!supplements.length && !draft && <p className="lb-quiet">No supplements added.</p>}
      {supplements.length > 0 && <ul className="route-first-supplement-list">
        {supplements.map((row) => {
          const { service, dayIndex, supplierCost } = row;
          const day = proposal.days[dayIndex];
          return <li key={service.id}>
            <Icon name="ticket" size="sm" />
            <div><strong>{service.title}</strong><span>{options[dayIndex]?.label}</span></div>
            <span>{supplierCost === null ? "Needs cost" : "Costed"}</span>
            <Button size="sm" variant="tertiary" disabled={disabled} onClick={() => edit(day.id, row)}>Edit</Button>
            <Button size="sm" variant="tertiary" disabled={disabled} onClick={() => onRemove(day, service)}>Remove</Button>
          </li>;
        })}
      </ul>}
    </Panel>
  </section>;
}
