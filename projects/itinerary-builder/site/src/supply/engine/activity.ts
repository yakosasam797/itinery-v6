import type {
  ActivityExtra,
  ActivityRate,
  AgeCategory,
  RateCardFor,
} from "../types";
import {
  isAmount,
  nonnegative,
  partySize,
  positiveInt,
  quoteContext,
  validParty,
  type QuoteContext,
} from "./shared";
import type { ActivityRequest, QuoteResult } from "./types";

type PersonRate = Extract<ActivityRate, { method: "person" }>;

export function quoteActivity(
  card: RateCardFor<"activity">,
  request: ActivityRequest,
): QuoteResult {
  const quote = quoteContext(card, request);
  if (!quote.canPrice || !quote.dates([request.date])) return quote.result();
  if (!validParty(request.party)) {
    quote.blockers.push("Enter a valid party of activity participants.");
    return quote.result();
  }
  const option = card.pricing.options.find(
    (row) => row.id === request.optionId,
  );
  if (!option) {
    quote.blockers.push("Choose an activity option offered by this card.");
    return quote.result();
  }
  const count = partySize(request.party);
  if (
    (count < option.minParticipants && !isAmount(option.minCharge)) ||
    count > option.maxParticipants
  ) {
    quote.unavailable(
      option.name +
        " is available for " +
        option.minParticipants +
        "–" +
        option.maxParticipants +
        " participants.",
    );
    return quote.result();
  }
  const selected = option.rates.find((rate) => rate.id === request.rateId);
  const methods = [...new Set(option.rates.map((rate) => rate.method))];
  const method =
    request.method ??
    selected?.method ??
    (methods.length === 1 ? methods[0] : undefined);
  if (
    !method ||
    (request.rateId && (!selected || selected.method !== method)) ||
    (request.rateId && method === "person")
  ) {
    quote.blockers.push("Choose a valid activity pricing method or unit.");
    return quote.result();
  }
  const base = { taxScope: "activity" as const, date: request.date };
  const addBase = (
    rate: ActivityRate,
    label: string,
    quantity: number,
    unit: string,
    category?: AgeCategory | "all",
    travellerIds?: string[],
  ) => {
    if (rate.onRequest && !request.confirmedOptions?.includes(rate.id))
      quote.onRequest(label + " needs supplier confirmation.");
    quote.add(label, quantity, unit, rate.amount, {
      ...base,
      basis: rate.id,
      category,
      travellerIds,
    });
  };
  let units = 1;
  switch (method) {
    case "person": {
      const rates = option.rates.filter(
        (rate): rate is PersonRate =>
          rate.method === "person" &&
          count >= (rate.minGroup ?? 1) &&
          count <= (rate.maxGroup ?? Infinity),
      );
      const picks = new Map<PersonRate, { quantity: number; ids: string[] }>();
      const countRate = (
        category: AgeCategory,
        age: number | null,
        quantity: number,
        ids: string[] = [],
      ) => {
        if (!quantity) return;
        const candidates = rates.filter(
          (rate) => rate.category === category || rate.category === "all",
        );
        const matches = (rate: PersonRate) =>
          age === null
            ? rate.minAge === undefined && rate.maxAge === undefined
            : age >= (rate.minAge ?? 0) && age <= (rate.maxAge ?? Infinity);
        const exact = candidates.filter(
          (row) => row.category === category && matches(row),
        );
        const all = candidates.filter(
          (row) => row.category === "all" && matches(row),
        );
        // Proposal party records store child ages. Adults use their category.
        const ageRules = candidates.filter(
          (row) => row.minAge !== undefined || row.maxAge !== undefined,
        );
        const standardAdult =
          age === null &&
          category === "adult" &&
          exact.length === 0 &&
          ageRules.length === 1 &&
          ageRules[0].category === "adult" &&
          (ageRules[0].minAge ?? 0) <= 18 &&
          ageRules[0].maxAge === undefined;
        const possible = standardAdult ? ageRules : [];
        const rows = exact.length ? exact : possible.length ? possible : all;
        if (
          rows.length !== 1 ||
          (age === null && ageRules.length > 0 && !standardAdult)
        ) {
          quote.blockers.push(
            "Confirm the " +
              category +
              (age === null ? "" : " age " + age) +
              " price for " +
              option.name +
              ".",
          );
          return;
        }
        const pick = picks.get(rows[0]) ?? { quantity: 0, ids: [] };
        pick.quantity += quantity;
        pick.ids.push(...ids);
        picks.set(rows[0], pick);
      };
      const ids = request.party.travellerIds;
      if (request.party.adultAges)
        request.party.adultAges.forEach((age, index) => countRate("adult", age, 1, ids?.adult.slice(index, index + 1)));
      else countRate("adult", null, request.party.adults, ids?.adult);
      request.party.children.forEach(({ age }, index) => countRate("child", age, 1, ids?.child.slice(index, index + 1)));
      countRate("infant", 0, request.party.infants, ids?.infant);
      for (const [rate, { quantity, ids: participants }] of picks)
        addBase(
          rate,
          option.name + " · " + rate.category,
          quantity,
          "person",
          rate.category,
          participants.length ? participants : undefined,
        );
      break;
    }
    case "group": {
      const applicable = option.rates.filter(
        (rate) =>
          rate.method === "group" &&
          rate.minGroup <= count &&
          count <= rate.maxGroup,
      );
      if (applicable.length !== 1 || (selected && applicable[0] !== selected))
        quote.blockers.push(
          "Confirm the group price for " + count + " participants.",
        );
      else addBase(applicable[0], option.name, 1, "group");
      break;
    }
    case "unit": {
      const rates = option.rates.filter(
        (rate) => rate.method === "unit" && (!selected || rate === selected),
      );
      const rate = rates[0];
      if (rates.length !== 1 || rate.method !== "unit") {
        quote.blockers.push("Choose the activity unit.");
        return quote.result();
      }
      units = request.units ?? 1;
      const duration = request.duration ?? 1;
      if (
        !positiveInt(units) ||
        !nonnegative(duration) ||
        duration === 0 ||
        (rate.capacityPerUnit !== undefined &&
          units * rate.capacityPerUnit < count)
      ) {
        quote.blockers.push(
          "Enter valid units and duration with enough capacity for the party.",
        );
      } else {
        addBase(
          rate,
          option.name,
          units * (rate.basis === "session" ? 1 : duration),
          rate.unit + " / " + rate.basis,
        );
      }
      break;
    }
  }
  if (option.minCharge === null)
    quote.blockers.push("Confirm the minimum charge for " + option.name + ".");
  if (
    isAmount(option.minCharge) &&
    quote.lines.length &&
    quote.blockers.length === 0
  ) {
    const baseAmount = quote.lines.reduce(
      (sum, line) => sum + (line.amount ?? 0),
      0,
    );
    if (option.minCharge > baseAmount)
      quote.add(
        "Minimum charge adjustment",
        1,
        "group",
        option.minCharge - baseAmount,
        { ...base, basis: "Minimum activity charge" },
      );
  }
  addExtras(quote, option.extras ?? [], request, count, units);
  return quote.result();
}

function addExtras(
  quote: QuoteContext,
  extras: ActivityExtra[],
  request: ActivityRequest,
  count: number,
  units: number,
) {
  for (const id of Object.keys(request.extras ?? {})) {
    if (!extras.some((row) => row.id === id))
      quote.blockers.push("Unknown activity extra " + id + ".");
  }
  for (const row of extras) {
    const selected = request.extras?.[row.id] ?? (row.required ? 1 : 0);
    if (!selected && !row.required) continue;
    if (!positiveInt(selected)) {
      quote.blockers.push("Enter a valid quantity for " + row.name + ".");
      continue;
    }
    if (row.onRequest && !request.confirmedOptions?.includes(row.id))
      quote.onRequest(row.name + " needs supplier confirmation.");
    const quantity =
      selected *
      (row.unit === "person" ? count : row.unit === "unit" ? units : 1);
    quote.add(row.name, quantity, row.unit, row.amount, {
      taxScope: "extra",
      tax: row.tax,
      date: request.date,
      basis: row.required ? "Required extra" : "Selected extra",
    });
  }
}
