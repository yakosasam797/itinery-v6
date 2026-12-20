import { Checkbox, FormGrid, Icon, ItemList, Money, SelectField, Stack, TextArea, TextField } from "@paryatech/ui";
import { createFormatters } from "@paryatech/format";
import { SupplierAmountField } from "../v4r/supplier-amount";
import {
  calculateTransportCost, emptyTransportPricing, transportCostLines, transportPriceMethods, transportPurposes, transportVehicleError,
  type TransportPricing, type TransportQuote, type TransportVehicle,
} from "./transport-cost";

type Settings = { quote: TransportQuote; onChange: (next: TransportQuote) => void; disabled: boolean; attempted?: boolean; compactFields?: boolean };
const format = createFormatters();
type QuantityProps = { label: string; value?: number; onChange: (next: number) => void; disabled: boolean; required?: boolean; whole?: boolean; min?: number; hint?: string; attempted?: boolean; compactFields?: boolean };

function Quantity({ label, value, onChange, disabled, required, whole, min = 0, hint, attempted, compactFields }: QuantityProps) {
  const entered = value !== undefined && Number.isFinite(value);
  const invalid = required && !entered || entered && (value < min || whole && !Number.isSafeInteger(value));
  return <TextField className={compactFields ? "costing-room-amount-field" : undefined}
    type="number" inputMode={whole ? "numeric" : "decimal"} min={min} step={whole ? 1 : "0.01"}
    label={label} value={entered ? value : ""} hint={hint} required={required} disabled={disabled}
    error={attempted && invalid ? "Check the number entered." : undefined}
    onValueChange={(text) => onChange(text === "" ? NaN : Number(text))} />;
}

export function TransportRequirementFields({ quote, onChange, disabled, attempted, compactFields, quoteOnly }: Settings & { quoteOnly?: boolean }) {
  const { vehicle } = quote;
  const updateVehicle = (patch: Partial<TransportVehicle>) => onChange({ ...quote, vehicle: { ...vehicle, ...patch } });
  const optionalNumber = (field: "seatsPerVehicle" | "bagsPerVehicle" | "checkedBags" | "handBags", value: number) =>
    updateVehicle({ [field]: Number.isNaN(value) ? undefined : value });
  return <Stack gap="3">
    <FormGrid columns={2}>
      {!quoteOnly && <>
        <SelectField label="Service type" span="full" value={quote.purpose ?? "unspecified"} disabled={disabled}
          options={[{ value: "unspecified", label: "Select service type" }, ...transportPurposes]}
          onValueChange={(value) => onChange({ ...quote, purpose: transportPurposes.find((purpose) => purpose.value === value)?.value })} />
        <TextField label="Pickup point" value={quote.pickup ?? ""} disabled={disabled} maxLength={160}
          onValueChange={(pickup) => onChange({ ...quote, pickup })} />
        <TextField label="Drop-off point" value={quote.dropoff ?? ""} disabled={disabled} maxLength={160}
          onValueChange={(dropoff) => onChange({ ...quote, dropoff })} />
        {vehicle.mixed ? <TextArea label="Selected vehicles" span="full" value={vehicle.model ?? ""} rows={2} readOnly
          hint="Change the vehicle types and quantities in the Itinerary under Transport." /> : <>
          <TextField label="Requested vehicle model or class" span="full" value={vehicle.model ?? ""} disabled={disabled}
            placeholder="e.g. Toyota Innova Crysta" maxLength={120} required={vehicle.exactModel}
            error={attempted && vehicle.exactModel && !vehicle.model?.trim() ? "Enter the required vehicle model." : undefined}
            onValueChange={(model) => updateVehicle({ model })} />
          <Quantity label="Vehicle count" value={vehicle.count} disabled={disabled} whole min={1} required attempted={attempted} compactFields={compactFields}
            onChange={(count) => updateVehicle({ count })} />
          <Quantity label="Passenger seats per vehicle" value={vehicle.seatsPerVehicle} disabled={disabled} whole min={1} attempted={attempted} compactFields={compactFields}
            hint="Exclude the driver. A 7-seat Innova has 6 passenger seats with a driver."
            onChange={(value) => optionalNumber("seatsPerVehicle", value)} />
          <Quantity label="Luggage capacity per vehicle" value={vehicle.bagsPerVehicle} disabled={disabled} whole attempted={attempted} compactFields={compactFields}
            onChange={(value) => optionalNumber("bagsPerVehicle", value)} />
        </>}
      </>}
      <Quantity label="Checked bags for the group" value={vehicle.checkedBags} disabled={disabled} whole attempted={attempted} compactFields={compactFields}
        onChange={(value) => optionalNumber("checkedBags", value)} />
      <Quantity label="Hand bags for the group" value={vehicle.handBags} disabled={disabled} whole attempted={attempted} compactFields={compactFields}
        onChange={(value) => optionalNumber("handBags", value)} />
    </FormGrid>
    {!vehicle.mixed && (!quoteOnly || vehicle.model) && <Checkbox label="Require this exact model" checked={vehicle.exactModel} disabled={disabled}
      onCheckedChange={(exactModel) => updateVehicle({ exactModel: exactModel === true })} />}
  </Stack>;
}

