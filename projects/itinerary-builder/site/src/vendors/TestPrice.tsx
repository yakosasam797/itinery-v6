import { useState, type MouseEvent, type ReactNode } from "react";
import {
  Button,
  Checkbox,
  ChoiceChips,
  DateField,
  FormGrid,
  Icon,
  ItemList,
  Money,
  Panel,
  PaxSelector,
  RecordOverviewLayout,
  SegmentedControl,
  SelectField,
  Switch,
  TextField,
  TextLink,
  TimeField,
  type PaxValue,
} from "@paryatech/ui";
import { quoteService, type Party, type QuoteRequest, type QuoteResult, type RateCard } from "../supply";
import { priceFixTarget, type FixTarget } from "./price-fix";
import { QuoteLines } from "./QuoteLines";
import { QuoteTotals } from "./QuoteTotals";
import { today, transportMethods, type EditorCard } from "./model";
import { NumberField, itemOptions } from "./supplier-fields";

type State = {
  date: string;
  guests: PaxValue;
  nights: number;
  rooms: number;
  room: string;
  meal: string;
  vehicle: string;
  vehicles: number;
  passengers: number;
  bags: number;
  route: string;
  package: string;
  pickup: string;
  days: number;
  km: number;
  hours: number;
  option: string;
  method: string;
  rate: string;
  units: number;
  extras: string[];
  product: string;
  applicants: number;
  express: boolean;
  nationality: string;
  country: string;
  guideSeats: number;
  waitingMinutes: number;
  duration: number;
  childApplicants: number;
  infantApplicants: number;
  useDaily: boolean;
  enterUsage: boolean;
  daily: Record<number, { km: number; hours: number }>;
  actualCharges: Record<string, number | null>;
  confirmations: string[];
};

function defaults(card: RateCard, request?: QuoteRequest): State {
  const { pricing } = card;
  const date = today();
  const pkg =
    pricing.kind === "transport" && pricing.method === "local-package" ? pricing.packages[0] : undefined;
  const visa = pricing.kind === "visa" ? pricing.products[0] : undefined;
  const option = pricing.kind === "activity" ? pricing.options[0] : undefined;
  const initial: State = {
    date: date >= card.validFrom && date <= card.validTo ? date : card.validFrom,
    guests: { adults: 2, children: 0, infants: 0, childAges: [], extraBeds: 0 },
    nights: 1,
    rooms: 1,
    room: pricing.kind === "stay" ? (pricing.roomTypes[0]?.id ?? "") : "",
    meal: pricing.kind === "stay" ? (pricing.mealPlans[0]?.id ?? "") : "",
    vehicle: pricing.kind === "transport" ? (pricing.vehicles[0]?.id ?? "") : "",
    vehicles: 1,
    passengers: 2,
    bags: 0,
    route:
      pricing.kind === "transport" && pricing.method === "fixed-transfer"
        ? (pricing.routes[0]?.id ?? "")
        : "",
    package: pkg?.id ?? "",
    pickup: "09:00",
    days: 1,
    km: pkg?.km ?? 80,
    hours: pkg?.hours ?? 8,
    option: option?.id ?? "",
    method: option?.rates[0]?.method ?? "",
    rate: option?.rates[0]?.id ?? "",
    units: 1,
    extras: [],
    product: visa?.id ?? "",
    applicants: 2,
    express: false,
    nationality: visa?.nationalities?.[0] ?? "India",
    country: visa?.applicationCountries?.[0] ?? "India",
    guideSeats: 0,
    waitingMinutes: 0,
    duration: 1,
    childApplicants: 0,
    infantApplicants: 0,
    useDaily: false,
    enterUsage: false,
    daily: {},
    actualCharges: {},
    confirmations: [],
  };
  if (!request || request.kind !== pricing.kind) return initial;
  const base = { ...initial, date: request.date };
  if (request.kind === "transport")
    return {
      ...base, vehicle: request.vehicleId || base.vehicle, vehicles: request.vehicles ?? base.vehicles,
      passengers: request.passengers, bags: request.bags ?? base.bags, route: request.routeId ?? base.route,
      package: request.packageId ?? base.package, pickup: request.pickupTime ?? base.pickup,
      days: request.billableDays ?? request.dailyUsage?.length ?? base.days,
      km: request.km ?? base.km, hours: request.hours ?? base.hours,
      guideSeats: request.guideSeats ?? 0,
      waitingMinutes: request.waitingMinutes ?? 0,
      enterUsage: request.km !== undefined || request.hours !== undefined || !!request.dailyUsage,
      useDaily: !!request.dailyUsage,
      daily: Object.fromEntries((request.dailyUsage ?? []).map(({ km, hours }, index) => [index, { km, hours: hours ?? 0 }])),
      actualCharges: request.actualCharges ?? {},
    };
  const { adults, children, infants } = request.party;
  const guests = {
    adults, children: children.length, infants,
    childAges: children.map(({ age }) => age),
    extraBeds: children.filter(({ bed }) => bed === "extra-bed").length,
  };
  if (request.kind === "stay")
    return {
      ...base, guests, nights: request.nights, rooms: request.rooms, room: request.roomTypeId, meal: request.mealPlanId,
      extras: Object.keys(request.extras ?? {}), confirmations: request.confirmedExtras ?? [],
    };
  if (request.kind === "activity") {
    const rate = pricing.kind === "activity" && pricing.options.find(({ id }) => id === request.optionId)?.rates[0];
    return {
      ...base, guests, option: request.optionId, units: request.units ?? base.units,
      method: request.method ?? (rate ? rate.method : base.method), rate: request.rateId ?? (rate ? rate.id : base.rate),
      extras: Object.keys(request.extras ?? {}), duration: request.duration ?? 1, confirmations: request.confirmedOptions ?? [],
    };
  }
  return {
    ...base, date: request.applicationDate ?? base.date, product: request.productId,
    applicants: adults, childApplicants: children.length, infantApplicants: infants,
    express: request.processing === "express", nationality: request.nationality ?? base.nationality,
    country: request.applicationCountry ?? base.country,
  };
}

