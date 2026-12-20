import { useId, useState, type ReactNode } from "react";
import { Button, Icon } from "../../../src/index";
import { OperationField as Field } from "./operations-panels";
import { operations, type OperationalProposal } from "./operations-model";
import { dateAt, dateLabel } from "./direction-model";
import { uid, type Service } from "./model";
import {
  calculateVendorCost,
  costingContext,
  newVendorCosting,
  vendorCards,
  type VendorCosting,
  type CostResult,
} from "./vendor-rates";
import { changeHotelOptions, initialHotelRate } from "./hotel-rate-model";
import { VendorCostEditor } from "./vendor-cost-editor";
import {
  accommodationExtras,
  accommodationMeals,
  accommodationRooms,
  activityPricing,
  airportChargeNames,
  airportRoutes,
  airportVehicles,
  costingStatus,
  supplierMoney as money,
  detailedCards,
  referenceOrigin,
  standardVehicles,
  transportPackages,
  transportRoutes,
  visaProducts,
  type DetailedCosting,
  type TransportMethod,
  type ChargeTreatment,
} from "./service-rate-cards";
import "./vendor-costing.css";
import "./operational-costing.css";

export function DetailedCalculation({ result }: { result: CostResult }) {
  const status = costingStatus(result);
  const complete = !result.issues.length;
  const blocked = !!result.blocking?.length;
  return (
    <section
      className="pi-detailed-calculation"
      aria-label="Detailed service calculation"
    >
      <header>
        <div>
          <span className="pi-cost-eyebrow">02 · Calculation</span>
          <h4>Every charge, explained</h4>
        </div>
        <span className="pi-cost-state" data-state={status}>
          {status}
        </span>
      </header>
      <div
        className="pj-cost-scroll"
        role="region"
        aria-label="Detailed supplier breakdown"
        tabIndex={0}
      >
        <table>
          <caption className="pt-sr-only">
            Supplier charges and pricing basis, in INR
          </caption>
          <thead>
            <tr>
              <th scope="col">Charge</th>
              <th scope="col">Basis</th>
              <th scope="col">Supplier amount</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, i) => (
              <tr key={`${row.key}-${i}`}>
                <td>
                  {row.label}
                  {row.date ? <small>{dateLabel(row.date)}</small> : null}
                  {row.overridden ? (
                    <small className="pj-override-tag">Manual override</small>
                  ) : null}
                </td>
                <td>
                  {row.quantity} {row.unit} × {money(row.rate)}
                </td>
                <td>{money(row.amount)}</td>
              </tr>
            ))}
            {!result.rows.length ? (
              <tr>
                <td colSpan={3}>
                  No priced charges yet. Complete the requirements or resolve
                  the missing rates.
                </td>
              </tr>
            ) : null}
            {result.missing.map((row) => (
              <tr className="pi-unpriced-component" key={row.key}>
                <td>{row.label}</td>
                <td>Rate or treatment required</td>
                <td>Not supplied</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="pi-supplier-totals">
        <div>
          <dt>
            {blocked
              ? "Reference charges · cannot sell"
              : complete
                ? "Supplier subtotal"
                : "Known supplier subtotal"}
          </dt>
          <dd>{money(result.subtotal)}</dd>
        </div>
        <div>
          <dt>Supplier tax</dt>
          <dd>
            {result.taxIncludedWithoutBreakdown
              ? "Included in rates · no extra charge"
              : result.taxConfirmed
                ? money(result.supplierTax)
                : "Not confirmed"}
          </dd>
        </div>
        <div>
          <dt>Supplier payable</dt>
          <dd>
            {blocked
              ? "Cannot sell"
              : complete
                ? money(result.supplierTotal)
                : "Awaiting confirmation"}
          </dd>
        </div>
        <div className="pi-selling-total">
          <dt>
            Service selling price{" "}
            <small>
              Before customer tax and any explicitly additional proposal markup
            </small>
          </dt>
          <dd>
            {blocked
              ? "Unavailable"
              : complete
                ? money(result.sell)
                : `${money(result.sell)} · provisional`}
          </dd>
        </div>
      </dl>
      {result.trace?.length ? (
        <details className="pi-calculation-trace">
          <summary>Calculation rules & policies</summary>
          <ol>
            {result.trace.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}

export function OperationalCostEditor({
  p,
  s,
  day,
  manualEditor,
  onPatch,
  onCancel,
  onDirtyChange,
}: {
  p: OperationalProposal;
  s: Service;
  day: number;
  manualEditor: ReactNode;
  onPatch: (patch: Partial<OperationalProposal>, title?: string) => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const saved = operations(p).costings?.[s.id];
  const [source, setSource] = useState(saved?.cardId || "");
  const [config, setConfig] = useState<VendorCosting | undefined>(() =>
    saved?.detail && saved.reviewContext !== costingContext(p, s)
      ? {
          ...saved,
          detail: {
            ...saved.detail,
            rateConfirmed: false,
            availabilityConfirmed: false,
          },
        }
      : saved,
  );
  const [optional, setOptional] = useState(s.optional);
  const formId = useId();
  const card = vendorCards.find((c) => c.id === source);
  const legacy = !!saved && !saved.detail && source === saved.cardId;
  const draft = config
    ? { ...config, reviewContext: costingContext(p, s) }
    : undefined;
  const result = draft ? calculateVendorCost(p, s, draft) : undefined;
  const d = config?.detail;
  const patch = (values: Partial<VendorCosting>) => {
    setConfig((c) => {
      if (!c) return c;
      const requirements = [
        "startDay",
        "endDay",
        "roomType",
        "mealPlan",
        "beds",
        "option",
        "participants",
        "units",
        "sessions",
        "package",
        "route",
        "hours",
        "km",
        "pickupTime",
        "extras",
        "overrides",
        "adjustments",
        "taxBasis",
        "taxPercent",
      ];
      const detailRequirements = [
        "method",
        "pickup",
        "dropoff",
        "bags",
        "staffSeats",
        "seatsPerVehicle",
        "bagsPerVehicle",
        "waitingMinutes",
        "stops",
        "minimumKmPerDay",
        "dailyUsage",
        "charges",
        "weekendRule",
        "requestedSession",
        "transferCostedElsewhere",
        "participantGroups",
        "nationality",
        "applicationDate",
        "applyFrom",
        "express",
        "galaAdults",
        "galaChildrenConfirmed",
        "extraAdults",
      ];
      const changed =
        requirements.some(
          (k) =>
            k in values &&
            JSON.stringify(values[k as keyof VendorCosting]) !==
              JSON.stringify(c[k as keyof VendorCosting]),
        ) ||
        (!!values.detail &&
          detailRequirements.some(
            (k) =>
              JSON.stringify(values.detail![k as keyof DetailedCosting]) !==
              JSON.stringify(c.detail?.[k as keyof DetailedCosting]),
          ));
      const variantChanged =
        card?.type === "Stay" &&
        (["roomType", "mealPlan", "startDay", "endDay"] as const).some(
          (key) => key in values && values[key] !== c[key],
        );
      const next = variantChanged
        ? changeHotelOptions({ ...c, ...values }, {})
        : { ...c, ...values };
      return changed && next.detail
        ? {
            ...next,
            detail: {
              ...next.detail,
              rateConfirmed: false,
              availabilityConfirmed: false,
            },
          }
        : next;
    });
    onDirtyChange(true);
  };
  const detail = (values: Partial<DetailedCosting>) => {
    if (d) patch({ detail: { ...d, ...values } });
  };
  const numeric = (
    label: string,
    key: "participants" | "adults" | "units" | "sessions" | "hours" | "km",
    min = 0,
    max = 100000,
  ) => (
    <Field label={label}>
      <input
        type="number"
        min={min}
        max={max}
        step={key === "hours" || key === "km" ? 0.1 : 1}
        value={config?.[key] ?? 0}
        onChange={(e) => patch({ [key]: Number(e.target.value) })}
      />
    </Field>
  );
  const detailNumber = (
    label: string,
    key:
      | "bags"
      | "staffSeats"
      | "seatsPerVehicle"
      | "bagsPerVehicle"
      | "waitingMinutes"
      | "stops"
      | "minimumKmPerDay"
      | "galaAdults",
    max = 100000,
  ) => (
    <Field label={label}>
      <input
        type="number"
        min={0}
        max={max}
        step={1}
        placeholder="Not supplied"
        value={d?.[key] ?? ""}
        onChange={(e) =>
          detail({
            [key]:
              e.target.value === "" &&
              ["seatsPerVehicle", "bagsPerVehicle", "minimumKmPerDay"].includes(
                key,
              )
                ? null
                : Number(e.target.value),
          })
        }
      />
    </Field>
  );
  const text = (
    label: string,
    key:
      | "pickup"
      | "dropoff"
      | "confirmationReference"
      | "taxEvidence"
      | "weekendEvidence"
      | "requestedSession"
      | "applyFrom",
    placeholder?: string,
  ) => (
    <Field label={label}>
      <input
        maxLength={500}
        value={d?.[key] || ""}
        placeholder={placeholder}
        onChange={(e) => detail({ [key]: e.target.value })}
      />
    </Field>
  );
  const check = (
    label: string,
    key:
      | "rateConfirmed"
      | "availabilityConfirmed"
      | "transferCostedElsewhere"
      | "express"
      | "galaChildrenConfirmed"
      | "allowAdditionalMarkup",
  ) => (
    <label className="ph-check">
      <input
        type="checkbox"
        checked={!!d?.[key]}
        onChange={(e) => detail({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  const days = (label: string, key: "startDay" | "endDay") => (
    <Field label={label}>
      <select
        value={config?.[key]}
        onChange={(e) => {
          const value = Number(e.target.value);
          patch(
            key === "startDay"
              ? {
                  startDay: value,
                  endDay:
                    card?.type === "Stay"
                      ? Math.min(
                          p.days.length,
                          Math.max(value + 1, config!.endDay),
                        )
                      : card?.type === "Transfer" && d?.method === "Whole trip"
                        ? Math.min(p.days.length, value + 2)
                        : card?.type === "Transfer" &&
                            ["Outstation", "Daily hire"].includes(
                              d?.method || "",
                            )
                          ? Math.max(value, config!.endDay)
                          : value,
                }
              : { endDay: value },
          );
        }}
      >
        {p.days.map((day, i) => (
          <option
            key={day.id}
            value={i + 1}
            disabled={
              key === "endDay" &&
              i + 1 < (config?.startDay || 1) + (card?.type === "Stay" ? 1 : 0)
            }
          >
            Day {i + 1} · {dateLabel(dateAt(p.start, i))}
          </option>
        ))}
      </select>
    </Field>
  );
  const charge = (key: string, label: string, basis: string) => {
    const value = d?.charges[key] || {
      treatment: "Unconfirmed" as ChargeTreatment,
      amount: null,
      reason: "",
    };
    const update = (v: Partial<typeof value>) =>
      detail({ charges: { ...d!.charges, [key]: { ...value, ...v } } });
    return (
      <div className="pi-charge-treatment" key={key}>
        <div>
          <strong>{label}</strong>
          <small>{basis}</small>
        </div>
        <Field label={`${label} treatment`}>
          <select
            value={value.treatment}
            onChange={(e) =>
              update({ treatment: e.target.value as ChargeTreatment })
            }
          >
            {[
              "Unconfirmed",
              "Included",
              "Not applicable",
              "Fixed",
              "At actuals",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        {value.treatment === "Fixed" ? (
          <Field label={`${label} rate (INR)`}>
            <input
              type="number"
              min={0}
              max={99999999}
              step={0.01}
              value={value.amount ?? ""}
              onChange={(e) =>
                update({
                  amount: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </Field>
        ) : (
          <p>
            {value.treatment === "At actuals"
              ? "Amount remains unresolved until actual charges are recorded."
              : value.treatment === "Included" ||
                  value.treatment === "Not applicable"
                ? "No additional charge; confirmation required."
                : "Confirm the supplier's treatment."}
          </p>
        )}
        <Field label={`${label} confirmation`}>
          <input
            maxLength={500}
            value={value.reason}
            placeholder="Supplier quote / inclusion / approval reference"
            onChange={(e) => update({ reason: e.target.value })}
          />
        </Field>
      </div>
    );
  };
  const airport = card?.id === "rc-air-2026",
    hire = card?.id === "rc-kerala-private-hire";
  const hasGala =
    config &&
    Array.from(
      { length: Math.max(0, config.endDay - config.startDay) },
      (_, i) => dateAt(p.start, config.startDay + i - 1),
    ).some((date) => date === "2026-12-24" || date === "2026-12-31");
  const sourcePicker = (
    <div className="pi-cost-source-picker">
      <Field label="Vendor rate card">
        <select
          value={source}
          disabled={operations(p).archived}
          onChange={(e) => {
            setSource(e.target.value);
            const selected = vendorCards.find((c) => c.id === e.target.value);
            setConfig(
              selected
                ? selected.type === "Stay"
                  ? initialHotelRate(p, s, day, selected)
                  : newVendorCosting(p, s, day, selected)
                : undefined,
            );
            onDirtyChange(true);
          }}
        >
          <option value="">Existing / manual quote</option>
          {detailedCards
            .filter((c) => c.type === s.type)
            .map((c) => (
              <option value={c.id} key={c.id}>
                {c.vendor} · {c.title} · v{c.version}
              </option>
            ))}
          {legacy ? (
            <option value={saved.cardId}>
              {card?.title} · existing snapshot
            </option>
          ) : null}
        </select>
      </Field>
      <p>
        Reference snapshots from the supplied vendor cards. Supplier
        confirmation is recorded per service.
      </p>
    </div>
  );
  if (legacy)
    return (
      <div className="pi-detailed-editor">
        {sourcePicker}
        <VendorCostEditor
          p={p}
          s={s}
          day={day}
          onPatch={onPatch}
          onCancel={onCancel}
          onDirtyChange={onDirtyChange}
          manualEditor={manualEditor}
        />
      </div>
    );
  if (!card || !config || !draft || !result || !d)
    return (
      <div className="pi-detailed-editor">
        {sourcePicker}
        {manualEditor}
      </div>
    );
  return (
    <div className="pi-detailed-editor">
      {sourcePicker}
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          const o = operations(p);
          onPatch(
            {
              days: p.days.map((day) => ({
                ...day,
                services: day.services.map((v) =>
                  v.id === s.id
                    ? {
                        ...v,
                        price: result.sell,
                        cost: result.supplierTotal,
                        optional,
                        vendorName: card.vendor,
                        vendorId: `rate-card:${card.id}`,
                        inventoryItemId: `${card.code}:v${card.version}`,
                      }
                    : v,
                ),
              })),
              operations: {
                ...o,
                costings: { ...o.costings, [s.id]: draft },
                rates: {
                  ...o.rates,
                  [s.id]: result.issues.length
                    ? "Unpriced"
                    : draft.noCharge
                      ? "Included at no charge"
                      : "Priced",
                },
                facts: {
                  ...o.facts,
                  [s.id]: {
                    quantity: card.type === "Stay" ? p.rooms || 1 : 1,
                    basis: "Total",
                    startDay: draft.startDay,
                    endDay: draft.endDay,
                    roomType: card.type === "Stay" ? draft.roomType : "",
                    mealPlan: card.type === "Stay" ? draft.mealPlan : "",
                    pickup: card.type === "Transfer" ? d.pickup : "",
                    dropoff: card.type === "Transfer" ? d.dropoff : "",
                    confirmation: result.issues.length
                      ? "To confirm"
                      : "Confirmed",
                  },
                },
              },
            },
            `Saved costing: ${s.title} · ${costingStatus(result)}`,
          );
          onDirtyChange(false);
          onCancel();
        }}
      >
        <fieldset disabled={operations(p).archived}>
          <div className="pi-linked-rate">
            <Icon name="receipt" />
            <div>
              <strong>{card.title}</strong>
              <p>
                {card.vendor} · {card.code} · v{card.version}
              </p>
              <small>
                Valid {dateLabel(card.from)}–{dateLabel(card.to)} · INR ·
                Reference snapshot
              </small>
            </div>
            <a
              href={`${referenceOrigin}?view=rate&id=${encodeURIComponent(card.id)}`}
              target="_blank"
              rel="noreferrer"
            >
              View rate card <Icon name="arrow-right" size="sm" />
            </a>
          </div>
          <section
            className="pi-requirements"
            aria-label="Service costing requirements"
          >
            <header>
              <span className="pi-cost-eyebrow">01 · Requirements</span>
              <h4>
                {card.type === "Stay"
                  ? "Rooms, nights & guests"
                  : card.type === "Transfer"
                    ? "Journey & billing basis"
                    : card.type === "Visa"
                      ? "Application & applicants"
                      : "Participants & session"}
              </h4>
            </header>
            <div className="pi-cost-field-grid">
              {card.type !== "Visa"
                ? days(
                    card.type === "Stay" ? "Check-in day" : "Service day",
                    "startDay",
                  )
                : null}
              {card.type === "Stay" ? (
                <>
                  {days("Checkout day", "endDay")}
                  <Field label="Room type">
                    <select
                      value={config.roomType}
                      onChange={(e) => patch({ roomType: e.target.value })}
                    >
                      {accommodationRooms.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Meal plan">
                    <select
                      value={config.mealPlan}
                      onChange={(e) => patch({ mealPlan: e.target.value })}
                    >
                      {accommodationMeals.map((v, i) => (
                        <option value={v} key={v}>
                          {v} ·{" "}
                          {
                            [
                              "Room only",
                              "With breakfast",
                              "Breakfast + one meal",
                              "All meals",
                            ][i]
                          }
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              ) : null}
              {card.type === "Transfer" ? (
                <>
                  <Field label="Transport pricing method">
                    <select
                      value={d.method}
                      onChange={(e) => {
                        const method = e.target.value as TransportMethod;
                        const whole = method === "Whole trip";
                        patch({
                          detail: { ...d, method },
                          ...(whole
                            ? {
                                vehicle: "Van",
                                route: "3-day Kerala circuit",
                                endDay: Math.min(
                                  p.days.length,
                                  config.startDay + 2,
                                ),
                              }
                            : {}),
                          ...(["Local", "One way"].includes(method)
                            ? { endDay: config.startDay }
                            : {}),
                        });
                      }}
                    >
                      {(airport
                        ? ["One way"]
                        : hire
                          ? [
                              "Local",
                              "One way",
                              "Outstation",
                              "Daily hire",
                              "Whole trip",
                            ]
                          : ["Local", "One way"]
                      ).map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Vehicle category">
                    <select
                      value={config.vehicle}
                      onChange={(e) => patch({ vehicle: e.target.value })}
                    >
                      {(airport ? airportVehicles : standardVehicles)
                        .filter(
                          (v) => d.method !== "Whole trip" || v.name === "Van",
                        )
                        .map((v) => (
                          <option value={v.name} key={v.name}>
                            {v.name}
                            {v.seats
                              ? ` · ${v.seats} seats`
                              : " · capacity to confirm"}
                          </option>
                        ))}
                    </select>
                  </Field>
                  {["Outstation", "Daily hire", "Whole trip"].includes(d.method)
                    ? days("End day · inclusive", "endDay")
                    : null}
                  {d.method === "Local" ? (
                    <Field label="Included package">
                      <select
                        value={config.package}
                        onChange={(e) => {
                          const pack = transportPackages.find(
                            (p) => p.name === e.target.value,
                          )!;
                          patch({
                            package: pack.name,
                            hours: pack.hours,
                            km: pack.km,
                          });
                        }}
                      >
                        {transportPackages.map((v) => (
                          <option key={v.name}>{v.name}</option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                  {d.method === "One way" ? (
                    <Field label="Directional route">
                      <select
                        value={config.route}
                        onChange={(e) => patch({ route: e.target.value })}
                      >
                        {(airport ? airportRoutes : transportRoutes).map(
                          (v) => (
                            <option key={v.name}>{v.name}</option>
                          ),
                        )}
                      </select>
                    </Field>
                  ) : null}
                  {d.method === "Whole trip" ? (
                    <Field label="Circuit">
                      <input value="3-day Kerala circuit · Van" readOnly />
                    </Field>
                  ) : null}
                  {text("Pickup location", "pickup")}
                  {text("Final drop location", "dropoff")}
                  <Field label="Pickup time">
                    <input
                      type="time"
                      value={config.pickupTime}
                      onChange={(e) => patch({ pickupTime: e.target.value })}
                    />
                  </Field>
                  {numeric("Passengers", "participants", 1, 100)}
                  {numeric("Vehicles", "units", 1, 100)}
                  {detailNumber("Guide / staff seats", "staffSeats", 100)}
                  {detailNumber("Bags", "bags", 1000)}
                  {detailNumber(
                    "Confirmed luggage capacity / vehicle",
                    "bagsPerVehicle",
                    1000,
                  )}
                  {airport
                    ? detailNumber(
                        "Confirmed seats / vehicle",
                        "seatsPerVehicle",
                        100,
                      )
                    : null}
                  {["Local", "One way"].includes(d.method)
                    ? numeric("Booked trips / packages", "sessions", 1, 100)
                    : numeric(
                        "Pickup count · pickup-based charges",
                        "sessions",
                        1,
                        100,
                      )}
                  {["Local", "One way", "Outstation"].includes(d.method)
                    ? numeric(
                        d.method === "Outstation"
                          ? "First-day planned km"
                          : "Planned km",
                        "km",
                        0,
                      )
                    : null}
                  {d.method === "Local"
                    ? numeric("Planned hours", "hours", 0, 24)
                    : null}
                  {d.method === "Outstation"
                    ? detailNumber(
                        "Supplier minimum km / day · 0 if none",
                        "minimumKmPerDay",
                      )
                    : null}
                  {detailNumber("Waiting minutes", "waitingMinutes", 10000)}
                  {detailNumber("Additional stops", "stops", 100)}
                </>
              ) : null}
              {card.type === "Experience" ? (
                <>
                  <Field label="Activity pricing option">
                    <select
                      value={config.option}
                      onChange={(e) => {
                        const option = activityPricing.find(
                          (v) => v.id === e.target.value,
                        )!;
                        patch({
                          option: option.id,
                          units: option.capacity
                            ? Math.ceil(config.participants / option.capacity)
                            : 1,
                        });
                      }}
                    >
                      {activityPricing.map((v) => (
                        <option value={v.id} key={v.id}>
                          {v.name} ·{" "}
                          {v.basis === "person"
                            ? "per person"
                            : `per unit · ${v.capacity} place(s)`}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {numeric("Booked sessions", "sessions", 1, 100)}
                  {config.option !== "guided"
                    ? numeric("Supplier units", "units", 1, 100)
                    : null}
                  {text(
                    "Requested session",
                    "requestedSession",
                    "For example, 09:00 · 2-hour session",
                  )}
                </>
              ) : null}
              {card.type === "Visa" ? (
                <>
                  <Field label="Application date">
                    <input
                      type="date"
                      value={d.applicationDate}
                      onChange={(e) =>
                        detail({ applicationDate: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Visa product">
                    <select
                      value={config.option}
                      onChange={(e) => patch({ option: e.target.value })}
                    >
                      {visaProducts.map((v) => (
                        <option value={v.id} key={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Passport nationality">
                    <select
                      value={d.nationality}
                      onChange={(e) => detail({ nationality: e.target.value })}
                    >
                      <option value="">Select nationality</option>
                      <option>Indian</option>
                      <option>Other</option>
                    </select>
                  </Field>
                  {text(
                    "Application country",
                    "applyFrom",
                    "Country where the case is submitted",
                  )}
                  {numeric("Applicants", "participants", 1, 100)}
                </>
              ) : null}
            </div>
            {card.type === "Transfer" &&
            d.method === "Outstation" &&
            config.endDay > config.startDay ? (
              <div className="pi-room-groups">
                <h5>Distance by day</h5>
                {Array.from(
                  { length: config.endDay - config.startDay + 1 },
                  (_, i) => config.startDay + i,
                ).map((day) => (
                  <Field key={day} label={`Day ${day} planned km`}>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={
                        d.dailyUsage[String(day)]?.km ??
                        (day === config.startDay ? config.km : 0)
                      }
                      onChange={(e) =>
                        detail({
                          dailyUsage: {
                            ...d.dailyUsage,
                            [String(day)]: {
                              km: Number(e.target.value),
                              hours: d.dailyUsage[String(day)]?.hours || 0,
                            },
                          },
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
            ) : null}
            {card.type === "Stay" ? (
              <>
                <div className="pi-room-groups">
                  <h5>
                    {p.rooms || 1} room(s) · {config.endDay - config.startDay}{" "}
                    occupied night(s)
                  </h5>
                  {operations(p).rooms.map((room, index) => (
                    <div className="pi-guest-room" key={room.id}>
                      <strong>
                        Room {index + 1}
                        <small>
                          {room.adults} adults · {room.childAges.length}{" "}
                          children · {room.infants} infants
                        </small>
                      </strong>
                      <div>
                        {room.childAges.map((age, i) =>
                          age >= 12 ? (
                            <p key={i}>
                              Child {i + 1}, age {age}: supplier adult band
                              (12+). Two guests aged 12+ are included per room;
                              additional guests use the extra-adult bed charge.
                            </p>
                          ) : (
                            <Field
                              key={i}
                              label={`Room ${index + 1} · child ${i + 1}, age ${age} · bed`}
                            >
                              <select
                                value={
                                  config.beds[`${room.id}:${i}`] ||
                                  (age <= 5
                                    ? "Sharing existing bed"
                                    : room.childBeds)
                                }
                                onChange={(e) =>
                                  patch({
                                    beds: {
                                      ...config.beds,
                                      [`${room.id}:${i}`]: e.target.value as
                                        | "With bed"
                                        | "Without bed"
                                        | "Sharing existing bed",
                                    },
                                  })
                                }
                              >
                                <option>With bed</option>
                                <option>Without bed</option>
                                <option>Sharing existing bed</option>
                              </select>
                            </Field>
                          ),
                        )}
                        {!room.childAges.length ? (
                          <p>
                            Two guests aged 12+ are included. Extra adult limits
                            apply per room.
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  <p>
                    Change the party and room allocation using Rooms &
                    travelers. Supplier child bands are applied to the saved
                    ages.
                  </p>
                </div>
                <div className="pi-weekend-rule">
                  <Icon name="alert-circle" />
                  <div>
                    <strong>Weekend rule needs an authoritative source</strong>
                    <p>
                      The reference table says Fri/Sat; its test calculation
                      says Sat/Sun. Confirm the supplier rule before pricing
                      affected nights.
                    </p>
                    <div className="pi-cost-field-grid">
                      <Field label="Confirmed weekend days">
                        <select
                          value={d.weekendRule}
                          onChange={(e) =>
                            detail({
                              weekendRule: e.target
                                .value as DetailedCosting["weekendRule"],
                            })
                          }
                        >
                          <option>Unconfirmed</option>
                          <option>Fri/Sat</option>
                          <option>Sat/Sun</option>
                        </select>
                      </Field>
                      {text("Weekend rule confirmation", "weekendEvidence")}
                    </div>
                  </div>
                </div>
                {hasGala ? (
                  <div className="pi-cost-field-grid">
                    {detailNumber("Gala-paying adults", "galaAdults", 100)}
                    {check(
                      "Supplier confirmed gala treatment for children / infants",
                      "galaChildrenConfirmed",
                    )}
                  </div>
                ) : null}
                <details className="pi-cost-details">
                  <summary>Supplements & linked services</summary>
                  <p>
                    Mandatory gala charges apply automatically on occupied gala
                    nights. Selected services below add their own quantity and
                    basis.
                  </p>
                  <div className="pi-cost-extras">
                    {accommodationExtras.map((extra) => (
                      <div key={extra.id}>
                        {
                          <Field
                            label={`${extra.label} · ${extra.basis} quantity`}
                          >
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={config.extras[extra.id] || 0}
                              onChange={(e) =>
                                patch({
                                  extras: {
                                    ...config.extras,
                                    [extra.id]: Number(e.target.value),
                                  },
                                })
                              }
                            />
                          </Field>
                        }
                        <small>
                          {extra.rate === null
                            ? "Rate not supplied"
                            : `${money(extra.rate)} / ${extra.basis}`}
                        </small>
                        {extra.minAdults && config.extras[extra.id] ? (
                          <Field
                            label={`${extra.label} · participating adults`}
                          >
                            <input
                              type="number"
                              min={extra.minAdults}
                              max={100}
                              value={d.extraAdults[extra.id] || 0}
                              onChange={(e) =>
                                detail({
                                  extraAdults: {
                                    ...d.extraAdults,
                                    [extra.id]: Number(e.target.value),
                                  },
                                })
                              }
                            />
                          </Field>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </details>
              </>
            ) : null}
            {card.type === "Experience" ? (
              <>
                <div className="pi-participant-groups">
                  <h5>Participating travelers · {config.participants}</h5>
                  <p>
                    The Everyone rate applies to all age groups on this card.
                    Capacity determines supplier units separately.
                  </p>
                  {d.participantGroups.map((g, i) => (
                    <div className="pi-participant-row" key={g.id}>
                      <Field label={`Group ${i + 1} category`}>
                        <select
                          value={g.category}
                          onChange={(e) =>
                            detail({
                              participantGroups: d.participantGroups.map((v) =>
                                v.id === g.id
                                  ? { ...v, category: e.target.value }
                                  : v,
                              ),
                            })
                          }
                        >
                          {["Everyone", "Adults", "Children", "Infants"].map(
                            (v) => (
                              <option key={v}>{v}</option>
                            ),
                          )}
                        </select>
                      </Field>
                      <Field label={`Group ${i + 1} age (optional)`}>
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={g.age ?? ""}
                          onChange={(e) =>
                            detail({
                              participantGroups: d.participantGroups.map((v) =>
                                v.id === g.id
                                  ? {
                                      ...v,
                                      age:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                    }
                                  : v,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={`Group ${i + 1} count`}>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={g.count}
                          onChange={(e) => {
                            const groups = d.participantGroups.map((v) =>
                              v.id === g.id
                                ? { ...v, count: Number(e.target.value) }
                                : v,
                            );
                            patch({
                              participants: groups.reduce(
                                (n, v) => n + v.count,
                                0,
                              ),
                              detail: { ...d, participantGroups: groups },
                            });
                          }}
                        />
                      </Field>
                      <Button
                        size="sm"
                        aria-label={`Remove participant group ${i + 1}`}
                        disabled={d.participantGroups.length === 1}
                        onClick={() => {
                          const groups = d.participantGroups.filter(
                            (v) => v.id !== g.id,
                          );
                          patch({
                            participants: groups.reduce(
                              (n, v) => n + v.count,
                              0,
                            ),
                            detail: { ...d, participantGroups: groups },
                          });
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    leadingIcon="plus"
                    onClick={() =>
                      detail({
                        participantGroups: [
                          ...d.participantGroups,
                          {
                            id: uid(),
                            category: "Everyone",
                            age: null,
                            count: 0,
                          },
                        ],
                      })
                    }
                  >
                    Add participant group
                  </Button>
                </div>
                <div className="pi-cost-options">
                  {check(
                    "Transfer already costed elsewhere",
                    "transferCostedElsewhere",
                  )}
                  <label className="ph-check">
                    <input
                      type="checkbox"
                      checked={!!config.extras.transfer}
                      onChange={(e) =>
                        patch({
                          extras: {
                            ...config.extras,
                            transfer: e.target.checked ? 1 : 0,
                          },
                        })
                      }
                    />
                    This activity requires a transfer
                  </label>
                </div>
                <p>
                  Booked sessions are billable quantities. Session duration is
                  recorded in the requested session and is not an automatic
                  price multiplier.
                </p>
              </>
            ) : null}
            {card.type === "Visa" ? (
              <div className="pi-cost-options">
                {check(
                  "Add express processing · ₹4,500 per applicant",
                  "express",
                )}
                <p>
                  Indian passports only. Fees use the application date, which
                  can precede the trip. All fee components remain separate in
                  the calculation.
                </p>
              </div>
            ) : null}
            {card.type === "Transfer" ? (
              <details className="pi-cost-details" open={airport}>
                <summary>Charge treatments & inclusions</summary>
                {airport
                  ? Object.entries(airportChargeNames).map(([key, label]) =>
                      charge(key, label, "Per vehicle-transfer"),
                    )
                  : null}
                {d.method === "Outstation"
                  ? charge(
                      "driver",
                      "Driver allowance",
                      "Per vehicle-day; confirm the rate or included treatment",
                    )
                  : null}
                {d.method === "Daily hire"
                  ? charge(
                      "daily-inclusions",
                      "Daily hire fuel/driver/toll inclusion",
                      "Per vehicle-day; confirm inclusions",
                    )
                  : null}
                {d.stops && !airport
                  ? charge("stops", "Additional stops", "Per stop per vehicle")
                  : null}
                {d.waitingMinutes
                  ? charge("waiting", "Waiting", "Per vehicle-minute")
                  : null}
                {!airport &&
                !["Outstation", "Daily hire"].includes(d.method) &&
                !d.stops &&
                !d.waitingMinutes ? (
                  <p>
                    Night pickup applies automatically at 22:00–06:00. Local
                    excess usage and missing supplier charges remain unresolved
                    until confirmed.
                  </p>
                ) : null}
              </details>
            ) : null}
          </section>
          {result.missing.filter((x) => !x.key.startsWith("charge:")).length ||
          Object.keys(config.overrides).length ? (
            <details
              className="pi-cost-details"
              open={
                !!result.missing.filter((x) => !x.key.startsWith("charge:"))
                  .length
              }
            >
              <summary>Confirmed rate overrides</summary>
              <p>
                An override changes this service quote only. Record the
                supplier's rate and reason; zero requires explicit confirmation.
              </p>
              {[
                ...new Map(
                  [
                    ...result.missing.filter(
                      (x) => !x.key.startsWith("charge:"),
                    ),
                    ...Object.keys(config.overrides).map((key) => ({
                      key,
                      label:
                        result.rows.find((r) => r.key === key)?.label ||
                        result.missing.find((r) => r.key === key)?.label ||
                        key,
                    })),
                  ].map((x) => [x.key, x]),
                ).values(),
              ].map((row) => (
                <div className="pi-cost-field-grid" key={row.key}>
                  <Field label={`${row.label} · override rate (INR)`}>
                    <input
                      type="number"
                      min={0}
                      max={99999999}
                      step={0.01}
                      value={config.overrides[row.key]?.amount ?? ""}
                      onChange={(e) => {
                        const overrides = { ...config.overrides };
                        if (e.target.value === "") delete overrides[row.key];
                        else
                          overrides[row.key] = {
                            amount: Number(e.target.value),
                            reason: overrides[row.key]?.reason || "",
                          };
                        patch({ overrides });
                      }}
                    />
                  </Field>
                  <Field label={`${row.label} · override reason`}>
                    <input
                      maxLength={500}
                      disabled={!config.overrides[row.key]}
                      value={config.overrides[row.key]?.reason || ""}
                      onChange={(e) =>
                        patch({
                          overrides: {
                            ...config.overrides,
                            [row.key]: {
                              ...config.overrides[row.key],
                              reason: e.target.value,
                            },
                          },
                        })
                      }
                    />
                  </Field>
                </div>
              ))}
            </details>
          ) : null}
          <details className="pi-cost-details">
            <summary>Additional negotiated charges</summary>
            {config.adjustments.map((v, i) => (
              <div className="pi-negotiated-charge" key={v.id}>
                <Field label={`Charge ${i + 1} description / reference`}>
                  <input
                    maxLength={160}
                    value={v.label}
                    onChange={(e) =>
                      patch({
                        adjustments: config.adjustments.map((x) =>
                          x.id === v.id ? { ...x, label: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </Field>
                <Field label={`Charge ${i + 1} unit amount (INR)`}>
                  <input
                    type="number"
                    min={0}
                    max={99999999}
                    value={v.amount}
                    onChange={(e) =>
                      patch({
                        adjustments: config.adjustments.map((x) =>
                          x.id === v.id
                            ? { ...x, amount: Number(e.target.value) }
                            : x,
                        ),
                      })
                    }
                  />
                </Field>
                <Field label={`Charge ${i + 1} quantity`}>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={v.quantity}
                    onChange={(e) =>
                      patch({
                        adjustments: config.adjustments.map((x) =>
                          x.id === v.id
                            ? { ...x, quantity: Number(e.target.value) }
                            : x,
                        ),
                      })
                    }
                  />
                </Field>
                <Button
                  size="sm"
                  aria-label={`Remove charge ${i + 1}`}
                  onClick={() =>
                    patch({
                      adjustments: config.adjustments.filter(
                        (x) => x.id !== v.id,
                      ),
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              onClick={() =>
                patch({
                  adjustments: [
                    ...config.adjustments,
                    { id: uid(), label: "", amount: 0, quantity: 1 },
                  ],
                })
              }
              leadingIcon="plus"
            >
              Add negotiated charge
            </Button>
          </details>
          <section className="pi-supplier-commercial">
            <h4>Supplier tax & agency selling price</h4>
            <div className="pi-cost-field-grid">
              <Field label="Supplier tax treatment">
                <select
                  value={config.taxBasis}
                  onChange={(e) =>
                    patch({
                      taxBasis: e.target.value as VendorCosting["taxBasis"],
                    })
                  }
                >
                  {["Unconfirmed", "Included", "Added", "Not applicable"].map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </Field>
              {config.taxBasis === "Added" || config.taxBasis === "Included" ? (
                <Field label="Supplier tax (%) · leave blank if included without breakdown">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={config.taxPercent ?? ""}
                    onChange={(e) =>
                      patch({
                        taxPercent:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                  />
                </Field>
              ) : null}
              {text("Supplier tax confirmation / policy", "taxEvidence")}
              <Field label="Service selling markup (%)">
                <input
                  type="number"
                  disabled={!!d.sellingOverride || config.noCharge}
                  min={0}
                  max={100}
                  step={0.01}
                  value={config.markup}
                  onChange={(e) => patch({ markup: Number(e.target.value) })}
                />
              </Field>
              <Field label="Negotiated selling total (INR, optional)">
                <input
                  type="number"
                  min={1}
                  max={99999999}
                  step={1}
                  disabled={config.noCharge}
                  placeholder="Use the service markup"
                  value={d.sellingOverride?.amount ?? ""}
                  onChange={(e) =>
                    detail({
                      sellingOverride:
                        e.target.value === ""
                          ? undefined
                          : {
                              amount: Number(e.target.value),
                              reason: d.sellingOverride?.reason || "",
                            },
                    })
                  }
                />
              </Field>
              {d.sellingOverride ? (
                <Field label="Negotiated selling price reason">
                  <input
                    maxLength={500}
                    value={d.sellingOverride.reason}
                    onChange={(e) =>
                      detail({
                        sellingOverride: {
                          ...d.sellingOverride!,
                          reason: e.target.value,
                        },
                      })
                    }
                  />
                </Field>
              ) : null}
            </div>
            <p>
              Supplier tax follows the confirmed source treatment. The service
              markup is applied once to supplier payable; a negotiated total
              replaces that markup calculation. Customer tax is set separately
              in Pricing & terms.
            </p>
            {((p.pricing?.marginMode === "service"
              ? p.pricing.serviceMargins[s.id]
              : p.pricing?.marginPercent) || 0) > 0 &&
            (config.markup > 0 || d.sellingOverride)
              ? check(
                  "Apply the proposal markup in addition to this service markup",
                  "allowAdditionalMarkup",
                )
              : null}
          </section>
          <DetailedCalculation result={result} />
          <section
            className="pi-cost-confirmation"
            aria-label="Costing confirmation"
          >
            <header>
              <span className="pi-cost-eyebrow">03 · Confirmation</span>
              <h4>Ready to use this cost?</h4>
            </header>
            <div className="pi-cost-options">
              {check(
                "Supplier confirmed these rates and charges for this service and location",
                "rateConfirmed",
              )}
              {check(
                card.type === "Experience"
                  ? "Supplier confirmed the requested session"
                  : card.type === "Visa"
                    ? "Vendor confirmed processing for this application"
                    : "Supplier confirmed availability for these dates",
                "availabilityConfirmed",
              )}
            </div>
            {text(
              "Supplier confirmation reference",
              "confirmationReference",
              "Email, quote number or recorded supplier approval",
            )}
            {result.issues.length ? (
              <div
                className="pi-cost-readiness"
                data-blocked={!!result.blocking?.length}
                role="status"
              >
                <strong>
                  {result.blocking?.length
                    ? "Cannot sell with these requirements"
                    : "Items to resolve before finalizing"}
                </strong>
                <ul>
                  {result.issues.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
                <p>
                  You can save this costing as a draft. A customer version
                  remains unavailable until included service costs are resolved.
                </p>
              </div>
            ) : (
              <div className="pi-cost-ready" role="status">
                <Icon name="check-circle" />
                Supplier calculation complete and confirmations recorded.
              </div>
            )}
          </section>
          <div className="pi-cost-options">
            <label className="ph-check">
              <input
                type="checkbox"
                checked={optional}
                onChange={(e) => {
                  setOptional(e.target.checked);
                  onDirtyChange(true);
                }}
              />
              Optional service · exclude from quote
            </label>
            <label className="ph-check">
              <input
                type="checkbox"
                checked={config.noCharge}
                onChange={(e) => patch({ noCharge: e.target.checked })}
              />
              Include at no charge to the customer · supplier cost remains
            </label>
          </div>
          <div className="pi-cost-save-bar">
            <span>
              {result.issues.length
                ? "Draft · unresolved items retained"
                : "Ready · source version retained"}
            </span>
            <Button size="sm" onClick={onCancel}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit">
              Save costing
            </Button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