export function TransportMethodField({ quote, onChange, disabled, compactFields }: Settings) {
  const className = compactFields ? "costing-service-billing-method" : undefined;
  if (quote.vehicle.mixed) return <TextField className={className} label="Billing method" value="All-in total" readOnly />;
  return <SelectField className={className} label="Billing method" value={quote.pricing.kind} disabled={disabled}
    options={[...transportPriceMethods]}
    onValueChange={(value) => {
      const kind = transportPriceMethods.find((method) => method.value === value)?.value;
      if (kind) onChange({ ...quote, pricing: emptyTransportPricing(kind) });
    }} />;
}

type PricingProps = Settings & { currency: string; condensed?: boolean };
type NonTotal = Exclude<TransportPricing, { kind: "total" }>;
type NumberFields = { [K in NonTotal["kind"]]: keyof Omit<Extract<NonTotal, { kind: K }>, "kind"> }[NonTotal["kind"]];

export function TransportPricingFields({ quote, onChange, disabled, attempted, currency, compactFields, condensed }: PricingProps) {
  const { pricing } = quote;
  if (pricing.kind === "total") return null;
  const update = (field: NumberFields, value: number | undefined) => onChange({
    ...quote, pricing: { ...pricing, [field]: value },
  });
  const quantity = (label: string, key: NumberFields, value: number | undefined, options: { required?: boolean; whole?: boolean; min?: number; hint?: string } = {}) =>
    <Quantity label={label} value={value} onChange={(next) => update(key, options.required || Number.isFinite(next) ? next : undefined)}
      disabled={disabled} attempted={attempted} compactFields={compactFields} {...options} />;
  const money = (label: string, key: NumberFields, value: number | undefined, required?: boolean) =>
    <SupplierAmountField className={compactFields ? "costing-room-amount-field" : undefined}
      label={label} currency={currency} value={value !== undefined && Number.isFinite(value) ? value : null}
      required={required} disabled={disabled}
      error={attempted && (required && (value === undefined || !Number.isFinite(value)) || value !== undefined && value < 0) ? "Enter a rate of zero or more." : undefined}
      onValueChange={(next) => update(key, next ?? (required ? NaN : undefined))} />;
  const daily = pricing.kind === "outstation" || pricing.kind === "daily";
  const needsExtraHours = pricing.kind === "local" && pricing.hours > pricing.includedHours;
  const needsExtraKm = pricing.kind === "local" ? pricing.km > pricing.includedKm
    : pricing.kind === "daily" && pricing.km > pricing.includedKm * pricing.days;
  const hireDays = daily && quantity("Hire days", "days", pricing.days, { required: true, whole: true, min: 1 });
  const distanceLimits = pricing.kind === "outstation" && <>
    {quantity(condensed ? "Minimum km per vehicle / day" : "Minimum km per vehicle per day", "minimumKm", pricing.minimumKm,
      condensed ? undefined : { hint: "Bill the greater of the trip minimum and the trip plus garage distance." })}
    {quantity(condensed ? "Garage or return km" : "Additional garage or return km per vehicle", "garageKm", pricing.garageKm)}
  </>;
  const extraHourRate = pricing.kind === "local" && money("Rate per extra hour", "extraHourRate", pricing.extraHourRate, needsExtraHours);
  const extraKmRate = (pricing.kind === "local" || pricing.kind === "daily")
    && money("Rate per extra kilometre", "extraKmRate", pricing.extraKmRate, needsExtraKm);
  const total = condensed ? calculateTransportCost(quote) : null;
  const rateLabel = pricing.kind === "fixed" ? "Fare per vehicle" : pricing.kind === "local" ? "Package rate per vehicle"
    : pricing.kind === "outstation" ? "Rate per kilometre" : "Rate per vehicle per day";
  const fields = <>
    {money(rateLabel, "rate", pricing.rate, true)}
    {!condensed && hireDays}
    {pricing.kind === "local" && <>
      {quantity("Included hours", "includedHours", pricing.includedHours, { required: true })}
      {quantity(condensed ? "Included km" : "Included kilometres", "includedKm", pricing.includedKm, { required: true })}
      {quantity(condensed ? "Trip hours" : "Expected hours", "hours", pricing.hours, { required: true })}
      {quantity(condensed ? "Trip km per vehicle" : "Expected kilometres per vehicle", "km", pricing.km, { required: true })}
    </>}
    {daily && quantity(condensed ? "Trip km per vehicle" : "Trip kilometres per vehicle", "km", pricing.km, { required: true })}
    {!condensed && distanceLimits}
    {pricing.kind === "daily" && quantity(condensed ? "Included km per vehicle / day" : "Included km per vehicle per day", "includedKm", pricing.includedKm,
      { required: true, hint: condensed ? undefined : "Included kilometres are pooled across the hire days." })}
    {(!condensed || needsExtraHours) && extraHourRate}
    {(!condensed || needsExtraKm) && extraKmRate}
  </>;
  return <Stack gap="3">
    {condensed ? <div className="costing-transport-rate-inputs">{fields}</div> : <FormGrid columns={2}>{fields}</FormGrid>}
    <details className="r-costing-disclosure" key={pricing.kind}>
      <summary>{condensed ? "Adjustments" : daily ? "Driver allowance and trip fees" : "Trip fees"}</summary>
      <FormGrid columns={2}>
        {condensed && hireDays}
        {condensed && distanceLimits}
        {condensed && !needsExtraHours && extraHourRate}
        {condensed && !needsExtraKm && extraKmRate}
        {daily && money(condensed ? "Driver allowance / vehicle / day" : "Driver allowance per vehicle per day", "driverAllowance", pricing.driverAllowance)}
        {money(condensed ? "Trip fees (group total)" : "Tolls, parking and other fees for the group", "fees", pricing.fees)}
      </FormGrid>
    </details>
    {condensed ? total !== null && <details className="r-costing-disclosure costing-transport-total">
      <summary>
        <span>Supplier total</span>
        <Money value={total} currency={currency} />
        <Icon name="chevron-down" size="sm" />
      </summary>
      <TransportCostBreakdown quote={quote} currency={currency} includeTotal={false} />
    </details> : <TransportCostBreakdown quote={quote} currency={currency} />}
  </Stack>;
}

