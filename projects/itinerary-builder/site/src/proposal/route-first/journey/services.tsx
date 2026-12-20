import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, FormGrid, Icon, IconButton, Menu, Money, SelectField, TextField, type IconName } from "@paryatech/ui";
import { dateAt } from "../../direction-model";
import type { OperationalProposal } from "../../l-types";
import type { Service } from "../../model";
import { factsFor } from "../../operations-model";
import { dayDateLabel } from "../../v4-itinerary";
import { commercialSummary, isIllustrativeQuote, setCommercialManual, type CommercialServiceRow } from "../../v4o/commercial";
import { SupplierAmountField, validSupplierAmount } from "../../v4r/supplier-amount";
import { calculateTransportCost, transportPurposes, transportQuoteDraft } from "../../v4s/transport-cost";
import { TransportMethodField, TransportPricingFields, transportQuoteError } from "../../v4s/transport-cost-fields";
import { routeDayContext } from "../model";
import { isRouteHire, routeVia, setRouteHires } from "../transport";
import { getSuggestedVehicle, vehicleOf } from "../vehicles";
import "./services.css";

const transportIcons: Partial<Record<string, IconName>> = { Transfer: "car", Flight: "plane", Train: "train", Ferry: "ship" };

type Patch = (patch: Partial<OperationalProposal>, event: string) => void;

interface JourneyTransportProps {
  proposal: OperationalProposal;
  optionId: string;
  disabled: boolean;
  onPatch: Patch;
  onEditService: (dayId: string, service: Service) => void;
  onRemoveService?: (dayId: string, service: Service) => void;
  onAddService: (dayId: string, kind: "flight" | "transport") => void;
  focusServiceId?: string;
  journeyLayout?: "rail";
  activeDayId?: string;
}

function datesFor(proposal: OperationalProposal, row: CommercialServiceRow) {
  const facts = factsFor(proposal, row.service, row.dayIndex + 1);
  const validDay = (day: number) => Math.min(Math.max(day, 1), proposal.days.length) - 1;
  const start = validDay(facts.startDay);
  const end = validDay(facts.endDay);
  const first = dayDateLabel(dateAt(proposal.start, start));
  return start === end ? first : `${first} – ${dayDateLabel(dateAt(proposal.start, end))}`;
}

