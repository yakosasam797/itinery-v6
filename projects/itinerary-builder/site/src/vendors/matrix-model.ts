import { rateCellKey, type RateMatrixGroup, type RateMatrixRow, type SeasonTone } from "@paryatech/ui";
import type { Amount, DateRange, RateCard, Season, TaxScope } from "../supply";
import { civil, ordinal, type EditorCard } from "./model";

export interface MatrixSpec {
  id: string;
  title: string;
  unit?: string;
  rowHeaderLabel: string;
  rows: RateMatrixRow[];
  groups: RateMatrixGroup[];
  optional?: boolean;
  scope: TaxScope;
  scopeAt?: (group: string, column: string) => TaxScope;
  origin?: (row: string, group: string, column: string) => [string, string, string];
  offered?: (row: string, group: string, column: string) => boolean;
  get: (row: string, group: string, column: string) => Amount | undefined;
  set: (row: string, group: string, column: string, value: Amount) => void;
}

export function matrixCells(spec: MatrixSpec) {
  return spec.rows.flatMap((row, r) =>
    spec.groups.flatMap((group, g) =>
      group.columns.map((column, c) => ({
        row,
        group,
        column,
        r,
        c: spec.groups.slice(0, g).reduce((sum, item) => sum + item.columns.length, 0) + c,
        key: rateCellKey(row.id, group.id, column.id),
        availableKey: spec.id + ":" + rateCellKey(...(spec.origin?.(row.id, group.id, column.id) ?? [row.id, group.id, column.id])),
      })),
    ),
  );
}

export function visaFeesByPeriod(spec: MatrixSpec): MatrixSpec {
  const rows = spec.groups.flatMap((period) => spec.rows.filter(({ id }) => id.startsWith("standard:")).map((row) => ({
    id: JSON.stringify([row.id, period.id]),
    label: period.name + (row.id === "standard:all" ? "" : " · " + row.id.slice("standard:".length)),
  })));
  const columns = [...new Map(spec.groups.flatMap((group) => group.columns
    .filter((column) => spec.rows.some(({ id }) => id.startsWith("standard:") && spec.offered?.(id, group.id, column.id)))
    .map((column) => [column.id, { id: column.id, label: column.label }] as const))).values()];
  const origin = (row: string, _group: string, column: string): [string, string, string] => {
    const [standard, period] = JSON.parse(row) as [string, string];
    return [standard, period, column];
  };
  return {
    ...spec,
    rowHeaderLabel: "Fee period",
    rows,
    groups: [{ id: "fees", name: "", columns }],
    origin,
    offered: (row, group, column) => spec.offered?.(...origin(row, group, column)) ?? true,
    get: (row, group, column) => spec.get(...origin(row, group, column)),
  };
}
export function seasonTone(name: string): SeasonTone {
  if (/peak/i.test(name)) return "peak";
  if (/shoulder|winter/i.test(name)) return "shoulder";
  if (/high/i.test(name)) return "high";
  return "low";
}