export function TransportCostBreakdown({ quote, currency, includeTotal = true }: {
  quote: TransportQuote; currency: string; includeTotal?: boolean;
}) {
  const total = calculateTransportCost(quote);
  const lines = total !== null ? transportCostLines(quote) : null;
  if (!lines) return null;
  const fleet = `${quote.vehicle.count} ${quote.vehicle.count === 1 ? "vehicle" : "vehicles"}`;
  return <ItemList className="s-transport-cost-breakdown" role="group" aria-label="Transport charges" items={[
    ...lines.map(({ label, quantity, amountInCents }) => ({
      id: label, label,
      meta: label === "Billable kilometres" || label === "Extra kilometres" ? `${format.number(quantity)} km per vehicle · ${fleet}`
        : label === "Extra hours" ? `${format.number(quantity)} ${quantity === 1 ? "hour" : "hours"} per vehicle · ${fleet}`
        : label === "Daily hire" || label === "Driver allowance" ? `${quantity} ${quantity === 1 ? "day" : "days"} · ${fleet}`
        : label === "Trip fees" ? "Whole group" : fleet,
      value: <Money value={amountInCents / 100} currency={currency} />,
    })),
    ...(includeTotal ? [{ id: "total", label: "Calculated supplier cost", value: <Money value={total!} currency={currency} /> }] : []),
  ]} />;
}

export function transportQuoteError(quote: TransportQuote) {
  const vehicleError = transportVehicleError(quote.vehicle);
  if (vehicleError || quote.pricing.kind === "total") return vehicleError;
  if (quote.vehicle.mixed) return "Enter the all-in total for the selected vehicles.";
  return calculateTransportCost(quote) === null ? "Complete the billing method’s quantities and rates." : null;
}