function TransportPriceEditor({ proposal, optionId, row, onPatch, onClose }: {
  proposal: OperationalProposal;
  optionId: string;
  row: CommercialServiceRow;
  onPatch: Patch;
  onClose: () => void;
}) {
  const { service } = row;
  const route = proposal.requestedRoute ?? proposal.route;
  const manual = isIllustrativeQuote(row.manual) ? undefined : row.manual;
  const [quote, setQuote] = useState(() => {
    if (service.type !== "Transfer") return undefined;
    const current = transportQuoteDraft(proposal, service, manual?.transport);
    return !manual?.transport && isRouteHire(service)
      ? { ...current, vehicle: { ...current.vehicle, bagsPerVehicle: undefined }, purpose: proposal.days.length > 1 ? "outstation" as const
        : route?.startCity === route?.endCity ? "local" as const : "intercity" as const }
      : current;
  });
  const [amount, setAmount] = useState(manual?.amount ?? null);
  const [supplier, setSupplier] = useState(manual?.supplier === "Agency data" ? "" : manual?.supplier ?? service.vendorName ?? "");
  const [currency, setCurrency] = useState(manual?.currency ?? "INR");
  const [inrAmount, setInrAmount] = useState(manual?.amountInINR ?? null);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const nameId = useId();
  const itemized = quote && quote.pricing.kind !== "total";
  const quoteCurrency = currency.trim().toUpperCase();
  const validCurrency = /^[A-Z]{3}$/.test(quoteCurrency);
  const displayCurrency = validCurrency ? quoteCurrency : "INR";

  useEffect(() => {
    const field = form.current?.querySelector<HTMLElement>("input[inputmode='decimal'], button[role='combobox']");
    field?.focus();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validCurrency) {
      setError("Enter a three-letter currency code.");
      return;
    }
    const total = itemized ? calculateTransportCost(quote) : amount;
    const quoteError = quote && transportQuoteError(quote);
    if (quoteError || total === null || !validSupplierAmount(total)) {
      setError(quoteError || "Enter a supplier cost of zero or more.");
      return;
    }
    if (quoteCurrency !== "INR" && (inrAmount === null || !validSupplierAmount(inrAmount))) {
      setError("Enter the confirmed INR equivalent to include this cost in the proposal.");
      return;
    }
    try {
      const patch = setCommercialManual(proposal, optionId, service.id, {
        ...manual, supplier, currency: quoteCurrency, amount: total,
        origin: manual?.origin ?? (supplier.trim() ? "vendor-quote" : "agency-data"),
        ...(inrAmount !== null && quoteCurrency !== "INR" && { amountInINR: inrAmount }),
        ...(quote && { transport: quote }),
        coveredByServiceId: total === 0 ? manual?.coveredByServiceId : undefined,
      });
      onPatch(patch, `Saved supplier cost for ${service.title}`);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save the transport cost.");
    }
  }

  return <form ref={form} className="journey-transport__price-editor" onSubmit={save} noValidate aria-labelledby={nameId}>
    <h4 id={nameId}>Supplier cost for {service.title}</h4>
    <FormGrid columns={3}>
      <TextField label="Supplier" optional value={supplier} maxLength={120} onValueChange={setSupplier} />
      {quote && <TransportMethodField quote={quote} disabled={false} onChange={(next) => {
        if ((next.pricing.kind === "outstation" || next.pricing.kind === "daily") && quote.pricing.kind !== next.pricing.kind) {
          const { startDay, endDay } = factsFor(proposal, service, row.dayIndex + 1);
          next = { ...next, pricing: { ...next.pricing, days: Math.max(1, endDay - startDay + 1) } };
        }
        setInrAmount(null);
        setError("");
        setQuote(next);
      }} />}
      <TextField label="Currency" value={currency} maxLength={3} onValueChange={(value) => {
        setCurrency(value.toUpperCase());
        setInrAmount(null);
      }} />
      {!itemized && <SupplierAmountField label="Supplier cost" required currency={displayCurrency} value={amount} onValueChange={(value) => {
        setAmount(value);
        setInrAmount(null);
        setError("");
      }} />}
      {validCurrency && quoteCurrency !== "INR" && <SupplierAmountField label="Confirmed INR equivalent" required value={inrAmount} onValueChange={setInrAmount} />}
    </FormGrid>
    {itemized && <TransportPricingFields quote={quote} disabled={false} attempted={Boolean(error)} currency={displayCurrency} onChange={(next) => {
      setQuote(next);
      setInrAmount(null);
      setError("");
    }} />}
    {error && <p role="alert" className="journey-transport__error">{error}</p>}
    <div className="journey-transport__actions">
      <Button type="button" size="sm" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" size="sm" variant="primary">Save cost</Button>
    </div>
  </form>;
}