function requestFor(card: RateCard, state: State, initial: State, seed?: QuoteRequest): QuoteRequest {
  if (seed?.kind === card.kind && state === initial) return seed;
  const base = { date: state.date, currency: card.currency };
  const party: Party = {
    adults: state.guests.adults,
    infants: state.guests.infants,
    children: Array.from({ length: state.guests.children }, (_, index) => ({
      age: state.guests.childAges[index] ?? null,
      bed: index < (state.guests.extraBeds ?? 0) ? "extra-bed" : "no-bed",
    })),
  };
  const { pricing } = card;
  switch (pricing.kind) {
    case "stay":
      return {
        ...base,
        kind: "stay",
        roomTypeId: state.room,
        mealPlanId: state.meal,
        extras: Object.fromEntries(state.extras.map((id) => [id, seed?.kind === "stay" ? seed.extras?.[id] ?? 1 : 1])),
        confirmedExtras: state.confirmations,
        nights: state.nights,
        rooms: state.rooms,
        party: seed?.kind === "stay" && state.guests === initial.guests ? seed.party : party,
        roomAllocations: seed?.kind === "stay" && state.guests === initial.guests && state.rooms === initial.rooms
          ? seed.roomAllocations?.map((room) => ({
              ...room,
              ...(state.room !== initial.room ? { roomTypeId: state.room } : {}),
              ...(state.meal !== initial.meal ? { mealPlanId: state.meal } : {}),
            }))
          : undefined,
      };
    case "transport": {
      const multiDay = pricing.method === "daily-hire" || pricing.method === "outstation-km";
      const dailyUsage = multiDay && state.useDaily
        ? Array.from({ length: state.days }, (_, index) => state.daily[index] ?? { km: 0, hours: 0 })
        : undefined;
      const usesTotals = pricing.method !== "fixed-transfer" &&
        (pricing.method !== "daily-hire" || !pricing.plannedUsageIncluded || state.enterUsage);
      return {
        ...(seed?.kind === "transport" && { dropTime: seed.dropTime }),
        ...base,
        kind: "transport",
        method: pricing.method,
        vehicleId: state.vehicle,
        vehicles: state.vehicles,
        passengers: state.passengers,
        bags: state.bags,
        routeId: state.route,
        packageId: state.package,
        pickupTime: state.pickup,
        billableDays: multiDay ? state.days : undefined,
        guideSeats: state.guideSeats,
        waitingMinutes: state.waitingMinutes,
        actualCharges: state.actualCharges,
        dailyUsage,
        km: dailyUsage ? dailyUsage.reduce((total, day) => total + day.km, 0) : usesTotals ? state.km : undefined,
        hours: dailyUsage ? dailyUsage.reduce((total, day) => total + day.hours, 0) : usesTotals ? state.hours : undefined,
      };
    }
    case "activity": {
      const rate = pricing.options
        .find((option) => option.id === state.option)
        ?.rates.find((rate) => rate.id === state.rate);
      return {
        ...base,
        kind: "activity",
        optionId: state.option,
        party,
        units: state.units,
        duration: state.duration,
        method:
          state.method === "person" || state.method === "group" || state.method === "unit"
            ? state.method
            : undefined,
        rateId: rate?.method === "unit" ? rate.id : undefined,
        extras: Object.fromEntries(state.extras.map((id) => [id, seed?.kind === "activity" ? seed.extras?.[id] ?? 1 : 1])),
        confirmedOptions: state.confirmations,
      };
    }
    case "visa":
      return {
        ...base,
        kind: "visa",
        productId: state.product,
        processing: state.express ? "express" : undefined,
        nationality: state.nationality,
        applicationCountry: state.country,
        party: {
          adults: state.applicants,
          children: Array.from({ length: state.childApplicants }, (_, index) => ({
            age: seed?.kind === "visa" ? seed.party.children[index]?.age ?? null : null,
          })),
          infants: state.infantApplicants,
        },
      };
  }
}