export function stayMatrices(pricing: Extract<RateCard["pricing"], { kind: "stay" }>): MatrixSpec[] {
  const rows = pricing.roomTypes.map((room) => ({
    id: room.id,
    label: room.name,
    description:
      "Sleeps " +
      room.baseOccupancy +
      " · up to " +
      room.maxOccupancy +
      " · " +
      room.maxExtraBeds +
      (room.maxExtraBeds === 1 ? " extra bed" : " extra beds"),
  }));
  const groups = pricing.seasons.map((season: Season & { tone?: SeasonTone }) => ({
    ...season,
    tone: season.tone ?? seasonTone(season.name),
    columns: pricing.mealPlans.map((plan) => ({ id: plan.id, label: plan.id, description: plan.name })),
  }));
  const roomSpec = (
    id: string,
    title: string,
    prices: typeof pricing.prices,
    unit: string,
    optional = false,
  ): MatrixSpec => ({
    id,
    title,
    rows,
    groups,
    rowHeaderLabel: "Room type",
    unit,
    optional,
    scope: "room",
    get: (row, group, column) => prices[row]?.[column]?.[group],
    set: (row, group, column, amount) => {
      ((prices[row] ??= {})[column] ??= {})[group] = amount;
    },
  });
  return [
    roomSpec("rooms", "Room prices", pricing.prices, "Per room per night · base occupancy"),
    ...(pricing.singleOccupancyPrices
      ? [roomSpec("single", "Single occupancy", pricing.singleOccupancyPrices, "Per room per night", true)]
      : []),
    ...(pricing.netRoomNightValues
      ? [
          roomSpec(
            "net",
            "Net room tariffs",
            pricing.netRoomNightValues,
            "Per room per night before GST",
            true,
          ),
        ]
      : []),
    {
      id: "weekend",
      title: "Weekend uplift",
      rows,
      groups: groups.map((group) => ({ ...group, columns: [{ id: "weekend", label: "Uplift" }] })),
      rowHeaderLabel: "Room type",
      unit: "Added per room on Sat and Sun nights",
      optional: true,
      scope: "room",
      get: (row, group) => pricing.weekendUplifts?.[row]?.[group],
      set: (row, group, _column, amount) => {
        const cells = ((pricing.weekendUplifts ??= {})[row] ??= {});
        if (amount === null) delete cells[group];
        else cells[group] = amount;
      },
    },
  ];
}

