import { addDays, daysBetween, weekday } from "../dates";
import type {
  ExcessRates,
  ExcessRule,
  RateCardFor,
  TransportCharge,
} from "../types";
import {
  isAmount,
  natural,
  nonnegative,
  normalize,
  positiveInt,
  quoteContext,
  type QuoteContext,
} from "./shared";
import type { QuoteResult, TransportRequest } from "./types";

function addExcess(
  quote: QuoteContext,
  km: number,
  hours: number,
  rates: ExcessRates | undefined,
  rule: ExcessRule,
  vehicles: number,
) {
  let lines = [
    {
      label: "Extra distance",
      quantity: km,
      unit: "km",
      amount: rates?.extraKm,
      enabled: rule !== "hour-only",
    },
    {
      label: "Extra time",
      quantity: hours,
      unit: "hour",
      amount: rates?.extraHour,
      enabled: rule !== "km-only",
    },
  ].filter((row) => row.enabled && row.quantity > 0);
  if (
    rule === "higher" &&
    lines.length === 2 &&
    lines.every((row) => isAmount(row.amount))
  ) {
    lines = lines
      .sort(
        (a, b) =>
          Math.round(b.quantity * b.amount!) -
          Math.round(a.quantity * a.amount!),
      )
      .slice(0, 1);
  }
  for (const line of lines) {
    quote.add(line.label, line.quantity * vehicles, line.unit, line.amount, {
      taxScope: "fare",
      basis: "Usage above the included allowance · " + rule,
    });
  }
}