type FixLink = { href: string; activate: () => void };

function followFix(event: MouseEvent<HTMLElement>, link: FixLink) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  link.activate();
}

function Breakdown({
  card,
  result,
  request,
  fixLink,
  successor,
  occupancyActions,
}: {
  card: EditorCard;
  result: QuoteResult;
  request: QuoteRequest;
  fixLink: (target: FixTarget) => FixLink;
  successor?: FixLink;
  occupancyActions?: ReactNode;
}) {
  const blocked = result.total == null || result.sellEstimate == null;
  return (
    <Panel title="Price breakdown" padding="none">
      <QuoteLines result={result} />
      <QuoteTotals result={result} markupPercent={card.markupPercent} />
      {blocked && (
        <div className="vendors-receipt-alert" role="alert" id="vendor-price-total" tabIndex={-1}>
          <strong><Icon name="alert-triangle" /> Can't price this yet</strong>
          <ItemList items={result.blockers.map((reason) => {
            const target = priceFixTarget(reason, card, request, result);
            const outsideValidity = /outside|covers .* only/i.test(reason);
            const link = (outsideValidity && successor) || (
              target.tab === "test"
                ? { href: "#test-price-inputs", activate: () => document.getElementById("test-price-inputs")?.focus() }
                : fixLink(target)
            );
            return {
              id: reason,
              label: (
                <TextLink href={link.href} onClick={(event) => followFix(event, link)}>
                  {reason}
                </TextLink>
              ),
              meta: result.roomingIssues?.some(({ message, suggestedRooms }) => message === reason && suggestedRooms !== undefined)
                ? occupancyActions
                : outsideValidity && successor ? "Open next year’s card" : undefined,
            };
          })} />
          {!result.blockers.length && <p>Supplier confirmation is needed for this quote.</p>}
        </div>
      )}
    </Panel>
  );
}