export function transportMatrices(
  pricing: Extract<RateCard["pricing"], { kind: "transport" }>,
): MatrixSpec[] {
  const vehicles = pricing.vehicles.map((v) => ({
    id: v.id,
    label: v.name,
    description: v.seats + " seats · " + v.bags + " bags · " + (v.airConditioned ? "AC" : "Non-AC"),
  }));
  const group = (columns: RateMatrixGroup["columns"]) => [{ id: "year", name: "", columns }];
  const vehicleGrid = (
    id: string,
    title: string,
    rowHeaderLabel: string,
    rows: RateMatrixRow[],
    get: MatrixSpec["get"],
    set: MatrixSpec["set"],
    unit: string,
  ): MatrixSpec => ({
    id,
    title,
    rowHeaderLabel,
    rows,
    groups: group(vehicles),
    get,
    set,
    unit,
    scope: "fare",
  });
  switch (pricing.method) {
    case "fixed-transfer":
      return [
        vehicleGrid(
          "routes",
          "Route prices",
          "Route",
          pricing.routes.map(
            (row: (typeof pricing.routes)[number] & { distanceKm?: number; minutes?: number }) => ({
              id: row.id,
              label: row.from + " → " + row.to,
              description:
                [row.distanceKm ? row.distanceKm + " km" : "", row.minutes ? row.minutes + " min" : ""]
                  .filter(Boolean)
                  .join(" · ") || undefined,
            }),
          ),
          (row, _, column) => pricing.routes.find((route) => route.id === row)?.prices[column],
          (row, _, column, amount) => {
            const route = pricing.routes.find((route) => route.id === row);
            if (route) route.prices[column] = amount;
          },
          "Per vehicle, one way",
        ),
      ];
    case "local-package":
      return [
        vehicleGrid(
          "packages",
          "Package prices",
          "Package",
          pricing.packages.map((row) => ({ id: row.id, label: row.name })),
          (row, _, column) => pricing.packages.find((pkg) => pkg.id === row)?.prices[column],
          (row, _, column, amount) => {
            const pkg = pricing.packages.find((pkg) => pkg.id === row);
            if (pkg) pkg.prices[column] = amount;
          },
          "Per vehicle",
        ),
        vehicleGrid(
          "excess",
          "Extra usage",
          "Excess",
          [
            { id: "extraKm", label: "Extra km" },
            { id: "extraHour", label: "Extra hour" },
          ].filter((row) =>
            row.id === "extraKm" ? pricing.excessRule !== "hour-only" : pricing.excessRule !== "km-only",
          ),
          (row, _, column) => pricing.excessRates[column]?.[row === "extraKm" ? "extraKm" : "extraHour"],
          (row, _, column, amount) => {
            (pricing.excessRates[column] ??= { extraKm: null, extraHour: null })[
              row === "extraKm" ? "extraKm" : "extraHour"
            ] = amount;
          },
          "Per vehicle",
        ),
      ];
    case "outstation-km":
      return [
        {
          id: "outstation",
          title: "Per-km prices",
          scope: "fare",
          rowHeaderLabel: "Vehicle",
          rows: vehicles,
          groups: group([
            { id: "ratePerKm", label: "Per km" },
            { id: "driverPerDay", label: "Driver allowance / day" },
          ]),
          get: (row, _, column) =>
            pricing.rates[row]?.[column === "ratePerKm" ? "ratePerKm" : "driverPerDay"],
          set: (row, _, column, amount) => {
            (pricing.rates[row] ??= { ratePerKm: null, minKmPerDay: null, driverPerDay: null })[
              column === "ratePerKm" ? "ratePerKm" : "driverPerDay"
            ] = amount;
          },
        },
      ];
    case "daily-hire":
      return [
        {
          id: "daily",
          title: "Day prices",
          scope: "fare",
          rowHeaderLabel: "Vehicle",
          rows: vehicles,
          groups: group([
            { id: "pricePerDay", label: "Per day" },
            ...(!pricing.plannedUsageIncluded
              ? [
                  { id: "extraKm", label: "Extra km" },
                  { id: "extraHour", label: "Extra hour" },
                ]
              : []),
          ]),
          get: (row, _, column) =>
            column === "pricePerDay"
              ? pricing.rates[row]?.pricePerDay
              : pricing.excessRates[row]?.[column === "extraKm" ? "extraKm" : "extraHour"],
          set: (row, _, column, amount) => {
            if (column === "pricePerDay")
              (pricing.rates[row] ??= {
                pricePerDay: null,
                includedKmPerDay: null,
                includedHoursPerDay: null,
              }).pricePerDay = amount;
            else
              (pricing.excessRates[row] ??= { extraKm: null, extraHour: null })[
                column === "extraKm" ? "extraKm" : "extraHour"
              ] = amount;
          },
        },
      ];
  }
}

export function activityMatrices(pricing: Extract<RateCard["pricing"], { kind: "activity" }>): MatrixSpec[] {
  return (["person", "group", "unit"] as const).flatMap((method) => {
    const options = pricing.options.filter((option) => option.rates.some((rate) => rate.method === method));
    if (!options.length) return [];
    const title = method === "person" ? "Per person by age" : method === "group" ? "Per group" : "Per unit";
    const descriptors = options.flatMap((option) =>
      option.rates.flatMap((rate) => {
        if (rate.method !== method) return [];
        const label =
          rate.method === "person"
            ? rate.category === "child" && (rate.maxAge ?? 11) <= 5
              ? "Young child"
              : { adult: "Adult", child: "Child", infant: "Infant", all: "All ages" }[rate.category]
            : rate.method === "group"
              ? rate.minGroup + "–" + rate.maxGroup
              : "Per " + rate.unit;
        const description =
          rate.method === "person" && rate.minAge !== undefined
            ? rate.minAge + (rate.maxAge === undefined ? "+" : "–" + rate.maxAge)
            : undefined;
        return [
          {
            id: label + (description ? ":" + description : ""),
            label,
            description,
            optionId: option.id,
            rate,
          },
        ];
      }),
    );
    const columns = [
      ...new Map(descriptors.map(({ id, label, description }) => [id, { id, label, description }])).values(),
    ];
    const rateAt = (row: string, column: string) =>
      descriptors.find((d) => d.optionId === row && d.id === column)?.rate;
    return [
      {
        id: "activity-" + method,
        title,
        rowHeaderLabel: "Option",
        scope: "activity" as const,
        rows: options.map((option) => ({ id: option.id, label: option.name })),
        groups: [{ id: "all", name: "All year", columns }],
        offered: (row, _group, column) => Boolean(rateAt(row, column)),
        get: (row, _group, column) => rateAt(row, column)?.amount,
        set: (row, _group, column, amount) => {
          const rate = rateAt(row, column);
          if (rate) rate.amount = amount;
        },
      } satisfies MatrixSpec,
    ];
  });
}