export function JourneyTransport({ proposal, optionId, disabled, onPatch, onEditService, onRemoveService, onAddService,
  focusServiceId, journeyLayout, activeDayId }: JourneyTransportProps) {
  const titleId = useId();
  const [priceId, setPriceId] = useState(focusServiceId);
  const [adding, setAdding] = useState(false);
  const [addDay, setAddDay] = useState(proposal.days[0]?.id);
  const [tripView, setTripView] = useState(false);
  const priceButtons = useRef(new Map<string, HTMLButtonElement>());
  const route = proposal.requestedRoute ?? proposal.route;
  const rows = commercialSummary(proposal, optionId).services.filter(({ service }) => transportIcons[service.type]);
  const activeIndex = Math.max(0, proposal.days.findIndex(({ id }) => id === activeDayId));
  const activeDay = proposal.days[activeIndex];
  const date = dateAt(proposal.start, activeIndex);
  const dayLabel = `Day ${String(activeIndex + 1).padStart(2, "0")}`;
  const location = activeDay && (activeDay.location.trim() || routeDayContext(proposal, activeDay.id));
  const rail = journeyLayout === "rail";
  const dayRows = rail ? rows.filter(({ service, dayIndex }) => {
    const { startDay, endDay } = factsFor(proposal, service, dayIndex + 1);
    return activeIndex + 1 >= startDay && activeIndex + 1 <= endDay;
  }) : rows;
  const showTrip = !rail || tripView;
  const visibleRows = showTrip ? rows : dayRows;
  const focusOutsideDay = rail && Boolean(focusServiceId && rows.some(({ service }) => service.id === focusServiceId)
    && !dayRows.some(({ service }) => service.id === focusServiceId));
  const unpriced = visibleRows.filter(({ supplierCost }) => supplierCost === null).length;
  const via = route ? routeVia(route) : [];
  const suggestion = proposal.routeVehicles && !rows.length ? getSuggestedVehicle(proposal.travelers) : null;
  const suggestedType = suggestion && vehicleOf(suggestion.type);
  const targetDay = rail ? activeDay?.id : proposal.days.find(({ id }) => id === addDay)?.id ?? proposal.days[0]?.id;
  const seatCount = rows.reduce((total, { service }) => total + (isRouteHire(service) ? service.vehicle?.seats ?? 0 : 0), 0);
  const seatShortfall = seatCount > 0 ? Math.max(0, proposal.travelers - seatCount) : 0;

  useEffect(() => {
    if (!rail) return;
    setTripView(false);
    setPriceId(undefined);
  }, [activeDayId, rail]);
  useEffect(() => {
    if (focusOutsideDay) setTripView(true);
    setPriceId(focusServiceId);
  }, [focusServiceId, focusOutsideDay]);

  function closePrice(id: string) {
    setPriceId(undefined);
    requestAnimationFrame(() => priceButtons.current.get(id)?.focus());
  }

  function add(kind: "flight" | "transport") {
    if (!targetDay) return;
    setAdding(false);
    onAddService(targetDay, kind);
  }

  return <section className="journey-transport" data-layout={journeyLayout} aria-labelledby={titleId}>
    <header className="journey-transport__header">
      <div>
        <h2 id={titleId} tabIndex={rail ? -1 : undefined}>{rail ? "Transport" : "Transport plan"}</h2>
        {rail && !showTrip && activeDay ? <p className="journey-transport__day">
          <strong>{dayLabel}</strong><time dateTime={date}>{dayDateLabel(date)}</time>{location && <span>{location}</span>}
        </p> : visibleRows.length > 0 && <p>{visibleRows.length} {visibleRows.length === 1 ? "service" : "services"}{unpriced > 0 && ` · ${unpriced} to price`}</p>}
      </div>
      {rail && (route || rows.length > 0) && <Button size="sm" variant={showTrip ? "brand" : "secondary"} aria-pressed={showTrip}
        onClick={() => setTripView(!showTrip)}>All services</Button>}
      {!rail && targetDay && <Button size="sm" leadingIcon="plus" variant="secondary" disabled={disabled} aria-expanded={adding}
        onClick={() => setAdding((value) => !value)}>Add transport</Button>}
    </header>
    {route && showTrip && <div className="journey-transport__route">
      <div>
        <span>Pickup</span>
        <strong><Icon name="map-pin" size="sm" aria-hidden="true" />{route.startCity}</strong>
      </div>
      <div className="journey-transport__via">
        {via.length ? <span>Via {via.join(" · ")}</span> : <Icon name="arrow-right" size="sm" aria-hidden="true" />}
      </div>
      <div>
        <span>Drop-off</span>
        <strong><Icon name="flag" size="sm" aria-hidden="true" />{route.endCity}</strong>
      </div>
    </div>}
    {adding && targetDay && <div className="journey-transport__add" role="group" aria-label="Add a transport service">
      <SelectField label="Day" value={targetDay} onValueChange={setAddDay} options={proposal.days.map(({ id, location }, index) => ({
        value: id, label: `Day ${index + 1} · ${dayDateLabel(dateAt(proposal.start, index))} · ${location}`,
      }))} />
      <div className="journey-transport__actions">
        <Button size="sm" variant="secondary" leadingIcon="plane" onClick={() => add("flight")}>Add flight</Button>
        <Button size="sm" variant="primary" leadingIcon="car" onClick={() => add("transport")}>Add transfer</Button>
      </div>
    </div>}
    {seatShortfall > 0 && <p className="journey-transport__notice" role="status">The requested fleet is {seatShortfall} {seatShortfall === 1 ? "seat" : "seats"} short. Confirm an additional vehicle or use a larger one.</p>}
    {!visibleRows.length && <div className="journey-transport__empty">
      <span className="journey-transport__icon"><Icon name="car" aria-hidden="true" /></span>
      <div>
        <h3>{suggestedType ? `Suggested for ${proposal.travelers} travellers` : rail && !showTrip ? "No transport for this day" : "No transport planned"}</h3>
        {!rail && !suggestedType && <p>Add a transfer or flight to this proposal.</p>}
        {suggestedType && suggestion && <p>{suggestion.quantity} × {suggestedType.label} for the trip</p>}
      </div>
      {suggestion && suggestedType && route && <Button size="sm" variant="secondary" disabled={disabled} leadingIcon="plus" onClick={() => {
        onPatch(setRouteHires(proposal, [suggestion], [], optionId), `Added ${suggestedType.label} hire`);
      }}>Add suggested vehicle</Button>}
    </div>}
    {visibleRows.length > 0 && <ul className="journey-transport__services" aria-label="Transport services">
      {visibleRows.map((row) => {
        const { service, manual, dayIndex, supplierCost } = row;
        const day = proposal.days[dayIndex];
        const transfer = service.type === "Transfer";
        const hire = isRouteHire(service);
        const facts = factsFor(proposal, service, dayIndex + 1);
        const serviceDate = showTrip || facts.startDay !== facts.endDay ? datesFor(proposal, row) : "";
        const schedule = [serviceDate, service.time].filter(Boolean).join(" · ");
        const pickup = hire ? route?.startCity : manual?.transport?.pickup || facts.pickup;
        const dropoff = hire ? route?.endCity : manual?.transport?.dropoff || facts.dropoff;
        const purpose = hire ? "Private hire" : transportPurposes.find(({ value }) => value === manual?.transport?.purpose)?.label;
        const vehicle = manual?.transport?.vehicle;
        const vehicleLabel = vehicle?.model ? `${vehicle.count} × ${vehicle.model}` : service.vehicle?.type;
        return <li key={service.id} data-transport-id={service.id}>
          <div className="journey-transport__service">
            <span className="journey-transport__icon"><Icon name={transportIcons[service.type] ?? "car"} size="sm" aria-hidden="true" /></span>
            <div className="journey-transport__detail">
              {schedule && <p className="journey-transport__date">{schedule}</p>}
              <h3>{service.title}</h3>
              {pickup && dropoff ? <p>{pickup} <span aria-label="to">→</span> {dropoff}</p> : service.description && <p>{service.description}</p>}
              {(purpose || vehicleLabel) && <p>{[purpose, vehicleLabel].filter(Boolean).join(" · ")}</p>}
            </div>
            <div className="journey-transport__row-actions">
              {supplierCost === null ? <span className="journey-transport__price-status">Cost needed</span>
                : manual?.coveredByServiceId ? <span className="journey-transport__price-status">Included in hire</span>
                : <Money value={supplierCost} currency="INR" />}
              <Button type="button" ref={(button) => { if (button) priceButtons.current.set(service.id, button); else priceButtons.current.delete(service.id); }}
                size="sm" variant={supplierCost === null ? "secondary" : "tertiary"} disabled={disabled}
                aria-label={`${supplierCost === null ? "Enter" : "Edit"} cost for ${service.title}`} aria-expanded={priceId === service.id}
                onClick={() => priceId === service.id ? closePrice(service.id) : setPriceId(service.id)}>
                {supplierCost === null ? "Enter cost" : "Edit cost"}
              </Button>
              <Menu trigger={<IconButton icon="more-horizontal" variant="ghost" size="sm" disabled={disabled} label={`More for ${service.title}`} />}
                items={[
                  { id: "details", label: "Edit details", icon: "pencil", onSelect: () => onEditService(day.id, service) },
                  ...(onRemoveService ? [{ id: "remove", label: `Remove ${transfer ? "transfer" : service.type.toLowerCase()}`, icon: "trash" as const,
                    destructive: true, onSelect: () => onRemoveService(day.id, service) }] : []),
                ]} />
            </div>
          </div>
          {!disabled && priceId === service.id && <TransportPriceEditor key={`${optionId}:${service.id}`} proposal={proposal}
            optionId={optionId} row={row} onPatch={onPatch} onClose={() => closePrice(service.id)} />}
        </li>;
      })}
    </ul>}
    {rail && targetDay && <footer className="journey-transport__footer">
      {showTrip && <span>{dayLabel}</span>}
      <Button leadingIcon="plus" size="sm" variant="secondary" disabled={disabled} onClick={() => add("transport")}>Add transfer</Button>
      <Button leadingIcon="plus" size="sm" variant="secondary" disabled={disabled} onClick={() => add("flight")}>Add flight</Button>
    </footer>}
  </section>;
}
