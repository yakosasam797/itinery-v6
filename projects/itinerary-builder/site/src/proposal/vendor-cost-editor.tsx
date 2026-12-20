import { changeHotelOptions, initialHotelRate } from "./hotel-rate-model";
import { useState, type ReactNode } from "react";
import { Button, Icon } from "../../../src/index";
import { OperationField as Field } from "./operations-panels";
import { dateAt, dateLabel } from "./direction-model";
import { money, uid, type Service } from "./model";
import { operations, type OperationalProposal } from "./operations-model";
import {
  activityOptions,
  calculateVendorCost,
  costingContext,
  hotelExtras,
  hotelRooms,
  localPackages,
  mealPlans,
  newVendorCosting,
  transferRoutes,
  vehicles,
  vendorCards,
  type BedChoice,
  type CostResult,
  type TaxBasis,
  type VendorCosting,
} from "./vendor-rates";
import "./vendor-costing.css";

export function CostCalculation({ result }: { result: CostResult }) {
  return (
    <div className="pj-calculation">
      <div className="pj-calculation-title">
        <Icon name="receipt" />
        <h4>How this cost is calculated</h4>
        <span>INR</span>
      </div>
      <div
        className="pj-cost-scroll"
        role="region"
        aria-label="Supplier cost calculation"
        tabIndex={0}
      >
        <table>
          <caption className="pt-sr-only">Supplier rate breakdown</caption>
          <thead>
            <tr>
              <th scope="col">Rate component</th>
              <th scope="col">Quantity × rate</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((r, i) => (
              <tr key={`${r.key}-${i}`}>
                <td>
                  {r.label}
                  {r.date ? <small>{dateLabel(r.date)}</small> : null}
                  {r.overridden ? (
                    <small className="pj-override-tag">Manual override</small>
                  ) : null}
                </td>
                <td>
                  {r.quantity} {r.unit} × {money(r.rate)}
                </td>
                <td>{money(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="pj-calculation-totals">
        <div>
          <dt>
            {result.missing.length
              ? "Known supplier subtotal"
              : "Supplier subtotal"}
          </dt>
          <dd>{money(result.subtotal)}</dd>
        </div>
        <div>
          <dt>Supplier tax</dt>
          <dd>
            {result.taxConfirmed ? money(result.supplierTax) : "Not confirmed"}
          </dd>
        </div>
        <div>
          <dt>Supplier payable</dt>
          <dd>
            {money(result.supplierTotal)}
            {result.issues.length ? " · partial" : ""}
          </dd>
        </div>
        <div>
          <dt>
            Service selling price{" "}
            <small>Before additional agency markup and customer tax</small>
          </dt>
          <dd>
            {money(result.sell)}
            {result.issues.length ? " · partial" : ""}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function VendorCostEditor({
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
  onDirtyChange: (value: boolean) => void;
}) {
  const saved = operations(p).costings?.[s.id];
  const [source, setSource] = useState(saved?.cardId || "");
  const [config, setConfig] = useState<VendorCosting | undefined>(saved);
  const [optional, setOptional] = useState(s.optional);
  const card = vendorCards.find((v) => v.id === source);
  const patch = (value: Partial<VendorCosting>) => {
    setConfig((c) => {
      if (!c) return c;
      const next = { ...c, ...value };
      const variantChanged =
        card?.type === "Stay" &&
        (["roomType", "mealPlan", "startDay", "endDay"] as const).some(
          (key) => key in value && value[key] !== c[key],
        );
      return variantChanged ? changeHotelOptions(next, {}) : next;
    });
    onDirtyChange(true);
  };
  const draft = config
    ? { ...config, reviewContext: costingContext(p, s) }
    : undefined;
  const result = draft ? calculateVendorCost(p, s, draft) : undefined;
  const fields = (
    labels: {
      label: string;
      key: "participants" | "adults" | "units" | "sessions" | "hours" | "km";
      min: number;
      max?: number;
    }[],
  ) =>
    labels.map(({ label, key, min, max = 100 }) => (
      <Field label={label} key={key}>
        <input
          type="number"
          min={min}
          max={max}
          step={key === "hours" || key === "km" ? 0.1 : 1}
          required
          value={config?.[key] ?? 0}
          onChange={(e) => patch({ [key]: Number(e.target.value) })}
        />
      </Field>
    ));
  const overrideFields = (key: string, label: string) => (
    <div className="pj-override-fields" key={key}>
      <Field label={`${label} · override rate (INR)`}>
        <input
          type="number"
          min={0}
          max={99999999}
          step={0.01}
          placeholder="Rate not supplied"
          value={config?.overrides[key]?.amount ?? ""}
          onChange={(e) => {
            const overrides = { ...config!.overrides };
            if (e.target.value === "") delete overrides[key];
            else
              overrides[key] = {
                amount: Number(e.target.value),
                reason: overrides[key]?.reason || "",
              };
            patch({ overrides });
          }}
        />
      </Field>
      <Field label={`${label} · override reason`}>
        <input
          disabled={!config?.overrides[key]}
          maxLength={500}
          placeholder="Supplier confirmation or negotiated rate"
          value={config?.overrides[key]?.reason || ""}
          onChange={(e) =>
            patch({
              overrides: {
                ...config!.overrides,
                [key]: { ...config!.overrides[key], reason: e.target.value },
              },
            })
          }
        />
      </Field>
    </div>
  );
  return (
    <div className="pj-vendor-editor">
      <div className="pj-source-picker">
        <Field label="Vendor rate card">
          <select
            value={source}
            disabled={operations(p).archived}
            onChange={(e) => {
              const id = e.target.value;
              setSource(id);
              const next = vendorCards.find((c) => c.id === id);
              setConfig(next ? newVendorCosting(p, s, day, next) : undefined);
              onDirtyChange(true);
            }}
          >
            <option value="">Existing / manual rate</option>
            {vendorCards
              .filter((c) => c.type === s.type && !c.detailed)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.vendor} · {c.title} · v{c.version}
                </option>
              ))}
          </select>
        </Field>
        <p>
          Example vendor CRM records transcribed from your rate cards. No live
          CRM is connected.
        </p>
      </div>
      {!card || !config || !draft || !result ? (
        manualEditor
      ) : (
        <form
          className="pj-cost-editor-form"
          onSubmit={(e) => {
            e.preventDefault();
            const o = operations(p);
            onPatch(
              {
                days: p.days.map((d) => ({
                  ...d,
                  services: d.services.map((v) =>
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
                      quantity: 1,
                      basis: "Total",
                      startDay: draft.startDay,
                      endDay: draft.endDay,
                      roomType: card.type === "Stay" ? draft.roomType : "",
                      mealPlan: card.type === "Stay" ? draft.mealPlan : "",
                      pickup:
                        card.type === "Transfer" && draft.mode === "One way"
                          ? draft.route.split(" → ")[0]
                          : "",
                      dropoff:
                        card.type === "Transfer" && draft.mode === "One way"
                          ? draft.route.split(" → ")[1]
                          : "",
                      confirmation: "To confirm",
                    },
                  },
                },
              },
              `Saved vendor costing: ${s.title}${result.issues.length ? " · needs confirmation" : ""}`,
            );
            onDirtyChange(false);
            onCancel();
          }}
        >
          <fieldset disabled={operations(p).archived}>
            <div className="pj-source-record">
              <span className="pi-mini-icon">
                <Icon name="receipt" />
              </span>
              <div>
                <strong>{card.title}</strong>
                <p>
                  {card.code} · Version {card.version} · INR
                </p>
                <small>
                  Valid {dateLabel(card.from)} – {dateLabel(card.to)}
                </small>
              </div>
              <span className="pj-source-chip">Example CRM</span>
            </div>
            <div className="pj-cost-fields">
              <Field
                label={card.type === "Stay" ? "Check-in day" : "Service day"}
              >
                <select
                  value={config.startDay}
                  onChange={(e) => {
                    const startDay = Number(e.target.value);
                    patch({
                      startDay,
                      endDay:
                        card.type === "Stay"
                          ? Math.min(
                              p.days.length,
                              Math.max(startDay + 1, config.endDay),
                            )
                          : startDay,
                    });
                  }}
                >
                  {p.days.map((d, i) => (
                    <option value={i + 1} key={d.id}>
                      Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                    </option>
                  ))}
                </select>
              </Field>
              {card.type === "Stay" ? (
                <Field label="Checkout day">
                  <select
                    value={config.endDay}
                    onChange={(e) => patch({ endDay: Number(e.target.value) })}
                  >
                    {p.days.map((d, i) => (
                      <option
                        key={d.id}
                        value={i + 1}
                        disabled={i + 1 <= config.startDay}
                      >
                        Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
              {card.type === "Stay" ? (
                <>
                  <Field label="Room type">
                    <select
                      value={config.roomType}
                      onChange={(e) => patch({ roomType: e.target.value })}
                    >
                      {hotelRooms.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Meal plan">
                    <select
                      value={config.mealPlan}
                      onChange={(e) => patch({ mealPlan: e.target.value })}
                    >
                      {mealPlans.map((v, i) => (
                        <option key={v} value={v}>
                          {v} ·{" "}
                          {["Breakfast", "Breakfast + dinner", "All meals"][i]}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              ) : null}
              {card.type === "Experience" ? (
                <>
                  {card.id !== "hill-walk" ? (
                    <Field label="Activity pricing option">
                      <select
                        value={config.option}
                        onChange={(e) => {
                          const v = activityOptions.find(
                            (v) => v.id === e.target.value,
                          )!;
                          patch({
                            option: v.id,
                            units: v.capacity
                              ? Math.ceil(config.participants / v.capacity)
                              : config.units,
                          });
                        }}
                      >
                        {activityOptions.map((v) => (
                          <option value={v.id} key={v.id}>
                            {v.label} · per {v.basis}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                  {fields([
                    { label: "Participants", key: "participants", min: 1 },
                    { label: "Participating adults", key: "adults", min: 0 },
                    { label: "Sessions", key: "sessions", min: 1 },
                    ...(activityOptions.find((v) => v.id === config.option)
                      ?.basis === "unit"
                      ? [
                          {
                            label: "Supplier units",
                            key: "units" as const,
                            min: 1,
                          },
                        ]
                      : []),
                  ])}
                </>
              ) : null}
              {card.type === "Transfer" ? (
                <>
                  <Field label="Transport rate type">
                    <select
                      value={config.mode}
                      onChange={(e) =>
                        patch({ mode: e.target.value as VendorCosting["mode"] })
                      }
                    >
                      <option>One way</option>
                      <option>Local</option>
                    </select>
                  </Field>
                  <Field label="Vehicle type">
                    <select
                      value={config.vehicle}
                      onChange={(e) => patch({ vehicle: e.target.value })}
                    >
                      {vehicles.map((v) => (
                        <option value={v.name} key={v.name}>
                          {v.name} · {v.seats} seats
                        </option>
                      ))}
                    </select>
                  </Field>
                  {config.mode === "Local" ? (
                    <Field label="Local package">
                      <select
                        value={config.package}
                        onChange={(e) => {
                          const v = localPackages.find(
                            (v) => v.label === e.target.value,
                          )!;
                          patch({ package: v.label, hours: v.hours, km: v.km });
                        }}
                      >
                        {localPackages.map((v) => (
                          <option key={v.label}>{v.label}</option>
                        ))}
                      </select>
                    </Field>
                  ) : (
                    <Field label="Transfer route">
                      <select
                        value={config.route}
                        onChange={(e) => patch({ route: e.target.value })}
                      >
                        {transferRoutes.map((v) => (
                          <option key={v.label}>{v.label}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {fields([
                    { label: "Passengers", key: "participants", min: 1 },
                    { label: "Vehicles", key: "units", min: 1 },
                    { label: "Trips / pickups", key: "sessions", min: 1 },
                    ...(config.mode === "Local"
                      ? [
                          {
                            label: "Hours per trip",
                            key: "hours" as const,
                            min: 0,
                            max: 1000,
                          },
                          {
                            label: "Distance per trip (km)",
                            key: "km" as const,
                            min: 0,
                            max: 100000,
                          },
                        ]
                      : []),
                  ])}
                  <Field label="Pickup time">
                    <input
                      type="time"
                      required
                      value={config.pickupTime}
                      onChange={(e) => patch({ pickupTime: e.target.value })}
                    />
                  </Field>
                </>
              ) : null}
            </div>
            {card.type === "Stay" ? (
              <section className="pj-room-costing">
                <div className="pj-cost-section-heading">
                  <h4>Rooms & guest charges</h4>
                  <span>
                    {operations(p).rooms.length} rooms ·{" "}
                    {Math.max(0, config.endDay - config.startDay)} nights
                  </span>
                </div>
                <p className="pj-cost-hint">
                  Double occupancy is included. Guest ages use this supplier’s
                  bands: 0–4, 5–11 and 12+. Bed charges apply to every night and
                  all meal plans.
                </p>
                {operations(p).rooms.map((room, i) => (
                  <div className="pj-room-row" key={room.id}>
                    <strong>
                      Room {i + 1}
                      <small>
                        {room.adults} adults · {room.childAges.length} children
                        · {room.infants} infants
                      </small>
                    </strong>
                    <div>
                      {room.childAges.map((age, index) =>
                        age < 12 ? (
                          <Field
                            key={index}
                            label={`Room ${i + 1} · child ${index + 1}, age ${age}`}
                          >
                            <select
                              value={
                                config.beds[`${room.id}:${index}`] ||
                                (age <= 4
                                  ? "Sharing existing bed"
                                  : room.childBeds)
                              }
                              onChange={(e) =>
                                patch({
                                  beds: {
                                    ...config.beds,
                                    [`${room.id}:${index}`]: e.target
                                      .value as BedChoice,
                                  },
                                })
                              }
                            >
                              <option>With bed</option>
                              <option>Without bed</option>
                              {age <= 4 ? (
                                <option>Sharing existing bed</option>
                              ) : null}
                            </select>
                          </Field>
                        ) : (
                          <p key={index}>
                            Child {index + 1}, age {age}: supplier adult rate
                          </p>
                        ),
                      )}
                    </div>
                  </div>
                ))}
                <p className="pj-cost-hint">
                  Manage room allocation from Overview. Heating is added
                  automatically to nights from 1 Nov to 28 Feb.
                </p>
                <details className="pj-source-details">
                  <summary>Optional hotel services & supplements</summary>
                  <div className="pj-cost-fields">
                    {hotelExtras.map((v) => (
                      <Field
                        label={`${v.label} · ${v.basis.toLowerCase()}`}
                        key={v.id}
                      >
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={config.extras[v.id] || 0}
                          onChange={(e) =>
                            patch({
                              extras: {
                                ...config.extras,
                                [v.id]: Number(e.target.value),
                              },
                            })
                          }
                        />
                      </Field>
                    ))}
                  </div>
                  <p className="pj-cost-hint">
                    Enter 0 to exclude. Each quantity is charged once; room and
                    child rates above are nightly. The village walk requires 2
                    adults and permits up to 8 people.
                  </p>
                </details>
              </section>
            ) : null}
            {result.missing.length || Object.keys(config.overrides).length ? (
              <section className="pj-rate-confirmations">
                <h4>Rates needing confirmation</h4>
                <p>
                  Blank rates stay unresolved. Enter a confirmed rate, including
                  an explicit zero for free, and record why it applies.
                </p>
                {[
                  ...new Map(
                    [
                      ...result.missing,
                      ...Object.keys(config.overrides).map((key) => ({
                        key,
                        label:
                          result.rows.find((r) => r.key === key)?.label ||
                          result.missing.find((r) => r.key === key)?.label ||
                          key,
                      })),
                    ].map((v) => [v.key, v]),
                  ).values(),
                ].map((v) => overrideFields(v.key, v.label))}
              </section>
            ) : null}
            <details className="pj-source-details">
              <summary>Additional charges & rate overrides</summary>
              <p className="pj-cost-hint">
                Record charges outside the supplied card. These are included in
                supplier cost.
              </p>
              {config.adjustments.map((a, i) => (
                <div className="pj-adjustment" key={a.id}>
                  <Field label={`Charge ${i + 1} name`}>
                    <input
                      required
                      maxLength={160}
                      value={a.label}
                      onChange={(e) =>
                        patch({
                          adjustments: config.adjustments.map((v) =>
                            v.id === a.id ? { ...v, label: e.target.value } : v,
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
                      step={0.01}
                      required
                      value={a.amount}
                      onChange={(e) =>
                        patch({
                          adjustments: config.adjustments.map((v) =>
                            v.id === a.id
                              ? { ...v, amount: Number(e.target.value) }
                              : v,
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
                      required
                      value={a.quantity}
                      onChange={(e) =>
                        patch({
                          adjustments: config.adjustments.map((v) =>
                            v.id === a.id
                              ? { ...v, quantity: Number(e.target.value) }
                              : v,
                          ),
                        })
                      }
                    />
                  </Field>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove charge ${i + 1}`}
                    onClick={() =>
                      patch({
                        adjustments: config.adjustments.filter(
                          (v) => v.id !== a.id,
                        ),
                      })
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                leadingIcon="plus"
                size="sm"
                onClick={() =>
                  patch({
                    adjustments: [
                      ...config.adjustments,
                      { id: uid(), label: "", amount: 0, quantity: 1 },
                    ],
                  })
                }
              >
                Add supplier charge
              </Button>
              <details className="pj-source-details">
                <summary>Override a supplied rate</summary>
                {[
                  ...new Map(
                    result.rows
                      .filter((r) => !r.key.startsWith("adjustment:"))
                      .map((r) => [r.key, r]),
                  ).values(),
                ].map((r) => overrideFields(r.key, r.label))}
              </details>
            </details>
            <section className="pj-commercial-terms">
              <h4>Supplier tax & selling default</h4>
              <div className="pj-cost-fields">
                <Field label="Supplier tax treatment">
                  <select
                    value={config.taxBasis}
                    onChange={(e) =>
                      patch({
                        taxBasis: e.target.value as TaxBasis,
                        taxPercent:
                          e.target.value === "Not applicable"
                            ? 0
                            : config.taxPercent,
                      })
                    }
                  >
                    {["Unconfirmed", "Added", "Included", "Not applicable"].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
                  </select>
                </Field>
                {config.taxBasis === "Added" ||
                config.taxBasis === "Included" ? (
                  <Field label="Supplier tax (%)">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.01}
                      placeholder="Not supplied"
                      value={config.taxPercent ?? ""}
                      onChange={(e) =>
                        patch({
                          taxPercent:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                ) : null}
                <Field label="Service selling markup (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    required
                    value={config.markup}
                    onChange={(e) => patch({ markup: Number(e.target.value) })}
                  />
                </Field>
              </div>
              <p className="pj-cost-hint">
                The selling markup applies once to supplier payable, including
                supplier tax. Proposal markup and customer tax are applied
                separately in Pricing & terms.
              </p>
            </section>
            <div className="pj-cost-options">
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
                No charge to customer · retain supplier cost
              </label>
            </div>
            <CostCalculation result={result} />
            {result.issues.length ? (
              <div className="pj-cost-issues" role="status">
                <strong>
                  {result.issues.length} costing{" "}
                  {result.issues.length === 1 ? "detail" : "details"} to resolve
                </strong>
                <ul>
                  {result.issues.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
                <p>
                  You can save this draft. The proposal stays awaiting rates
                  until included services are resolved.
                </p>
              </div>
            ) : (
              <p className="pj-cost-ready">
                <Icon name="check-circle" />
                Rate, quantities and supplier tax are complete.
              </p>
            )}
            <details className="pj-source-details">
              <summary>Rate-card scope & source rules</summary>
              <p>
                {card.type === "Stay"
                  ? "Off season: 15 Jun–15 Sep. Season: 16 Sep–30 Nov. Winter rates and date boundaries were not supplied; uncovered nights require confirmation. Extra adult: ₹1,800. Child 5–11 with bed: ₹1,200; without bed: not supplied. Child 0–4 sharing a bed: free. One guest per extra-guest category. Heating: ₹500 per room per night, 1 Nov–28 Feb. Weekday multipliers: all ×1.00, nightly/daily rates only."
                  : card.type === "Transfer"
                    ? "Directional one-way routes and local packages use separate rate rows. Night pickup is ₹500 per pickup, 22:00 inclusive to 06:00 exclusive. Extra-hour and extra-km rates were not supplied. Vehicle seats are checked against passengers."
                    : card.id === "hill-walk"
                      ? "Village walk: ₹1,200 per person. At least 2 adults; maximum group size 8."
                      : "Guided kayak: ₹1,800 per participant, all ages. Kayak rental: ₹2,500 per supplier unit, capacity 1. Tandem kayak: ₹3,600 per supplier unit, capacity 2. Sessions multiply the selected person or unit charge."}
              </p>
              <p>
                Policies, cancellation charges and supplier availability were
                not included in these screenshots. Confirm them with the
                supplier; no booking is made here.
              </p>
            </details>
            <div className="pi-form-actions">
              <Button size="sm" onClick={onCancel}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" type="submit">
                Save costing
              </Button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