export function visaMatrices(pricing: Extract<RateCard["pricing"], { kind: "visa" }>): MatrixSpec[] {
  return pricing.products.map((product, index) => {
    const speeds = product.periods.some((period) => period.expressSupplement)
      ? ["standard", "express"]
      : ["standard"];
    const hasBands = product.periods.some((period) =>
      period.fees.some((fee) => fee.amount !== null && typeof fee.amount === "object"),
    );
    const ageBands = hasBands ? (["adult", "child", "infant"] as const) : (["all"] as const);
    const locations = new Map<
      string,
      { period: (typeof product.periods)[number]; fee: (typeof product.periods)[number]["fees"][number] }
    >();
    const feeIn = (group: string, column: string) => locations.get(group + ":" + column)?.fee;
    const isOffered = (row: string, group: string, column: string) => {
      const entry = locations.get(group + ":" + column);
      return Boolean(entry && row.startsWith("express") === (entry.period.expressSupplement === entry.fee));
    };
    return {
      id: "visa-" + product.id,
      title: index === 0 ? "Fees" : product.name + " fees",
      rowHeaderLabel: "Product",
      unit: "Per applicant",
      scope: "service",
      scopeAt: (group, column) => feeIn(group, column)?.role ?? "other",
      offered: isOffered,
      rows: speeds.flatMap((speed) =>
        ageBands.map((age) => ({
          id: speed + ":" + age,
          label:
            product.name + (speed === "express" ? " · Express" : "") + (age === "all" ? "" : " · " + age),
          description:
            speed === "standard"
              ? "Standard" + (product.processingDays ? " · " + product.processingDays + " working days" : "")
              : "On request",
        })),
      ),
      groups: product.periods.map((period) => ({
        ...period,
        columns: [...period.fees, ...(period.expressSupplement ? [period.expressSupplement] : [])].map(
          (fee) => {
            locations.set(period.id + ":" + fee.id, { period, fee });
            return {
              id: fee.id,
              label: fee.name,
              description:
                fee.role === "service" ? "Vendor fee" : fee.unit === "case" ? "Per case" : "Pass-through",
            };
          },
        ),
      })),
      get: (row, group, column) => {
        const fee = feeIn(group, column);
        if (!fee || !isOffered(row, group, column)) return undefined;
        const age = row.split(":")[1] as (typeof ageBands)[number];
        return typeof fee.amount === "object" && fee.amount !== null
          ? fee.amount[age] === undefined
            ? fee.amount.all
            : fee.amount[age]
          : fee.amount;
      },
      set: (row, group, column, amount) => {
        const entry = locations.get(group + ":" + column);
        if (!entry || !isOffered(row, group, column)) return;
        const { period, fee } = entry;
        const age = row.split(":")[1] as (typeof ageBands)[number];
        const next = {
          ...fee,
          amount:
            age === "all" || fee.unit === "case"
              ? amount
              : typeof fee.amount === "object" && fee.amount !== null
                ? { ...fee.amount, [age]: amount }
                : { all: fee.amount, [age]: amount },
        };
        if (row.startsWith("express")) period.expressSupplement = next;
        else period.fees = period.fees.map((item) => (item.id === column ? next : item));
        locations.set(group + ":" + column, { period, fee: next });
      },
    };
  });
}