function clockMinutes(time: string | undefined): number | undefined {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

function chargeQuantity(
  quote: QuoteContext,
  charge: TransportCharge,
  request: TransportRequest,
  days: number,
  vehicles: number,
) {
  const units = {
    hire: 1,
    vehicle: vehicles,
    day: days * vehicles,
    night: Math.max(0, days - 1) * vehicles,
    hour: request.hours === undefined ? undefined : request.hours * vehicles,
    km: request.km === undefined ? undefined : request.km * vehicles,
  };
  const quantity = units[charge.unit];
  if (!charge.trigger) return quantity;
  switch (charge.trigger.kind) {
    case "night-pickup": {
      const from = clockMinutes(charge.trigger.from);
      const to = clockMinutes(charge.trigger.to);
      const pickup = clockMinutes(request.pickupTime);
      if (from === undefined || to === undefined || from === to)
        return undefined;
      if (pickup === undefined) {
        if (!request.pickupTime) {
          quote.onRequest(
            "Confirm pickup time to check " + charge.name.toLowerCase() + ".",
          );
          return 0;
        }
        return undefined;
      }
      const applies =
        from < to
          ? from <= pickup && pickup < to
          : pickup >= from || pickup < to;
      return applies ? quantity : 0;
    }
    case "waiting-over": {
      const { minutes, incrementMinutes } = charge.trigger;
      if (
        !nonnegative(minutes) ||
        !positiveInt(incrementMinutes) ||
        !nonnegative(request.waitingMinutes)
      )
        return undefined;
      const excess = Math.max(0, request.waitingMinutes - minutes);
      return (
        ((Math.ceil(excess / incrementMinutes) * incrementMinutes) / 60) *
        vehicles
      );
    }
    case "distance-over":
      return nonnegative(request.km) && nonnegative(charge.trigger.km)
        ? Math.max(0, request.km - charge.trigger.km) * vehicles
        : undefined;
  }
}

function addCharges(
  quote: QuoteContext,
  pricing: RateCardFor<"transport">["pricing"],
  request: TransportRequest,
  days: number,
  vehicles: number,
  routeId?: string,
) {
  const charges = pricing.charges.filter(
    (charge) =>
      (!charge.routeIds || (routeId && charge.routeIds.includes(routeId))) &&
      (!charge.vehicleIds || charge.vehicleIds.includes(request.vehicleId)),
  );
  for (const name of pricing.requiredChargeNames ?? []) {
    if (!charges.some((charge) => normalize(charge.name) === normalize(name)))
      quote.blockers.push(
        "Confirm how " + name.toLowerCase() + " is charged for this service.",
      );
  }
  for (const charge of charges) {
    const free =
      charge.treatment === "included" || charge.treatment === "not-applicable";
    const quantity = free
      ? 1
      : chargeQuantity(quote, charge, request, days, vehicles);
    if (quantity === undefined) {
      quote.blockers.push(
        "Enter the usage details for " + charge.name.toLowerCase() + ".",
      );
      continue;
    }
    if (!quantity) continue;
    const details = {
      basis:
        charge.treatment +
        " · " +
        (charge.paidBy === "agency" ? "agency pays" : "customer pays directly"),
      taxScope: "charge" as const,
      tax: charge.tax,
      paidBy: charge.paidBy,
      treatment: charge.treatment,
      date: request.date,
    };
    if (charge.treatment === "actual") {
      const actual = request.actualCharges?.[charge.id];
      quote.add(charge.name, 1, "actual", actual, {
        ...details,
        missing:
          charge.name + " is payable at actuals. Enter the verified amount.",
      });
    } else {
      quote.add(
        charge.name,
        quantity,
        charge.unit,
        free ? 0 : charge.treatment === "fixed" ? charge.amount : null,
        details,
      );
    }
  }
}

export function quoteTransport(
  card: RateCardFor<"transport">,
  request: TransportRequest,
): QuoteResult {
  const quote = quoteContext(card, request);
  const { pricing } = card;
  if (!quote.canPrice) return quote.result();
  const vehicles = request.vehicles ?? 1;
  const end =
    request.endDate ?? addDays(request.date, (request.billableDays ?? 1) - 1);
  const calendarDays = daysBetween(request.date, end) + 1;
  let days = request.billableDays ?? calendarDays;
  if (pricing.method === "outstation-km" || pricing.method === "daily-hire") {
    if (
      pricing.billableDayMethod === "24-hour" &&
      request.billableDays === undefined
    ) {
      const pickup = clockMinutes(request.pickupTime);
      const drop = clockMinutes(request.dropTime);
      const elapsed =
        pickup === undefined || drop === undefined
          ? 0
          : (calendarDays - 1) * 1440 + drop - pickup;
      if (!(elapsed > 0)) {
        quote.blockers.push(
          "Enter local pickup and dropoff times to price the 24-hour hire periods.",
        );
        return quote.result();
      }
      days = Math.ceil(elapsed / 1440);
    }
  } else if (calendarDays > 1 || days > 1) {
    quote.blockers.push(
      "Price each fixed transfer or local package as a separate duty.",
    );
    return quote.result();
  }
  if (
    !positiveInt(vehicles) ||
    !positiveInt(request.passengers) ||
    !natural(request.bags ?? 0) ||
    !natural(request.guideSeats ?? 0) ||
    !positiveInt(days) ||
    days > 366 ||
    !positiveInt(calendarDays) ||
    calendarDays > 366
  ) {
    quote.blockers.push(
      "Enter valid travel dates, day count, passengers, baggage and vehicle count.",
    );
    return quote.result();
  }
  const dates = Array.from({ length: calendarDays }, (_, index) =>
    addDays(request.date, index),
  );
  if (!quote.dates(dates)) return quote.result();
  if (request.method && request.method !== pricing.method) {
    quote.blockers.push(
      "The card does not cover the requested transport method.",
    );
    return quote.result();
  }
  const vehicle = pricing.vehicles.find((row) => row.id === request.vehicleId);
  if (!vehicle) {
    quote.blockers.push("Choose a vehicle offered by this card.");
    return quote.result();
  }
  if (
    vehicle.seats * vehicles < request.passengers + (request.guideSeats ?? 0) ||
    vehicle.bags * vehicles < (request.bags ?? 0)
  )
    quote.blockers.push(
      "The selected vehicles cannot carry the passengers, guide and luggage.",
    );
  if (
    (request.km !== undefined && !nonnegative(request.km)) ||
    (request.hours !== undefined && !nonnegative(request.hours))
  ) {
    quote.blockers.push("Enter nonnegative travel distance and duty hours.");
    return quote.result();
  }
  const roundDistance = (km: number) =>
    pricing.roundKmUp ? Math.ceil(km) : km;
  const fare = { taxScope: "fare" as const, date: request.date };
  let routeId: string | undefined;
  switch (pricing.method) {
    case "fixed-transfer": {
      const routes = pricing.routes.filter(
        (route) =>
          (request.routeId
            ? route.id === request.routeId
            : Boolean(request.from && request.to)) &&
          (!request.from ||
            normalize(request.from) === normalize(route.from)) &&
          (!request.to || normalize(request.to) === normalize(route.to)),
      );
      if (routes.length !== 1) {
        quote.blockers.push(
          "Choose a priced one-way route in the requested direction.",
        );
        return quote.result();
      }
      const route = routes[0];
      routeId = route.id;
      quote.add(
        route.from + " → " + route.to,
        vehicles,
        "vehicle",
        route.prices[vehicle.id],
        { ...fare, basis: "Directional fixed transfer" },
      );
      break;
    }
    case "local-package": {
      const duty = pricing.packages.find((row) => row.id === request.packageId);
      if (!duty) {
        quote.blockers.push("Choose the local duty package.");
        return quote.result();
      }
      quote.add(
        duty.name,
        vehicles,
        "vehicle-package",
        duty.prices[vehicle.id],
        { ...fare, basis: duty.hours + " h / " + duty.km + " km included" },
      );
      if (
        !nonnegative(request.km) ||
        !nonnegative(request.hours) ||
        request.hours === 0
      )
        quote.blockers.push("Enter the planned duty hours and kilometres.");
      else
        addExcess(
          quote,
          Math.max(0, request.km - duty.km),
          Math.max(0, request.hours - duty.hours),
          pricing.excessRates[vehicle.id],
          pricing.excessRule,
          vehicles,
        );
      break;
    }
    case "outstation-km": {
      const rate = pricing.rates[vehicle.id];
      const minimum = rate?.minKmPerDay;
      const positioning = pricing.garageKm + pricing.emptyReturnKm;
      let billableKm: number | undefined;
      if (!nonnegative(request.km))
        quote.blockers.push("Enter the planned outstation kilometres.");
      else if (pricing.minimumRule === "none")
        billableKm = request.km + positioning;
      else if (!nonnegative(minimum ?? undefined))
        quote.blockers.push("Confirm the daily kilometre minimum.");
      else if (pricing.minimumRule === "pooled") {
        billableKm = Math.max(
          request.km + positioning,
          rate.minKmPerDay! * days,
        );
      } else if (positioning > 0 && !pricing.positioningTreatment) {
        quote.blockers.push(
          "Confirm how garage and empty-return kilometres count against the daily minimum.",
        );
      } else {
        const daily = request.dailyUsage;
        if (
          !daily ||
          daily.length !== days ||
          daily.some((row) => !nonnegative(row.km)) ||
          !sameUsage(
            daily.reduce((sum, row) => sum + row.km, 0),
            request.km,
          )
        ) {
          quote.blockers.push(
            "Enter kilometres for each billable day that add up to the planned total.",
          );
        } else {
          const within = pricing.positioningTreatment !== "after-minimum";
          billableKm =
            daily.reduce((sum, row, index) => {
              const added = within
                ? (index === 0 ? pricing.garageKm : 0) +
                  (index === days - 1 ? pricing.emptyReturnKm : 0)
                : 0;
              return sum + Math.max(row.km + added, rate.minKmPerDay!);
            }, 0) + (within ? 0 : positioning);
        }
      }
      if (billableKm !== undefined) {
        billableKm = roundDistance(billableKm);
        quote.add(
          "Outstation distance",
          billableKm * vehicles,
          "km",
          rate?.ratePerKm,
          {
            ...fare,
            basis:
              billableKm +
              " billable km per vehicle · " +
              pricing.minimumRule +
              " minimum",
          },
        );
        if (!rate || !isAmount(rate.ratePerKm))
          quote.blockers.push("Confirm the outstation rate per kilometre.");
      }
      quote.add(
        "Driver allowance",
        days * vehicles,
        "vehicle-day",
        rate?.driverPerDay,
        { ...fare, basis: "Allowance per billable day" },
      );
      break;
    }
    case "daily-hire": {
      const rate = pricing.rates[vehicle.id];
      if (!rate || !isAmount(rate.pricePerDay)) {
        quote.blockers.push("Confirm the hire rate per vehicle-day.");
      }
      if (pricing.weekdayMultipliers && days !== dates.length) {
        quote.blockers.push(
          "Confirm the dated hire days for the weekday tariff.",
        );
      }
      if (pricing.weekdayMultipliers && days === dates.length) {
        for (const date of dates) {
          const multiplier = pricing.weekdayMultipliers[weekday(date)] ?? 1;
          quote.add(
            vehicle.name + " · daily hire",
            vehicles,
            "vehicle-day",
            nonnegative(multiplier) && isAmount(rate?.pricePerDay)
              ? Math.round(rate.pricePerDay * multiplier)
              : null,
            {
              ...fare,
              date,
              basis: "Daily vehicle hire · weekday × " + multiplier,
            },
          );
        }
      } else {
        quote.add(
          vehicle.name + " · daily hire",
          days * vehicles,
          "vehicle-day",
          rate?.pricePerDay,
          { ...fare, basis: "Price per billable day" },
        );
      }
      if (
        !pricing.plannedUsageIncluded ||
        request.km !== undefined ||
        request.hours !== undefined ||
        request.dailyUsage
      ) {
        const extraKm = dailyExcess(
          quote,
          "km",
          rate?.includedKmPerDay,
          days,
          request,
          pricing.carryUnusedKm,
        );
        const extraHours = dailyExcess(
          quote,
          "hours",
          rate?.includedHoursPerDay,
          days,
          request,
          pricing.carryUnusedHours,
        );
        addExcess(
          quote,
          extraKm,
          extraHours,
          pricing.excessRates[vehicle.id],
          pricing.excessRule,
          vehicles,
        );
      }
      break;
    }
  }
  addCharges(quote, pricing, request, days, vehicles, routeId);
  return quote.result();
}

const sameUsage = (a: number, b: number): boolean => Math.abs(a - b) <= 0.01;

function dailyExcess(
  quote: QuoteContext,
  unit: "km" | "hours",
  included: number | null | undefined,
  days: number,
  request: TransportRequest,
  carry: boolean,
): number {
  if (included == null || !nonnegative(included)) {
    quote.blockers.push("Confirm the daily " + unit + " allowance.");
    return 0;
  }
  const total = request[unit];
  const daily = request.dailyUsage?.map((row) => row[unit]);
  const validDaily =
    daily?.length === days && daily.every(nonnegative)
      ? (daily as number[])
      : undefined;
  const sum = validDaily?.reduce((value, amount) => value + amount, 0);
  if (
    daily &&
    (!validDaily || (total !== undefined && !sameUsage(sum!, total)))
  ) {
    quote.blockers.push(
      "Daily " +
        unit +
        " must match the planned total across " +
        days +
        " days.",
    );
    return 0;
  }
  if (carry || days === 1) {
    const usage = total ?? sum;
    if (nonnegative(usage)) return Math.max(0, usage - included * days);
  } else if (validDaily) {
    return validDaily.reduce(
      (value, amount) => value + Math.max(0, amount - included),
      0,
    );
  }
  quote.blockers.push(
    "Enter " +
      unit +
      (carry || days === 1 ? " for the hire." : " for each hire day."),
  );
  return 0;
}