export function TestPrice({
  card,
  seedRequest,
  fixLink,
  successor,
  siblingCards,
  openTransportCard,
  review,
}: {
  card: EditorCard;
  seedRequest?: QuoteRequest;
  fixLink: (target: FixTarget) => FixLink;
  successor?: FixLink;
  siblingCards: RateCard[];
  openTransportCard: (id: string) => void;
  review?: (result: QuoteResult) => ReactNode;
}) {
  const [initial] = useState(() => defaults(card, seedRequest));
  const [state, setState] = useState(initial);
  const put = <K extends keyof State>(key: K, value: State[K]) =>
    setState((before) => ({ ...before, [key]: value }));
  const { pricing } = card;
  const request = requestFor(card, state, initial, seedRequest);
  const result = quoteService(card, request);
  const neededRooms = result.roomingIssues?.find(({ suggestedRooms }) => suggestedRooms !== undefined)?.suggestedRooms ?? 0;
  const largerRoom = pricing.kind === "stay" && request.kind === "stay" && neededRooms > state.rooms ? pricing.roomTypes.find((candidate) =>
    candidate.id !== state.room &&
    !quoteService(card, { ...request, roomTypeId: candidate.id, roomAllocations: undefined })
      .roomingIssues?.length) : undefined;
  if (pricing.kind === "stay" && (state.guests.extraBeds ?? 0) > state.guests.children) {
    result.blockers.push("Choose no more than one extra bed per child.");
    if (result.status !== "unavailable") result.status = "incomplete";
    result.total = null;
    result.sellEstimate = null;
  }
  const option =
    pricing.kind === "activity" ? pricing.options.find(({ id }) => id === state.option) : undefined;
  const methods = [...new Set(option?.rates.map(({ method }) => method) ?? [])];
  const unit = option?.rates.find(({ id }) => id === state.rate);
  const visa = pricing.kind === "visa" ? pricing.products.find(({ id }) => id === state.product) : undefined;
  const extras = pricing.kind === "stay" ? pricing.supplements : option?.extras ?? [];
  const confirms = extras.filter((row) => row.onRequest && (row.required || state.extras.includes(row.id)));
  const multiDay = pricing.kind === "transport" &&
    (pricing.method === "outstation-km" || pricing.method === "daily-hire");
  const usesTotals = pricing.kind === "transport" && pricing.method !== "fixed-transfer" &&
    (pricing.method !== "daily-hire" || !pricing.plannedUsageIncluded || state.enterUsage);
  const transport =
    pricing.kind === "transport"
      ? [
          ...new Map(
            [card, ...siblingCards].flatMap((peer) =>
              peer.yearLabel === card.yearLabel && peer.pricing.kind === "transport"
                ? [
                    [
                      peer.pricing.method,
                      { value: peer.id, label: transportMethods[peer.pricing.method] },
                    ] as const,
                  ]
                : [],
            ),
          ).values(),
        ]
      : [];
  const field = (
    label: string,
    key:
      | "nights"
      | "rooms"
      | "vehicles"
      | "passengers"
      | "bags"
      | "days"
      | "km"
      | "hours"
      | "units"
      | "applicants"
      | "guideSeats"
      | "waitingMinutes"
      | "duration"
      | "childApplicants"
      | "infantApplicants",
    min = 1,
    max = 99,
  ) => (
    <NumberField
      label={label}
      min={min}
      max={max}
      value={state[key]}
      onValueChange={(value) => put(key, value)}
    />
  );
  return (
    <>
      <RecordOverviewLayout
        main={
          <Panel
            id="test-price-inputs"
            tabIndex={-1}
            title={review ? "Customer request" : "Trip details"}
            actions={<Button onClick={() => setState(initial)}>Reset</Button>}
          >
            <FormGrid columns={2}>
              <DateField
                label={
                  pricing.kind === "stay" ? "Check-in" : pricing.kind === "visa" ? "Application date" : "Date"
                }
                value={state.date}
                onValueChange={(date) => put("date", date)}
              />
              {pricing.kind === "stay" && (
                <>
                  {field("Nights", "nights", 1, 30)}
                  <SelectField
                    label="Room type"
                    options={itemOptions(pricing.roomTypes)}
                    value={state.room}
                    onValueChange={(id) => put("room", id)}
                  />
                  <SelectField
                    label="Meal plan"
                    options={pricing.mealPlans.map((plan) => ({
                      value: plan.id,
                      label: plan.id + " · " + plan.name,
                    }))}
                    value={state.meal}
                    onValueChange={(id) => put("meal", id)}
                  />
                  {field("Rooms", "rooms")}
                  <PaxSelector
                    label="Guests"
                    hint="Travellers aged 12 or older count as adults."
                    value={state.guests}
                    fields={["children", "childAges", "infants", "extraBeds"]}
                    onValueChange={(guests) => put("guests", guests)}
                  />
                  {request.kind === "stay" && !!request.roomAllocations?.length &&
                    <p className="vendors-full vendors-muted">Using the proposal’s saved room assignments.</p>}
                </>
              )}
              {pricing.kind === "transport" && (
                <>
                  {transport.length > 1 && <div className="vendors-full">
                    <SegmentedControl
                      aria-label="Pricing method"
                      options={transport}
                      value={card.id}
                      onValueChange={openTransportCard}
                    />
                  </div>}
                  <TimeField
                    label="Pickup time"
                    value={state.pickup}
                    onValueChange={(time) => put("pickup", time)}
                  />
                  <SelectField
                    label="Vehicle"
                    options={itemOptions(pricing.vehicles)}
                    value={state.vehicle}
                    onValueChange={(id) => put("vehicle", id)}
                  />
                  {pricing.method === "fixed-transfer" && (
                    <SelectField
                      label="Route"
                      options={pricing.routes.map((route) => ({
                        value: route.id,
                        label: route.from + " → " + route.to,
                      }))}
                      value={state.route}
                      onValueChange={(id) => put("route", id)}
                    />
                  )}
                  {pricing.method === "local-package" && (
                    <SelectField
                      label="Package"
                      options={itemOptions(pricing.packages)}
                      value={state.package}
                      onValueChange={(id) => {
                        const pkg = pricing.packages.find((row) => row.id === id);
                        if (pkg)
                          setState((before) => ({ ...before, package: id, km: pkg.km, hours: pkg.hours }));
                      }}
                    />
                  )}
                  {field("Vehicles", "vehicles")}
                  {field("Passengers", "passengers")}
                  {field("Bags", "bags", 0)}
                  {field("Guide seats", "guideSeats", 0)}
                  {pricing.charges.some((charge) => charge.trigger?.kind === "waiting-over") &&
                    field("Waiting minutes", "waitingMinutes", 0, 1440)}
                  {multiDay && field("Billable days", "days", 1, 90)}
                  {pricing.method === "daily-hire" && pricing.plannedUsageIncluded && (
                    <Switch
                      label="Test actual usage"
                      checked={state.enterUsage}
                      onCheckedChange={(enterUsage) =>
                        setState((before) => ({ ...before, enterUsage, useDaily: enterUsage && before.useDaily }))
                      }
                    />
                  )}
                  {multiDay && usesTotals && (
                    <Switch label="Enter usage for each day" checked={state.useDaily} onCheckedChange={(value) => put("useDaily", value)} />
                  )}
                  {usesTotals && !state.useDaily && (
                    <>
                      {field("Planned km", "km", 0, 9999)}
                      {field("Planned hours", "hours", 0, 240)}
                    </>
                  )}
                  {multiDay && state.useDaily && (
                    <div className="vendors-full vendors-stack">
                      {Array.from({ length: state.days }, (_, day) => (
                        <FormGrid key={day} columns={2}>
                          {(["km", "hours"] as const).map((key) => (
                            <NumberField key={key} label={"Day " + (day + 1) + " " + key}
                              value={state.daily[day]?.[key] ?? 0} max={key === "hours" ? 24 : 9999}
                              onValueChange={(value) => setState((before) => ({
                                ...before,
                                daily: { ...before.daily, [day]: { ...(before.daily[day] ?? { km: 0, hours: 0 }), [key]: value } },
                              }))}
                            />
                          ))}
                        </FormGrid>
                      ))}
                    </div>
                  )}
                  {pricing.charges.filter((charge) => charge.treatment === "actual" && charge.paidBy !== "customer").map((charge) => (
                    <TextField key={charge.id} label={charge.name + " (actual cost)"} type="number" min={0} step={1}
                      suffix={card.currency} value={state.actualCharges[charge.id] ?? ""}
                      onValueChange={(value) => setState((before) => ({
                        ...before,
                        actualCharges: { ...before.actualCharges, [charge.id]: value === "" ? null : Number(value) },
                      }))}
                    />
                  ))}
                </>
              )}
              {pricing.kind === "activity" && (
                <>
                  <SelectField
                    label="Option"
                    options={itemOptions(pricing.options)}
                    value={state.option}
                    onValueChange={(id) => {
                      const first = pricing.options.find((item) => item.id === id)?.rates[0];
                      setState((before) => ({
                        ...before,
                        option: id,
                        method: first?.method ?? "",
                        rate: first?.id ?? "",
                        extras: [],
                        confirmations: [],
                      }));
                    }}
                  />
                  {methods.length > 1 && (
                    <SelectField
                      label="Pricing method"
                      options={methods.map((method) => ({ value: method, label: "Per " + method }))}
                      value={state.method}
                      onValueChange={(method) =>
                        setState((before) => ({
                          ...before,
                          method,
                          rate: option?.rates.find((rate) => rate.method === method)?.id ?? "",
                        }))
                      }
                    />
                  )}
                  {state.method === "person" ? (
                    <PaxSelector
                      label="Participants"
                      value={state.guests}
                      onValueChange={(guests) => put("guests", guests)}
                    />
                  ) : (
                    <NumberField
                      label="Group size"
                      min={1}
                      max={99}
                      value={state.guests.adults}
                      onValueChange={(adults) =>
                        put("guests", { adults, children: 0, infants: 0, childAges: [] })
                      }
                    />
                  )}
                  {state.method === "unit" && (
                    <>
                      {field("Units", "units")}
                      {unit?.method === "unit" && unit.basis !== "session" &&
                        field(unit.basis === "hour" ? "Hours per unit" : "Days per unit", "duration")}
                      {(option?.rates.filter((rate) => rate.method === "unit").length ?? 0) > 1 && (
                        <SelectField
                          label="Unit"
                          options={
                            option?.rates.flatMap((rate) =>
                              rate.method === "unit" ? [{ value: rate.id, label: rate.unit }] : [],
                            ) ?? []
                          }
                          value={state.rate}
                          onValueChange={(id) => put("rate", id)}
                        />
                      )}
                    </>
                  )}
                </>
              )}
              {pricing.kind === "visa" && (
                <>
                  <SelectField
                    label="Product"
                    options={itemOptions(pricing.products)}
                    value={state.product}
                    onValueChange={(id) => {
                      const product = pricing.products.find((item) => item.id === id);
                      setState((before) => ({
                        ...before,
                        product: id,
                        express: false,
                        nationality: product?.nationalities?.[0] ?? "India",
                        country: product?.applicationCountries?.[0] ?? "India",
                      }));
                    }}
                  />
                  {field("Adult applicants", "applicants", 0)}
                  {field("Child applicants", "childApplicants", 0)}
                  {field("Infant applicants", "infantApplicants", 0)}
                  {visa?.nationalities && visa.nationalities.length > 1 && (
                    <SelectField
                      label="Passport nationality"
                      options={visa.nationalities.map((value) => ({ value, label: value }))}
                      value={state.nationality}
                      onValueChange={(value) => put("nationality", value)}
                    />
                  )}
                  {visa?.applicationCountries && visa.applicationCountries.length > 1 && (
                    <SelectField
                      label="Apply from"
                      options={visa.applicationCountries.map((value) => ({ value, label: value }))}
                      value={state.country}
                      onValueChange={(value) => put("country", value)}
                    />
                  )}
                  {visa?.periods.some((period) => period.expressSupplement) && (
                    <Switch
                      label="Express"
                      checked={state.express}
                      onCheckedChange={(value) => put("express", value)}
                    />
                  )}
                </>
              )}
              {extras.some((row) => !row.required) && (
                <div className="vendors-full">
                  <ChoiceChips aria-label="Optional extras"
                    options={extras.filter((row) => !row.required).map(({ id, name }) => ({ value: id, label: name }))}
                    value={state.extras}
                    onValueChange={(extras) => setState((before) => ({
                      ...before, extras,
                      confirmations: before.confirmations.filter((id) => !before.extras.includes(id) || extras.includes(id)),
                    }))}
                  />
                </div>
              )}
              {confirms.map((row) => (
                <Checkbox key={row.id} label={"Supplier confirmed " + row.name} checked={state.confirmations.includes(row.id)}
                  onCheckedChange={(checked) => put("confirmations", checked
                    ? [...state.confirmations, row.id] : state.confirmations.filter((id) => id !== row.id))}
                />
              ))}
            </FormGrid>
          </Panel>
        }
        rail={
          <div className="vendors-receipt">
            <Breakdown
              card={card}
              result={result}
              request={request}
              fixLink={fixLink}
              successor={successor}
              occupancyActions={<span className="vendors-inline-actions">
                {neededRooms > state.rooms && neededRooms <= state.guests.adults &&
                  <Button size="sm" variant="secondary" onClick={() => put("rooms", neededRooms)}>
                    {neededRooms === state.rooms + 1 ? "Add a room" : `Use ${neededRooms} rooms`}
                  </Button>}
                {largerRoom && <Button size="sm" variant="secondary" onClick={() => put("room", largerRoom.id)}>Choose {largerRoom.name}</Button>}
              </span>}
            />
            {result.warnings.length > 0 && (
              <ul className="vendors-receipt-notes vendors-muted">
                {result.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            )}
            {review && <Panel title="Check your expectation">{review(result)}</Panel>}
          </div>
        }
      />
      {/* DS-GAP: The record layout has no mobile-only receipt summary slot. */}
      <div className="vendors-test-summary">
        <Button
          fullWidth
          variant="brand"
          trailingIcon="arrow-down"
          onClick={() => document.getElementById("vendor-price-total")?.focus()}
        >
          {result.sellEstimate == null ? (
            "Can't price this yet"
          ) : (
            <>
              Selling price <Money value={result.sellEstimate} currency={card.currency} />
            </>
          )}
        </Button>
      </div>
    </>
  );
}
