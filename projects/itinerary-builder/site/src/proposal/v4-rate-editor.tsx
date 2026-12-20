import { useState } from "react";
import {
  Button,
  Checkbox,
  DateField,
  DateText,
  FormGrid,
  Money,
  MultiSelect,
  Pagination,
  SelectField,
  TextField,
  TextLink,
} from "@paryatech/ui";
import type { ProposalOptions, RateCard } from "../supply";
import { QuoteLines } from "../vendors/QuoteLines";
import { QuoteTotals } from "../vendors/QuoteTotals";
import type { AssignedRoom, Traveller } from "./l-types";
import { cardLabel, v4RateBlockers, type V4RateQuote } from "./v4-rate-quotes";
import { useVariant } from "./variant";

const choices = (rows: readonly { id: string; name: string }[]) =>
  rows.map(({ id, name }) => ({ value: id, label: name }));
const strings = (rows: readonly string[]) => rows.map((value) => ({ value, label: value }));
const methods = {
  "fixed-transfer": "Fixed transfer",
  "local-package": "Local package",
  "outstation-km": "Outstation by kilometre",
  "daily-hire": "Daily hire",
};

function QuoteExtras({
  rows,
  selected,
  confirmed,
  onChange,
}: {
  rows: Array<{ id: string; name: string; required?: boolean; onRequest?: boolean }>;
  selected?: Record<string, number>;
  confirmed?: string[];
  onChange: (extras: Record<string, number>, confirmations: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const choices = rows.filter((row) => !row.required || row.onRequest);
  if (!choices.length) return null;
  return (
    <div className="v4-rate-extras">
      <Button variant="tertiary" size="sm" trailingIcon={open ? "chevron-up" : "chevron-down"}
        aria-expanded={open} onClick={() => setOpen(!open)}>Extras and supplier confirmations</Button>
      {open && <div>
        {choices.map((row) => {
          const added = !!selected?.[row.id];
          return (
            <div key={row.id}>
              {!row.required && (
                <Checkbox
                  label={"Add " + row.name}
                  checked={added}
                  onCheckedChange={(checked) => {
                    const { [row.id]: _removed, ...rest } = selected ?? {};
                    onChange(
                      checked ? { ...rest, [row.id]: 1 } : rest,
                      (confirmed ?? []).filter((id) => id !== row.id),
                    );
                  }}
                />
              )}
              {row.onRequest && (added || row.required) && (
                <Checkbox
                  label={"Supplier confirmed " + row.name}
                  checked={confirmed?.includes(row.id) ?? false}
                  onCheckedChange={(checked) => {
                    const rest = (confirmed ?? []).filter((id) => id !== row.id);
                    onChange(selected ?? {}, checked ? [...rest, row.id] : rest);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>}
    </div>
  );
}

export function V4RateEditor({
  rate,
  serviceType,
  card,
  options,
  setOptions,
  cards,
  travellers,
  rooms,
  onCard,
  updated,
  canUseCard,
  onRefresh,
  onUseCard,
  onManual,
  testHref,
  onTest,
  vendorName,
  fixHref,
  participants,
}: {
  rate: V4RateQuote;
  serviceType: string;
  card?: RateCard;
  options?: ProposalOptions;
  setOptions: (options: ProposalOptions) => void;
  cards: RateCard[];
  travellers: Traveller[];
  rooms: AssignedRoom[];
  onCard: (id: string) => void;
  updated: boolean;
  canUseCard: boolean;
  onRefresh: () => void;
  onUseCard: () => void;
  onManual: () => void;
  testHref?: string;
  onTest?: () => void;
  vendorName?: string;
  fixHref: (reason: string) => string | undefined;
  participants?: React.ReactNode;
}) {
  const isB = useVariant() === "B";
  const pin = rate.pin;
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showRooms, setShowRooms] = useState(false);
  const heading =
    rate.mode === "manual" ? "Manual price" : pin?.cardLabel || (card && cardLabel(card)) || "Rate card";
  return (
    <div className="v4-rate-editor">
      <div className="v4-rate-source">
        <strong>{testHref ? <TextLink href={testHref} onClick={onTest}>{heading}</TextLink> : heading}</strong>
        {vendorName && <small>{vendorName}</small>}
      </div>
      {rate.mode === "manual" ? (
        <>{participants}<div className="v4-rate-actions">
          <Button onClick={onManual}>Edit manual price in Costing</Button>
          {canUseCard && <Button onClick={onUseCard}>Use rate card</Button>}
        </div></>
      ) : showRooms && card?.kind === "stay" && pin?.request.kind === "stay" ? (
        <StayRateRooms rooms={rooms}
          options={options?.kind === "stay" ? options : undefined}
          roomTypes={choices(card.pricing.roomTypes)}
          onChange={(change) => setOptions({ ...(options?.kind === "stay" && options), kind: "stay", ...change })}
          onBack={() => setShowRooms(false)} />
      ) : showBreakdown && pin && !rate.blocker ? (
        <>
          <QuoteLines key={pin.inputs} result={pin.result} pageSize={3} />
          <div className="v4-rate-actions">
            <Button leadingIcon="arrow-left" onClick={() => setShowBreakdown(false)}>
              Back to rate options
            </Button>
          </div>
        </>
      ) : (
        <>
          {cards.length > 1 && (
            <SelectField
              label="Rate card"
              value={pin?.cardId ?? ""}
              options={cards.map((option) => ({
                value: option.id,
                label:
                  option.kind === "transport"
                    ? `${cardLabel(option)} · ${methods[option.pricing.method]}`
                    : cardLabel(option),
              }))}
              onValueChange={onCard}
            />
          )}
          {card && pin && !rate.blocker && (
            <RateOptions
              card={card}
              request={pin.request}
              options={options}
              travellers={travellers}
              showActivityParticipants={!isB}
              rooms={rooms}
              onShowRooms={() => setShowRooms(true)}
              onChange={setOptions}
            />
          )}
          {serviceType === "Visa" && (!pin || !!rate.blocker) && (
            <DateField
              label="Application date"
              value={options?.kind === "visa" ? (options.applicationDate ?? "") : ""}
              onValueChange={(applicationDate) =>
                setOptions({
                  ...(options?.kind === "visa" && options),
                  kind: "visa",
                  applicationDate: applicationDate || undefined,
                })
              }
            />
          )}
          {v4RateBlockers(rate).length > 0 && (
            <ul className="v4-rate-blockers" role="alert">
              {v4RateBlockers(rate).map((message) => {
                const href = fixHref(message);
                return <li key={message}>{href ? <TextLink href={href}>{message}</TextLink> : message}</li>;
              })}
            </ul>
          )}
          {participants}
          {pin && !rate.blocker && (
            <QuoteTotals result={pin.result} markupPercent={card?.markupPercent} compact />
          )}
          <div className="v4-rate-actions">
            {testHref && <Button variant="secondary" size="sm" onClick={() => { onTest?.(); location.assign(testHref); }}>Test price</Button>}
            {!!pin?.result.lines.length && !rate.blocker && (
              <Button variant="secondary" size="sm" onClick={() => setShowBreakdown(true)}>Rate breakdown</Button>
            )}
            {updated && (
              <Button variant="secondary" size="sm" leadingIcon="refresh" onClick={onRefresh}>
                Refresh price
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onManual}>Enter manual price in Costing</Button>
          </div>
        </>
      )}
    </div>
  );
}

function StayRateRooms({ rooms, options, roomTypes, onChange, onBack }: {
  rooms: AssignedRoom[];
  options?: Extract<ProposalOptions, { kind: "stay" }>;
  roomTypes: { value: string; label: string }[];
  onChange: (change: Partial<Extract<ProposalOptions, { kind: "stay" }>>) => void;
  onBack: () => void;
}) {
  const [page, setPage] = useState(1);
  const choices = rooms.map(({ id }, index) => ({ value: id, label: `Room ${index + 1}` }));
  const selected = options?.roomIds ?? choices.map(({ value }) => value);
  const selectedChoices = choices.filter(({ value }) => selected.includes(value));
  const perPage = 4;
  const pages = Math.max(1, Math.ceil(selectedChoices.length / perPage));
  const index = Math.min(page, pages);
  return <>
    <MultiSelect label="Rooms in this stay" value={selected} options={choices} onValueChange={(roomIds) => {
      if (!roomIds.length) return;
      onChange({ roomIds: roomIds.length === rooms.length ? undefined : roomIds });
      setPage(1);
    }} />
    <FormGrid columns={2}>
      {selectedChoices.slice((index - 1) * perPage, index * perPage).map(({ value: id, label }) => (
        <SelectField key={id} label={`${label} type`} value={options?.roomTypesById?.[id] ?? "default"}
          options={[{ value: "default", label: "Use stay room type" }, ...roomTypes]}
          onValueChange={(roomTypeId) => {
            const { [id]: previous, ...rest } = options?.roomTypesById ?? {};
            onChange({ roomTypesById: roomTypeId === "default" ? rest : { ...rest, [id]: roomTypeId } });
          }} />
      ))}
    </FormGrid>
    <div className="v4-rate-actions">
      <Button size="sm" leadingIcon="arrow-left" onClick={onBack}>Back to rate options</Button>
      {pages > 1 && <Pagination page={index} pageCount={pages} onPageChange={setPage} />}
    </div>
  </>;
}

function RateOptions({
  card,
  request,
  options,
  travellers,
  showActivityParticipants,
  rooms,
  onShowRooms,
  onChange,
}: {
  card: RateCard;
  request: NonNullable<V4RateQuote["pin"]>["request"];
  options?: ProposalOptions;
  travellers: Traveller[];
  showActivityParticipants: boolean;
  rooms: AssignedRoom[];
  onShowRooms: () => void;
  onChange: (options: ProposalOptions) => void;
}) {
  if (card.kind === "stay" && request.kind === "stay") {
    const patch = (change: Partial<Extract<ProposalOptions, { kind: "stay" }>>) =>
      onChange({
        ...(options?.kind === "stay" && options),
        kind: "stay",
        ...change,
      });
    return (
      <>
        <div className="v4-stay-rate-options">
          <SelectField
            label="Room type"
            value={request.roomTypeId}
            options={choices(card.pricing.roomTypes)}
            onValueChange={(roomTypeId) => patch({ roomTypeId })}
          />
          <SelectField
            label="Meal plan"
            value={request.mealPlanId}
            options={choices(card.pricing.mealPlans)}
            onValueChange={(mealPlanId) => patch({ mealPlanId })}
          />
          <TextField
            label="Nights"
            type="number"
            min={1}
            value={request.nights}
            onChange={(event) => patch({ nights: Number(event.target.value) })}
          />
        </div>
        <QuoteExtras
          rows={card.pricing.supplements}
          selected={request.extras}
          confirmed={request.confirmedExtras}
          onChange={(extras, confirmedExtras) => patch({ extras, confirmedExtras })}
        />
        {rooms.length > 1 && (
          <div><Button variant="tertiary" size="sm" trailingIcon="chevron-right"
            onClick={onShowRooms}>Rooms at this property</Button></div>
        )}
      </>
    );
  }
  if (card.kind === "transport" && request.kind === "transport") {
    const { pricing } = card;
    const patch = (change: Partial<Extract<ProposalOptions, { kind: "transport" }>>) =>
      onChange({
        ...(options?.kind === "transport" && options),
        kind: "transport",
        ...change,
      });
    return (
      <FormGrid>
        <SelectField
          label="Vehicle"
          value={request.vehicleId}
          options={choices(pricing.vehicles)}
          onValueChange={(vehicleId) => patch({ vehicleId })}
        />
        <SelectField
          label="Pricing method"
          value={pricing.method}
          options={[{ value: pricing.method, label: methods[pricing.method] }]}
          disabled
        />
        {pricing.method === "fixed-transfer" && (
          <SelectField
            label="Route"
            value={request.routeId ?? ""}
            options={pricing.routes.map(({ id, from, to }) => ({
              value: id,
              label: `${from} → ${to}`,
            }))}
            onValueChange={(routeId) => {
              const route = pricing.routes.find(({ id }) => id === routeId);
              patch({ routeId, from: route?.from, to: route?.to });
            }}
          />
        )}
        {pricing.method === "local-package" && (
          <SelectField
            label="Package"
            value={request.packageId ?? ""}
            options={choices(pricing.packages)}
            onValueChange={(packageId) => patch({ packageId })}
          />
        )}
        <TextField
          label="Vehicles"
          type="number"
          min={1}
          value={request.vehicles ?? 1}
          onChange={(event) => patch({ vehicles: Number(event.target.value) })}
        />
        <TextField
          label="Luggage pieces"
          type="number"
          min={0}
          value={request.bags ?? 0}
          onValueChange={(value) => patch({ bags: Number(value) })}
        />
        <TextField
          label="Guide seats"
          type="number"
          min={0}
          value={request.guideSeats ?? 0}
          onValueChange={(value) => patch({ guideSeats: Number(value) })}
        />
        {pricing.charges.some((charge) => charge.trigger?.kind === "waiting-over") && (
          <TextField
            label="Waiting minutes"
            type="number"
            min={0}
            value={request.waitingMinutes ?? 0}
            onValueChange={(value) => patch({ waitingMinutes: Number(value) })}
          />
        )}
        {(pricing.method === "outstation-km" || pricing.method === "daily-hire") && (
          <TextField
            label="Billable days"
            type="number"
            min={1}
            value={request.billableDays ?? ""}
            onValueChange={(value) => patch({ billableDays: value === "" ? undefined : Number(value) })}
          />
        )}
        {pricing.method !== "fixed-transfer" &&
          (pricing.method !== "daily-hire" || !pricing.plannedUsageIncluded) && (
            <>
              <TextField
                label="Planned kilometres"
                type="number"
                min={0}
                value={request.km ?? ""}
                onChange={(event) =>
                  patch({
                    km: event.target.value === "" ? undefined : Number(event.target.value),
                  })
                }
              />
              {pricing.method !== "outstation-km" && (
                <TextField
                  label="Planned duty hours"
                  type="number"
                  min={0}
                  value={request.hours ?? ""}
                  onChange={(event) =>
                    patch({
                      hours: event.target.value === "" ? undefined : Number(event.target.value),
                    })
                  }
                />
              )}
            </>
          )}
        {pricing.charges
          .filter((charge) => charge.treatment === "actual" && charge.paidBy !== "customer")
          .map((charge) => (
            <TextField
              key={charge.id}
              type="number"
              min={0}
              step={1}
              suffix={card.currency}
              label={charge.name + " (actual cost)"}
              value={request.actualCharges?.[charge.id] ?? ""}
              onValueChange={(value) =>
                patch({
                  actualCharges: {
                    ...request.actualCharges,
                    [charge.id]: value === "" ? null : Number(value),
                  },
                })
              }
            />
          ))}
      </FormGrid>
    );
  }
  if (card.kind === "activity" && request.kind === "activity") {
    const option = card.pricing.options.find(({ id }) => id === request.optionId);
    const pricingMethods = [...new Set(option?.rates.map(({ method }) => method) ?? [])];
    const units = option?.rates.filter((rate) => rate.method === "unit") ?? [];
    const unit = units.find(({ id }) => id === request.rateId) ?? (units.length === 1 ? units[0] : undefined);
    const patch = (change: Partial<Extract<ProposalOptions, { kind: "activity" }>>) =>
      onChange({
        ...(options?.kind === "activity" && options),
        kind: "activity",
        ...change,
      });
    return (
      <>
        <FormGrid>
          <SelectField
            label="Activity option"
            value={request.optionId}
            options={choices(card.pricing.options)}
            onValueChange={(optionId) =>
              patch({
                optionId,
                method: undefined,
                rateId: undefined,
                units: undefined,
                duration: undefined,
                extras: undefined,
                confirmedOptions: undefined,
              })
            }
          />
          {pricingMethods.length > 1 && (
            <SelectField
              label="Pricing method"
              value={request.method ?? ""}
              options={pricingMethods.map((value) => ({ value, label: "Per " + value }))}
              onValueChange={(value) =>
                patch({
                  method: pricingMethods.find((method) => value === method),
                  rateId: undefined,
                  units: undefined,
                  duration: undefined,
                })
              }
            />
          )}
          {(request.method ?? (pricingMethods.length === 1 ? pricingMethods[0] : undefined)) === "unit" && (
            <>
              {units.length > 1 && (
                <SelectField
                  label="Activity unit"
                  value={request.rateId ?? ""}
                  options={units.map(({ id, unit, basis }) => ({ value: id, label: unit + " per " + basis }))}
                  onValueChange={(rateId) => patch({ rateId, duration: undefined })}
                />
              )}
              <TextField
                label="Units"
                type="number"
                min={1}
                value={request.units ?? 1}
                onValueChange={(value) => patch({ units: Number(value) })}
              />
              {unit && unit.basis !== "session" && (
                <TextField
                  label={unit.basis === "hour" ? "Hours per unit" : "Days per unit"}
                  type="number"
                  min={1}
                  value={request.duration ?? 1}
                  onValueChange={(value) => patch({ duration: Number(value) })}
                />
              )}
            </>
          )}
          {showActivityParticipants && travellers.length > 0 && (
            <MultiSelect
              label="Travellers on this activity"
              options={choices(travellers)}
              value={request.participantIds ?? []}
              onValueChange={(ids) =>
                patch({
                  participantIds: ids.length === travellers.length ? undefined : ids,
                })
              }
            />
          )}
        </FormGrid>
        <QuoteExtras
          rows={option?.extras ?? []}
          selected={request.extras}
          confirmed={request.confirmedOptions}
          onChange={(extras, confirmedOptions) => patch({ extras, confirmedOptions })}
        />
      </>
    );
  }
  if (card.kind === "visa" && request.kind === "visa") {
    const product = card.pricing.products.find(({ id }) => id === request.productId);
    const patch = (change: Partial<Extract<ProposalOptions, { kind: "visa" }>>) =>
      onChange({
        ...(options?.kind === "visa" && options),
        kind: "visa",
        ...change,
      });
    return (
      <FormGrid>
        <DateField
          label="Application date"
          value={request.applicationDate ?? request.date}
          onValueChange={(applicationDate) => patch({ applicationDate: applicationDate || undefined })}
        />
        <SelectField
          label="Visa product"
          value={request.productId}
          options={choices(card.pricing.products)}
          onValueChange={(productId) =>
            patch({
              productId,
              processing: undefined,
              nationality: undefined,
              applicationCountry: undefined,
              expressConfirmed: false,
            })
          }
        />
        <SelectField
          label="Processing"
          value={request.processing ?? product?.processing}
          options={[
            { value: "standard", label: "Standard" },
            { value: "express", label: "Express" },
          ]}
          onValueChange={(processing) =>
            patch({
              processing: processing === "express" ? "express" : "standard",
              expressConfirmed: false,
            })
          }
        />
        {!!product?.nationalities?.length && (
          <SelectField
            label="Passport nationality"
            value={request.nationality ?? ""}
            options={strings(product.nationalities)}
            onValueChange={(nationality) => patch({ nationality })}
          />
        )}
        {!!product?.applicationCountries?.length && (
          <SelectField
            label="Application country"
            value={request.applicationCountry ?? ""}
            options={strings(product.applicationCountries)}
            onValueChange={(applicationCountry) => patch({ applicationCountry })}
          />
        )}
        {request.processing === "express" &&
          product?.periods.some((period) => period.expressSupplement?.onRequest) && (
            <Checkbox
              label="Supplier confirmed express processing"
              checked={request.expressConfirmed ?? false}
              onCheckedChange={(expressConfirmed) => patch({ expressConfirmed })}
            />
          )}
      </FormGrid>
    );
  }
  return null;
}