export function matrices(card: RateCard): MatrixSpec[] {
  const { pricing } = card;
  switch (pricing.kind) {
    case "stay":
      return stayMatrices(pricing);
    case "transport":
      return transportMatrices(pricing);
    case "activity":
      return activityMatrices(pricing);
    case "visa":
      return visaMatrices(pricing);
  }
}

export function coverage(seasons: Season[], validFrom: string, validTo: string) {
  const from = ordinal(validFrom),
    to = ordinal(validTo);
  const dates = seasons
    .flatMap((season) => season.ranges)
    .map((range) => ({
      from: Math.max(from, ordinal(range.from)),
      to: Math.min(to, ordinal(range.to)),
    }))
    .filter((range) => range.from <= range.to)
    .sort((a, b) => a.from - b.from);
  const gaps: DateRange[] = [];
  let cursor = from;
  for (const range of dates) {
    if (range.from > cursor) gaps.push({ from: civil(cursor), to: civil(range.from - 1) });
    cursor = Math.max(cursor, range.to + 1);
  }
  if (cursor <= to) gaps.push({ from: civil(cursor), to: civil(to) });
  const total = Number.isFinite(to - from) ? Math.max(0, to - from + 1) : 0;
  return {
    total,
    gaps,
    covered: total - gaps.reduce((sum, gap) => sum + ordinal(gap.to) - ordinal(gap.from) + 1, 0),
  };
}
export function missingPrices(card: EditorCard) {
  const unavailable = new Set(card.notOffered);
  let missing = matrices(card).reduce(
    (sum, spec) =>
      sum +
      (spec.optional
        ? 0
        : matrixCells(spec).filter(({ row, group, column, availableKey }) => {
            const value = spec.get(row.id, group.id, column.id);
            if (spec.offered && !spec.offered(row.id, group.id, column.id)) return false;
            return (
              !unavailable.has(availableKey) &&
              value == null &&
              !(spec.id.startsWith("visa-") && row.id.startsWith("express"))
            );
          }).length),
    0,
  );
  const { pricing } = card;
  if (pricing.kind === "stay")
    missing +=
      coverage(pricing.seasons, card.validFrom, card.validTo).gaps.length +
      pricing.guestRules.filter((rule) => rule.amount === null).length +
      pricing.supplements.filter((row) => row.required && (row.amount === null || row.ranges?.length === 0))
        .length;
  if (pricing.kind === "transport") {
    missing += pricing.charges.filter(
      (row) => row.treatment === "unconfirmed" || (row.treatment === "fixed" && row.amount === null),
    ).length;
    if (
      (pricing.method === "fixed-transfer" && !pricing.routes.length) ||
      (pricing.method === "local-package" && !pricing.packages.length)
    )
      missing++;
    if (pricing.method === "outstation-km" && pricing.minimumRule !== "none")
      missing += pricing.vehicles.filter((vehicle) => pricing.rates[vehicle.id]?.minKmPerDay == null).length;
    if (pricing.method === "daily-hire" && !pricing.plannedUsageIncluded)
      missing += pricing.vehicles.filter(
        (vehicle) =>
          pricing.rates[vehicle.id]?.includedKmPerDay == null ||
          pricing.rates[vehicle.id]?.includedHoursPerDay == null,
      ).length;
  }
  if (pricing.kind === "activity")
    missing += pricing.options.reduce(
      (sum, option) =>
        sum +
        Number(!option.rates.length) +
        Number(option.minCharge === null) +
        (option.extras?.filter((row) => row.required && row.amount === null).length ?? 0),
      0,
    );
  if (pricing.kind === "visa")
    missing += pricing.products.reduce(
      (sum, product) =>
        sum +
        Number(!product.periods.length) +
        product.periods.filter((period) => !period.fees.length || !period.ranges.length).length,
      0,
    );
  return missing;
}
