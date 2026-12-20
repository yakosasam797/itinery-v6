import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Icon, toast } from "../../../src/index";
import { Button as DSButton, Checkbox, DataTable, DateField, FormGrid, ItemList, MoneyCell, MoneyField, QuantityField, SelectField, TextField, TextLink } from "@paryatech/ui";
import { dateAt, dateLabel, kindFor, modeFor } from "./direction-model";
import { ItineraryDetailOptions } from "./itinerary-detail-options";
import { money, uid, type Service } from "./model";
import { OperationField as Field } from "./operations-panels";
import { Panel as OverviewPanel, Fact } from "./overview-primitives";
import {
  calculateRate,
  applySelection,
  inventoryOfferings,
  readInventory,
  saveInventory,
  validInventoryImage,
} from "./l-inventory";
import {
  bookingStorageKey,
  createDraftBooking,
  details,
  operations,
  partyIssues,
  partyPatch,
  quoteFor,
  rateState,
  readiness,
  supplierCostFor,
  lineAmount,
} from "./l-model";
import type { OperationTab } from "./operations-model";
import type {
  AssignedRoom,
  DraftBooking,
  FrozenVersion,
  InventoryService,
  OperationalProposal,
  RateSelection,
  Traveller,
} from "./l-types";
import "./l.css";
import { AssigneeField } from "./v4-assignee";
import { currentUser, team } from "./team";
import { v4RateBlockers, v4RateFor, v4RateIssue, v4RatesActive } from "./v4-rate-quotes";
import { commercialSummary } from "./v4o/commercial";
import { addDays, daysBetween } from "../supply/dates";

type Patch = (
  patch: Partial<OperationalProposal>,
  message?: string,
  adjust?: boolean,
) => void;
function persistent<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function useDraft<T>(key: string | null, fallback: () => T) {
  const [value, setValue] = useState<T>(() => key ? persistent(key, fallback()) : fallback());
  const [error, setError] = useState("");
  useEffect(() => {
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      setError("");
    } catch {
      setError(
        "This form draft could not be saved. Free browser storage before leaving.",
      );
    }
  }, [key, value]);
  return [value, setValue, error] as const;
}
function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="pi-panel pl-panel">
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      <div className="pl-panel-body">{children}</div>
    </section>
  );
}

function SetupChoice<T extends string>({ label, value, options, onChange, useDesignSystem }: {
  label: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  useDesignSystem: boolean;
}) {
  return useDesignSystem ? (
    <SelectField label={label} value={value} options={options} onValueChange={(next) => onChange(next as T)} />
  ) : (
    <Field label={label}>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}

export function LSetupForm({
  initial,
  creating = false,
  modal = false,
  onSave,
  onCancel,
  assignee: withAssignee = false,
}: {
  initial: OperationalProposal;
  creating?: boolean;
  /** V4: show the "Assigned to" field. */
  assignee?: boolean;
  onSave: (p: OperationalProposal) => void;
  onCancel: () => void;
  viewport?: boolean;
  modal?: boolean;
}) {
  const key = `parya.l.requirements.${initial.id}`;
  const useDesignSystem = withAssignee || v4RatesActive(initial);
  const [draft, setDraft, error] = useDraft(key, () =>
    structuredClone(initial),
  );
  const [end, setEnd] = useState(
    () =>
      localStorage.getItem(key + ".end") ||
      dateAt(draft.start, draft.days.length - 1),
  );
  useEffect(() => {
    localStorage.setItem(key + ".end", end);
  }, [key, end]);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    // V4: a new proposal starts assigned to the person creating it.
    if (withAssignee && creating && !team.some((m) => m.name === operations(draft).owner))
      setDraft((d) => ({ ...d, operations: { ...operations(d), owner: currentUser.name } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const l = details(draft);
  const patch = (v: Partial<OperationalProposal>) =>
    setDraft((p) => ({ ...p, ...v }));
  const party = (travellers: Traveller[], rooms = l.rooms) =>
    setDraft((p) => ({ ...p, ...partyPatch(p, travellers, rooms) }));
  const changeTraveller = (id: string, v: Partial<Traveller>) =>
    party(l.travellers.map((t) => (t.id === id ? { ...t, ...v } : t)));
  const setRoomCount = (count: number) => {
    if (count < 1 || count > 20) return;
    const rooms = Array.from({ length: count }, (_, i) =>
      l.rooms[i] ? structuredClone(l.rooms[i]) : { id: uid(), travellerIds: [], childBeds: {} },
    );
    for (const t of l.travellers)
      if (!rooms.some((r) => r.travellerIds.includes(t.id)))
        rooms[0].travellerIds.push(t.id);
    party(l.travellers, rooms);
  };
  const moveTraveller = (traveller: Traveller, roomId: string) => {
    const { id } = traveller;
    const current = l.rooms.find((room) => room.travellerIds.includes(id));
    const bed = current?.childBeds[id];
    party(l.travellers, l.rooms.map((room) => {
      const { [id]: _removed, ...childBeds } = room.childBeds;
      return {
        ...room,
        travellerIds: [...room.travellerIds.filter((guest) => guest !== id), ...(room.id === roomId ? [id] : [])],
        childBeds: room.id === roomId && bed ? { ...childBeds, [id]: bed } : childBeds,
      };
    }));
  };
  return (
    <form
      className={`pl-form${modal ? " pl-setup-modal" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        const count =
          Math.round((Date.parse(end) - Date.parse(draft.start)) / 86400000) +
          1;
        if (!Number.isInteger(count) || count < 1 || count > 60) {
          setProblem("Choose a valid trip of 1 to 60 days.");
          return;
        }
        const next = {
          ...draft,
          editMode: creating ? modeFor(draft) : modeFor(initial),
          days: Array.from(
            { length: count },
            (_, i) =>
              draft.days[i] || {
                id: uid(),
                location: draft.destination,
                title: "",
                description: "",
                services: [],
              },
          ),
        };
        if (
          count < initial.days.length &&
          initial.days
            .slice(count)
            .some((d) => d.services.length || d.description)
        ) {
          setProblem(
            "Move or remove content on the final days before shortening this trip.",
          );
          return;
        }
        const errors = partyIssues(next);
        if (errors.length) {
          setProblem(errors.join(" "));
          return;
        }
        onSave(next);
        localStorage.removeItem(key);
        localStorage.removeItem(key + ".end");
      }}
    >
      <div className="pl-setup-fields">
        <div className="pl-grid">
          <Field label="Proposal title">
            <input
              required
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </Field>
          <Field label="Client / lead traveller">
            <input
              required
              value={draft.client}
              onChange={(e) => patch({ client: e.target.value })}
            />
          </Field>
          <Field label="Destination / route">
            <input
              required
              value={draft.destination}
              onChange={(e) => patch({ destination: e.target.value })}
            />
          </Field>
          <Field label="Budget including taxes (INR)">
            <input
              type="number"
              min={0}
              value={l.budget}
              onChange={(e) =>
                patch({ l: { ...l, budget: Number(e.target.value) } })
              }
            />
          </Field>
          <Field label="Departure date">
            <input
              required
              type="date"
              value={draft.start}
              onChange={(e) => patch({ start: e.target.value })}
            />
          </Field>
          <Field label="Return date">
            <input
              required
              type="date"
              min={draft.start}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </Field>
          {withAssignee ? (
            <div className="pl-assignee-field">
              <AssigneeField
                value={operations(draft).owner}
                onChange={(owner) =>
                  patch({ operations: { ...operations(draft), owner } })
                }
              />
            </div>
          ) : null}
        </div>
        {kindFor(draft) === "Trip" ? (
          <ItineraryDetailOptions
            simpleDescription="Day stories and sightseeing, with hotels and travel grouped for the trip."
            value={creating ? modeFor(draft) : modeFor(initial)}
            creating={creating}
            onChange={(editMode) => patch({ editMode })}
          />
        ) : null}
        <h3>Travellers and room assignments</h3>
        <p>
          Each person is assigned once. Child ages, beds and individual
          requirements follow the proposal.
        </p>
        {useDesignSystem ? <QuantityField label="Number of rooms" min={1} max={20}
          value={l.rooms.length} onValueChange={setRoomCount} /> : <Field label="Number of rooms">
          <input
            type="number"
            min={1}
            max={20}
            value={l.rooms.length}
            onChange={(e) => setRoomCount(Number(e.target.value))}
          />
        </Field>}
        {l.travellers.map((t, index) => (
          <fieldset className="pl-traveller" key={t.id}>
            <legend>Traveller {index + 1}</legend>
            <div className="pl-grid">
              <Field label={`Traveller ${index + 1} name`}>
                <input
                  required
                  value={t.name}
                  onChange={(e) =>
                    changeTraveller(t.id, { name: e.target.value })
                  }
                />
              </Field>
              <Field label={`Traveller ${index + 1} age`}>
                <input
                  required
                  type="number"
                  min={0}
                  max={110}
                  value={t.age}
                  onChange={(e) =>
                    changeTraveller(t.id, { age: Number(e.target.value) })
                  }
                />
              </Field>
              <SetupChoice label={`Traveller ${index + 1} category`} value={t.category}
                options={(["Adult", "Child", "Infant"] as const).map((value) => ({ value, label: value }))}
                onChange={(category) => changeTraveller(t.id, { category })}
                useDesignSystem={useDesignSystem} />
              <SetupChoice label={`Traveller ${index + 1} room`}
                value={l.rooms.find((r) => r.travellerIds.includes(t.id))?.id || ""}
                options={l.rooms.map((room, i) => ({ value: room.id, label: `Room ${i + 1}` }))}
                onChange={(roomId) => moveTraveller(t, roomId)}
                useDesignSystem={useDesignSystem} />
              {t.category === "Child" ? (
                <SetupChoice
                  label={`${t.name || `Traveller ${index + 1}`} child bed`}
                  value={l.rooms.find((r) => r.travellerIds.includes(t.id))?.childBeds[t.id] || "With bed"}
                  options={(["With bed", "Without bed"] as const).map((value) => ({ value, label: value }))}
                  onChange={(bed) => party(l.travellers, l.rooms.map((room) => ({
                    ...room,
                    childBeds: { ...room.childBeds, [t.id]: bed },
                  })))}
                  useDesignSystem={useDesignSystem}
                />
              ) : null}
              <Field label={`Traveller ${index + 1} dietary / mobility needs`}>
                <input
                  value={t.needs}
                  onChange={(e) =>
                    changeTraveller(t.id, { needs: e.target.value })
                  }
                />
              </Field>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                party(
                  l.travellers.filter((v) => v.id !== t.id),
                  l.rooms.map((r) => ({
                    ...r,
                    travellerIds: r.travellerIds.filter((id) => id !== t.id),
                  })),
                )
              }
            >
              Remove traveller {index + 1}
            </Button>
          </fieldset>
        ))}
        <div className="pl-actions">
          <Button
            onClick={() =>
              party([
                ...l.travellers,
                { id: uid(), name: "", age: 30, category: "Adult", needs: "" },
              ])
            }
          >
            Add adult
          </Button>
          <Button
            onClick={() => {
              const child: Traveller = {
                id: uid(),
                name: "",
                age: 8,
                category: "Child",
                needs: "With bed",
              };
              party(
                [...l.travellers, child],
                l.rooms.map((r, i) =>
                  i
                    ? { ...r }
                    : {
                        ...r,
                        travellerIds: [...r.travellerIds, child.id],
                        childBeds: { ...r.childBeds, [child.id]: "With bed" },
                      },
                ),
              );
            }}
          >
            Add child
          </Button>
        </div>
        <Field label="Quote validity (days)">
          <input
            required
            type="number"
            min={1}
            max={90}
            value={operations(draft).expiryDays}
            onChange={(e) =>
              patch({
                operations: {
                  ...operations(draft),
                  expiryDays: Number(e.target.value),
                },
              })
            }
          />
        </Field>
        <Field label="Internal proposal note">
          <textarea
            value={operations(draft).internalNote}
            onChange={(e) =>
              patch({
                operations: {
                  ...operations(draft),
                  internalNote: e.target.value,
                },
              })
            }
          />
        </Field>
        <Field label="Trip preferences">
          <textarea
            rows={3}
            value={l.preferences}
            onChange={(e) =>
              patch({ l: { ...l, preferences: e.target.value } })
            }
          />
        </Field>
        <fieldset>
          <legend>Required service coverage</legend>
          <div className="pl-actions">
            {(["flights", "hotels", "transfers"] as const).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={l.coverage[k]}
                  onChange={(e) =>
                    patch({
                      l: {
                        ...l,
                        coverage: { ...l.coverage, [k]: e.target.checked },
                      },
                    })
                  }
                />
                {k}
              </label>
            ))}
          </div>
        </fieldset>
        {error || problem ? (
          <p role="alert" className="pd-error">
            {error || problem}
          </p>
        ) : null}
      </div>
      <footer className="pl-actions">
        <span className="pl-muted">Form draft saved on this browser</span>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary">
          {creating ? "Create proposal" : "Save trip details"}
        </Button>
      </footer>
    </form>
  );
}

export function LSettings({
  p,
  onPatch,
  onBack,
}: {
  p: OperationalProposal;
  onPatch: Patch;
  onBack?: () => void;
}) {
  return (
    <section className="pi-page pl-settings">
      <LSetupForm
        initial={p}
        onCancel={() => onBack?.()}
        onSave={(next) => {
          onPatch(next, "Saved named travellers and room allocation");
          onBack?.();
        }}
      />
    </section>
  );
}
function Quote({
  p,
  onCosting,
  onFixRate,
}: {
  p: OperationalProposal;
  onCosting?: () => void;
  onFixRate?: (service: Service) => void;
}) {
  const q = quoteFor(p);
  const missing = v4RatesActive(p) && !q.complete
    ? p.days.flatMap(({ services }) => services).filter((service) => !service.optional && rateState(p, service) === "Unpriced")
    : [];
  if (!onCosting)
    return (
      <aside className="pi-quote pl-quote">
        <h3>Customer quote</h3>
        <strong className="pi-amount">
          {q.complete ? money(q.total) : "Awaiting rates"}
        </strong>
        {!!missing.length && <div className="pl-missing-rates">
          <p>{missing.length} {missing.length === 1 ? "rate" : "rates"} needed</p>
          <ItemList aria-label="Rates needed" items={missing.map((service) => {
            const issue = v4RateIssue(p, service, "Costing");
            return { id: service.id, label: service.title, meta: <TextLink href={issue.href}
              onClick={issue.href ? undefined : () => onFixRate?.(service)}>{issue.action}</TextLink> };
          })} />
        </div>}
        <dl>
          <dt>Supplier cost incl. supplier tax</dt>
          <dd>{money(q.supplier)}</dd>
          <dt>Service selling</dt>
          <dd>{money(q.base)}</dd>
          <dt>Additional markup</dt>
          <dd>{money(q.margin)}</dd>
          <dt>Customer tax</dt>
          <dd>{money(q.tax)}</dd>
          <dt>Profit before customer tax</dt>
          <dd>{money(q.profit)}</dd>
          <dt>Margin on selling before tax</dt>
          <dd>{q.marginPercent.toFixed(2)}%</dd>
        </dl>
        {details(p).budget ? (
          <p>
            Budget: {money(details(p).budget)}
            {q.complete && q.total > details(p).budget ? " · Over budget" : ""}
          </p>
        ) : null}
        <p className="pl-muted">
          Internal costs and margin stay out of the customer document.
        </p>
      </aside>
    );
  return (
    <aside className="pi-quote" aria-label="Client quote">
      <Icon name="receipt" size="lg" />
      <h3>Your client quote</h3>
      <strong className="pi-amount">
        {q.complete ? money(q.total) : "Awaiting rates"}
      </strong>
      <p>
        For all {p.travelers} travelers
        {q.complete && p.travelers > 0
          ? ` · ${money(Math.round(q.total / p.travelers))} per person`
          : ""}
      </p>
      <dl>
        <div>
          <dt>Included services</dt>
          <dd>{money(q.base)}</dd>
        </div>
        <div>
          <dt>
            Additional proposal markup <small>Internal</small>
          </dt>
          <dd>{money(q.margin)}</dd>
        </div>
        <div>
          <dt>Customer tax</dt>
          <dd>{money(q.tax)}</dd>
        </div>
      </dl>
      <details className="pl-commercial-details">
        <summary>Internal cost breakdown</summary>
        <dl>
          <dt>Supplier cost incl. supplier tax</dt>
          <dd>{money(q.supplier)}</dd>
          <dt>Service selling</dt>
          <dd>{money(q.base)}</dd>
          <dt>Additional markup</dt>
          <dd>{money(q.margin)}</dd>
          <dt>Customer tax</dt>
          <dd>{money(q.tax)}</dd>
          <dt>Profit before customer tax</dt>
          <dd>{money(q.profit)}</dd>
          <dt>Margin on selling before tax</dt>
          <dd>{q.marginPercent.toFixed(2)}%</dd>
        </dl>
      </details>
      {details(p).budget ? (
        <p>
          Budget: {money(details(p).budget)}
          {q.complete && q.total > details(p).budget ? " · Over budget" : ""}
        </p>
      ) : null}
      <p className="pl-muted">
        Internal costs and margin stay out of the customer document.
      </p>
      <Button onClick={onCosting} trailingIcon="arrow-right">
        Open costing
      </Button>
    </aside>
  );
}

export function LOverview({
  p,
  onDetails,
  onTab,
  onFreeze,
  onPreview,
  onRevise,
  onRevoke,
  onArchive,
  onTemplate,
  onBooking,
  onPublish,
  onPlan,
  onFixRate,
}: {
  p: OperationalProposal;
  onDetails: () => void;
  onTab: (tab: OperationTab) => void;
  onFreeze: () => void;
  onPreview: (v: FrozenVersion) => void;
  onRevise: () => void;
  onRevoke: (v: FrozenVersion) => void;
  onArchive: () => void;
  onTemplate: () => void;
  onBooking?: (v: FrozenVersion) => void;
  onPublish?: (v: FrozenVersion) => void;
  onPlan?: () => void;
  onFixRate?: (service: Service) => void;
}) {
  const l = details(p),
    o = operations(p),
    issues = readiness(p, { includeServiceRateIssues: !onFixRate });
  const missing = onFixRate ? p.days.flatMap(({ services }) => services)
    .filter((service) => !service.optional && rateState(p, service) === "Unpriced") : [];
  const route = p.days
    .map((d) => d.location)
    .filter((v, i, a) => v && (i === 0 || v !== a[i - 1]));
  const transport = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.type === "Transfer");
  const latest = o.versions.at(-1);
  const children = l.travellers.filter((t) => t.category === "Child");
  const adults = l.travellers.filter((t) => t.category === "Adult").length;
  return (
    <section className="pi-page pl-overview" aria-label="Proposal overview">
      <h2 className="pt-sr-only">Proposal overview</h2>
      <div className="pi-overview-grid">
        <div className="pi-stack">
          <OverviewPanel
            title="Trip requirements"
            className="pi-trip-panel"
            icon="compass"
            action={
              <Button
                size="sm"
                variant="ghost"
                leadingIcon="pencil"
                onClick={onDetails}
              >
                Edit trip
              </Button>
            }
          >
            <dl className="pi-facts">
              <Fact label="Customer">{p.client || "Not added"}</Fact>
              <Fact label="Contact">
                {p.requirements?.email || p.requirements?.phone ? (
                  <>
                    {p.requirements.email}
                    <br />
                    {p.requirements.phone}
                  </>
                ) : (
                  <span className="pi-muted">No contact details</span>
                )}
              </Fact>
              <Fact label="Travel dates">
                {dateLabel(p.start)} –{" "}
                {dateLabel(dateAt(p.start, p.days.length - 1))}
              </Fact>
              <Fact label="Duration">
                {Math.max(0, p.days.length - 1)} nights, {p.days.length} days
              </Fact>
              <Fact label="Starting from">
                {p.route?.startCity || p.requirements?.departureCity || (
                  <span className="pi-muted">Not specified</span>
                )}
              </Fact>
              <Fact label="Trip type">
                {p.requirements?.destinationType || "International"}
              </Fact>
            </dl>
            <div className="pi-route">
              <span className="pi-muted">Your route</span>
              <div>
                {route.length ? (
                  route.map((place, i) => (
                    <span key={`${place}-${i}`}>
                      {i ? <Icon name="arrow-right" size="sm" /> : null}
                      <b>
                        <Icon name="map-pin" size="sm" />
                        {place}
                      </b>
                    </span>
                  ))
                ) : (
                  <span>No destinations yet</span>
                )}
              </div>
            </div>
            <div className="pi-panel-foot">
              <span>Version validity</span>
              <span>{o.expiryDays} days from creation</span>
            </div>
          </OverviewPanel>
          <OverviewPanel
            title="Travellers and rooms"
            className="pi-travelers-panel"
            icon="users"
            action={
              <Button
                size="sm"
                variant="ghost"
                leadingIcon="pencil"
                aria-label="Edit travellers and rooms"
                onClick={() => onTab("Settings")}
              >
                Edit
              </Button>
            }
          >
            <dl className="pi-traveler-facts">
              <Fact label="Party">
                {[
                  `${adults} adult${adults === 1 ? "" : "s"}`,
                  children.length
                    ? `${children.length} ${children.length === 1 ? "child" : "children"}`
                    : "",
                  p.infants
                    ? `${p.infants} infant${p.infants === 1 ? "" : "s"}`
                    : "",
                  `${p.rooms || 1} room${(p.rooms || 1) === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Fact>
              <Fact label="Rooms requested">
                {p.rooms || 1} room{(p.rooms || 1) === 1 ? "" : "s"}
              </Fact>
              <Fact label="Children" wide>
                {children
                  .map((t) => {
                    const room = l.rooms.find((r) =>
                      r.travellerIds.includes(t.id),
                    );
                    return `${t.name || "Unnamed child"}: age ${t.age}, ${room?.childBeds[t.id]?.toLowerCase() || "bed choice not specified"}`;
                  })
                  .join("; ") || "No children"}
              </Fact>
              {l.rooms.length ? (
                l.rooms.map((r, i) => (
                  <Fact key={r.id} label={`Room ${i + 1}`}>
                    {l.travellers
                      .filter((t) => r.travellerIds.includes(t.id))
                      .map(
                        (t) =>
                          `${t.name} (${t.age}${t.category === "Child" ? `, ${r.childBeds[t.id] || "bed choice not specified"}` : ""})`,
                      )
                      .join(", ") || "No travellers allocated"}
                  </Fact>
                ))
              ) : (
                <Fact label="Room allocation" wide>
                  Allocate your travelers to rooms using Edit.
                </Fact>
              )}
            </dl>
          </OverviewPanel>
          <OverviewPanel
            title="Vehicles & transfers"
            className="pi-vehicles-panel"
            icon="car"
            action={
              <Button
                size="sm"
                variant="ghost"
                leadingIcon="pencil"
                onClick={() => onTab("Itinerary")}
              >
                Plan transport
              </Button>
            }
          >
            <div className="pi-transport">
              {transport.length ? (
                <>
                  <span className="pi-mini-icon">
                    <Icon name="car" />
                  </span>
                  <div>
                    <strong>
                      {transport.length} transport arrangement
                      {transport.length === 1 ? "" : "s"}
                    </strong>
                    <p>{transport.map((s) => s.title).join(" · ")}</p>
                  </div>
                </>
              ) : (
                <p className="pi-muted">
                  No vehicles planned. Add transfers and transport in the
                  itinerary.
                </p>
              )}
            </div>
            {onPlan ? (
              <div className="pi-panel-foot">
                <Button size="sm" onClick={onPlan}>
                  Apply Bali service plan from inventory
                </Button>
              </div>
            ) : null}
          </OverviewPanel>
          <OverviewPanel
            title="Customer versions"
            className="pi-versions-panel"
            icon="copy"
            action={
              <Button
                size="sm"
                leadingIcon="plus"
                onClick={onFreeze}
                disabled={!!issues.length || !!missing.length || o.archived}
                variant="primary"
              >
                Create version
              </Button>
            }
          >
            <div className="pi-version-intro">
              <p>
                A saved customer copy keeps its own price, terms, and response.
              </p>
              {o.versions.length ? (
                <Button size="sm" onClick={onRevise}>
                  Start revision
                </Button>
              ) : null}
            </div>
            <div className="pi-readiness">
              {issues.length || missing.length ? (
                <ul className="pl-checklist">
                  {missing.map((service) => {
                    const issue = v4RateIssue(p, service, "Overview");
                    return <li key={service.id}>
                      <span>{service.title}</span>
                      <TextLink href={issue.href} onClick={issue.href ? undefined : () => onFixRate?.(service)}>{issue.action}</TextLink>
                    </li>;
                  })}
                  {issues.map((message) => (
                    <li key={message}>
                      <span>{message}</span>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          onTab(
                            /traveller|room assignments|named record|valid age|exactly one room/.test(
                              message,
                            )
                              ? "Settings"
                              : /day a title|place for every|Add the required|accommodation is missing|airport transfer|inter-hotel/.test(
                                    message,
                                  )
                                ? "Itinerary"
                                : "Costing",
                          )
                        }
                      >
                        Review
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  All required services, traveller allocations, prices and terms
                  are complete.
                </p>
              )}
            </div>
            <div className="pi-versions">
              {o.versions.length ? (
                o.versions
                  .slice()
                  .reverse()
                  .map((v) => (
                    <article key={v.id}>
                      <div className="pi-version-label">v{v.number}</div>
                      <div>
                        <strong>
                          Version {v.number} ·{" "}
                          {v.supersededBy
                            ? `Superseded by V${o.versions.find((n) => n.id === v.supersededBy)?.number}`
                            : v.revoked
                              ? "Revoked"
                              : v.response?.status || "Awaiting response"}
                        </strong>
                        <p>
                          {money(v.document.quotedPrice || 0)} ·{" "}
                          {dateLabel(v.created.slice(0, 10))}
                        </p>
                        {v.response ? (
                          <small>
                            Original response: {v.response.status} ·{" "}
                            {v.response.name}
                          </small>
                        ) : null}
                      </div>
                      <div className="pi-version-actions pl-actions">
                        <Button size="sm" onClick={() => onPreview(v)}>
                          Review version {v.number}
                        </Button>
                        {!v.supersededBy && !v.revoked ? (
                          <Button size="sm" onClick={() => onPublish?.(v)}>
                            {v.share
                              ? "Copy customer link"
                              : "Publish customer link"}
                          </Button>
                        ) : null}
                        {v.response?.status === "Accepted" && v.commercial ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => onBooking?.(v)}
                          >
                            Create draft booking
                          </Button>
                        ) : null}
                        {!v.response && !v.revoked && !v.supersededBy ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onRevoke(v)}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    </article>
                  ))
              ) : (
                <div className="pi-empty pi-empty-inline">
                  <Icon name="file" size="lg" />
                  <div>
                    <strong>Your first version starts here</strong>
                    <p>
                      Finish the details above, then create a customer version.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </OverviewPanel>
          <details className="pi-record-details">
            <summary>
              Record details <Icon name="chevron-down" size="sm" />
            </summary>
            <dl className="pi-facts">
              <Fact label="Proposal ID">{p.id}</Fact>
              <Fact label="Last updated">
                {new Date(p.updated).toLocaleString("en-IN")}
              </Fact>
              <Fact label="Source" wide>
                {o.source || "Created from scratch"}
              </Fact>
              {l.preferences ? (
                <Fact label="Travel preferences" wide>
                  {l.preferences}
                </Fact>
              ) : null}
            </dl>
            <div className="pl-actions pl-record-actions">
              <Button size="sm" onClick={onTemplate}>
                Save as template
              </Button>
              <Button size="sm" onClick={onArchive}>
                {o.archived ? "Restore proposal" : "Archive proposal"}
              </Button>
            </div>
          </details>
        </div>
        <aside className="pi-stack pi-overview-aside">
          <Quote p={p} onCosting={() => onTab("Costing")} />
          <OverviewPanel
            title="Customer engagement"
            action={
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onTab("Activity")}
              >
                Activity
                <Icon name="arrow-right" size="sm" />
              </Button>
            }
          >
            <div className="pi-engagement">
              <span className="pi-mini-icon">
                <Icon name={latest?.response ? "message" : "send"} size="lg" />
              </span>
              <strong>
                {latest?.response?.status ||
                  (latest?.share && !latest.revoked && !latest.supersededBy
                    ? "Customer link published"
                    : latest
                      ? "Version ready for review"
                      : "Not shared yet")}
              </strong>
              <p>
                {latest?.response
                  ? `${latest.response.name} responded to version ${latest.number}.`
                  : latest?.share && !latest.revoked && !latest.supersededBy
                    ? `Version ${latest.number} is available through its customer link.`
                    : latest
                      ? `Version ${latest.number} is saved. Publish its customer link when ready.`
                      : "Create a customer version when your proposal is ready."}
              </p>
              <small>Customer views are not tracked.</small>
            </div>
          </OverviewPanel>
        </aside>
      </div>
    </section>
  );
}

export function RateForm({
  p,
  s,
  day,
  onPatch,
  onCancel,
  onDirtyChange,
  manualOnly = false,
}: {
  p: OperationalProposal;
  s: Service;
  day: number;
  onPatch: Patch;
  onCancel: () => void;
  onDirtyChange: (v: boolean) => void;
  manualOnly?: boolean;
}) {
  const key = `parya.l.rate-draft.${p.id}.${s.id}${manualOnly ? ".manual" : ""}`,
    saved = details(p).selections[s.id];
  const [config, setConfig, error] = useDraft<RateSelection>(key, () => {
    const fallback: RateSelection = {
      tierId: "",
      startDay: day,
      endDay: day,
      participantIds: details(p).travellers.map((t) => t.id),
      vehicles: 1,
      bags: p.travelers,
      handBags: p.travelers,
      manual: {
        supplierNet: null,
        taxPercent: 0,
        selling: null,
        reference: "",
        validUntil: "",
        confirmed: false,
        supplier: s.vendorName || "",
        serviceType: s.type,
      },
    };
    return structuredClone(
      manualOnly
        ? { ...fallback, ...saved, manual: saved?.manual ?? fallback.manual }
        : saved ?? fallback,
    );
  });
  useEffect(() => {
    onDirtyChange(true);
    return () => onDirtyChange(false);
  }, [onDirtyChange]);
  const result = calculateRate(p, config),
    item = result.source,
    l = details(p);
  const patch = (v: Partial<RateSelection>) =>
    setConfig((c) => ({ ...c, ...v }));
  const manual = (v: Partial<NonNullable<RateSelection["manual"]>>) =>
    patch({ manual: { ...config.manual!, ...v } });
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = applySelection(p, s, config);
    if (manualOnly && next.operations) {
      next.operations.rateQuotes = {
        ...next.operations.rateQuotes,
        [s.id]: { ...v4RateFor(p, s), mode: "manual" },
      };
    }
    onPatch(next, `Saved supplier rate: ${s.title}`, false);
    localStorage.removeItem(key);
    onCancel();
  };
  const cancel = () => {
    localStorage.removeItem(key);
    onCancel();
  };
  if (manualOnly && config.manual) {
    const { supplier, reference, supplierNet, taxPercent, selling, validUntil, confirmed, seats, bagCapacity } = config.manual;
    const days = p.days.map(({ title }, index) => ({
      value: String(index + 1), label: `Day ${index + 1}`, description: title || undefined,
    }));
    return <form className="v4-stack-small" aria-label="Manual supplier quote" noValidate onSubmit={submit}>
      <FormGrid columns={2}>
        <SelectField label="Service start day" options={days} value={String(config.startDay)}
          onValueChange={(startDay) => patch({ startDay: Number(startDay) })} />
        <SelectField label="Service end / checkout day" options={days} value={String(config.endDay)}
          onValueChange={(endDay) => patch({ endDay: Number(endDay) })} />
        <TextField label="Supplier name" value={supplier || ""} onValueChange={(supplier) => manual({ supplier })} />
        <TextField label="Supplier quote reference" value={reference} onValueChange={(reference) => manual({ reference })} />
        <MoneyField label="Supplier cost before tax (INR)" value={supplierNet} onValueChange={(supplierNet) => manual({ supplierNet })} />
        <TextField label="Supplier tax" type="number" min={0} max={100} step="0.01" suffix="%" value={taxPercent}
          onValueChange={(value) => { if (Number(value) >= 0 && Number(value) <= 100) manual({ taxPercent: Number(value) }); }} />
        <MoneyField label="Agreed customer price (INR)" value={selling} onValueChange={(selling) => manual({ selling })} />
        <DateField label="Quote valid through travel date" value={validUntil} onValueChange={(validUntil) => manual({ validUntil })} />
        {s.type === "Transfer" && <>
          <TextField label="Confirmed seats per vehicle" type="number" min={1} value={seats ?? ""}
            onValueChange={(value) => manual({ seats: Number(value), serviceType: s.type })} />
          <TextField label="Confirmed bag-equivalents per vehicle" type="number" min={1} value={bagCapacity ?? ""}
            onValueChange={(value) => manual({ bagCapacity: Number(value), serviceType: s.type })} />
          <TextField label="Vehicle count" type="number" min={1} value={config.vehicles}
            onValueChange={(value) => patch({ vehicles: Number(value) })} />
          <TextField label="Suitcases" type="number" min={0} value={config.bags}
            onValueChange={(value) => patch({ bags: Number(value) })} />
          <TextField label="Hand bags" type="number" min={0} value={config.handBags}
            onValueChange={(value) => patch({ handBags: Number(value) })} />
        </>}
      </FormGrid>
      <Checkbox label="Supplier confirmed this quotation" checked={confirmed} onCheckedChange={(confirmed) => manual({ confirmed })} />
      <DataTable label="Supplier quote breakdown" density="compact" mobileLayout="cards"
        rows={result.rows.map((row, index) => ({ ...row, id: String(index) }))} getRowId={({ id }) => id}
        columns={[
          { id: "charge", header: "Charge", cell: ({ label }) => label },
          { id: "quantity", header: "Quantity", align: "end", cell: ({ quantity }) => quantity },
          { id: "rate", header: "Rate", align: "end", cell: ({ rate }) => <MoneyCell amount={rate} /> },
          { id: "amount", header: "Amount", align: "end", cell: ({ amount }) => <MoneyCell amount={amount} /> },
        ]} />
      {result.issues.length > 0 && <ul role="alert" className="v4-rate-blockers">
        {result.issues.map((issue) => <li key={issue}>{issue}</li>)}
      </ul>}
      {error && <p role="alert">{error}</p>}
      <div className="v4-inline-actions">
        <DSButton size="sm" onClick={cancel}>Cancel rate changes</DSButton>
        <DSButton size="sm" type="submit" variant="primary">Save costing</DSButton>
      </div>
    </form>;
  }
  return (
    <form
      className="pl-rate-form"
      onSubmit={submit}
    >
      {!item ? (
        <div className="pl-grid">
          <Field label="Service start day">
            <select
              value={config.startDay}
              onChange={(e) => patch({ startDay: Number(e.target.value) })}
            >
              {p.days.map((d, i) => (
                <option key={d.id} value={i + 1}>
                  Day {i + 1}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Service end / checkout day">
            <select
              value={config.endDay}
              onChange={(e) => patch({ endDay: Number(e.target.value) })}
            >
              {p.days.map((d, i) => (
                <option key={d.id} value={i + 1}>
                  Day {i + 1}
                </option>
              ))}
            </select>
          </Field>
        </div>
      ) : null}
      <h4>
        {item
          ? `${item.vendor} · ${item.rateCard.id} · v${item.rateCard.version}`
          : manualOnly
            ? "Manual price"
            : "Supplier quote required"}
      </h4>
      {item ? (
        <>
          <p className="pl-muted">
            This service has one vendor rate card. The highest eligible tier is
            selected initially; adjust the setup below.
          </p>
          <div className="pl-grid">
            <Field label="Rate tier">
              <select
                value={config.tierId}
                onChange={(e) => patch({ tierId: e.target.value })}
              >
                {item.rateCard.tiers.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                    {t.mealPlan ? ` · ${t.mealPlan}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service check-in / start">
              <select
                value={config.startDay}
                onChange={(e) => patch({ startDay: Number(e.target.value) })}
              >
                {p.days.map((d, i) => (
                  <option key={d.id} value={i + 1}>
                    Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Checkout / end day">
              <select
                value={config.endDay}
                onChange={(e) => patch({ endDay: Number(e.target.value) })}
              >
                {p.days.map((d, i) => (
                  <option key={d.id} value={i + 1}>
                    Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service markup (%)">
              <input
                type="number"
                min={0}
                max={100}
                value={config.markupPercent ?? item.rateCard.markupPercent}
                onChange={(e) =>
                  patch({ markupPercent: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          {item.rateCard.version !== config.cardVersion ? (
            <Button
              onClick={() =>
                patch({
                  cardVersion: item.rateCard.version,
                  cardId: item.rateCard.id,
                })
              }
            >
              Review current rate-card version
            </Button>
          ) : null}
          {s.type === "Stay" ? (
            <>
              <p>
                {l.rooms.length} rooms ×{" "}
                {Math.max(0, config.endDay - config.startDay)} nights ·{" "}
                {result.tier?.mealPlan}
              </p>
              {l.travellers
                .filter((t) => t.category === "Child")
                .map((t) => (
                  <Field key={t.id} label={`${t.name} child option`}>
                    <select
                      value={
                        config.childBeds?.[t.id] ||
                        l.rooms.find((r) => r.travellerIds.includes(t.id))
                          ?.childBeds[t.id] ||
                        "With bed"
                      }
                      onChange={(e) =>
                        patch({
                          childBeds: {
                            ...config.childBeds,
                            [t.id]: e.target.value as
                              "With bed" | "Without bed",
                          },
                        })
                      }
                    >
                      <option>With bed</option>
                      <option>Without bed</option>
                    </select>
                  </Field>
                ))}
            </>
          ) : (
            <fieldset>
              <legend>Participating travellers</legend>
              {l.travellers.map((t) => (
                <label className="pl-checkbox" key={t.id}>
                  <input
                    type="checkbox"
                    checked={config.participantIds.includes(t.id)}
                    onChange={(e) =>
                      patch({
                        participantIds: e.target.checked
                          ? [...config.participantIds, t.id]
                          : config.participantIds.filter((id) => id !== t.id),
                      })
                    }
                  />
                  {t.name} · {t.age}
                  {t.needs ? ` · ${t.needs}` : ""}
                </label>
              ))}
            </fieldset>
          )}
          {s.type === "Transfer" ? (
            <div className="pl-grid">
              <Field label="Vehicles">
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={config.vehicles}
                  onChange={(e) => patch({ vehicles: Number(e.target.value) })}
                />
              </Field>
              <Field label="Medium suitcases">
                <input
                  required
                  type="number"
                  min={0}
                  step={1}
                  value={config.bags}
                  onChange={(e) => patch({ bags: Number(e.target.value) })}
                />
              </Field>
              <Field label="Hand luggage">
                <input
                  required
                  type="number"
                  min={0}
                  step={1}
                  value={config.handBags}
                  onChange={(e) => patch({ handBags: Number(e.target.value) })}
                />
              </Field>
              <p>
                Per vehicle: {result.tier?.seats} seats, {result.tier?.bags}{" "}
                bag-equivalents. Two hand bags count as one bag-equivalent.
              </p>
            </div>
          ) : null}
          {item.flight ? (
            <p>
              {item.flight.origin} ↔ {item.flight.destination} ·{" "}
              {item.flight.cabin} · {item.flight.stops} stop maximum ·{" "}
              {item.flight.checkedBaggageKg} kg checked baggage · no overnight
              layover.
            </p>
          ) : null}
        </>
      ) : (
        <div className="pl-grid">
          <Field label="Supplier name">
            <input
              value={config.manual?.supplier || ""}
              onChange={(e) => manual({ supplier: e.target.value })}
            />
          </Field>
          <Field label="Supplier quote reference">
            <input
              value={config.manual?.reference || ""}
              onChange={(e) => manual({ reference: e.target.value })}
            />
          </Field>
          <Field label="Supplier cost before tax (INR)">
            <input
              type="number"
              min={0}
              step="0.01"
              value={config.manual?.supplierNet ?? ""}
              onChange={(e) =>
                manual({
                  supplierNet:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </Field>
          <Field label="Supplier tax (%)">
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={config.manual?.taxPercent || 0}
              onChange={(e) => manual({ taxPercent: Number(e.target.value) })}
            />
          </Field>
          <Field label="Agreed customer price (INR)">
            <input
              type="number"
              min={0}
              step="0.01"
              value={config.manual?.selling ?? ""}
              onChange={(e) =>
                manual({
                  selling:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </Field>
          <Field label="Quote valid through travel date">
            <input
              type="date"
              value={config.manual?.validUntil || ""}
              onChange={(e) => manual({ validUntil: e.target.value })}
            />
          </Field>
          <label className="pl-checkbox">
            <input
              type="checkbox"
              checked={config.manual?.confirmed || false}
              onChange={(e) => manual({ confirmed: e.target.checked })}
            />
            Supplier confirmed this quotation
          </label>
        </div>
      )}
      {!item && s.type === "Transfer" ? (
        <div className="pl-grid">
          <Field label="Confirmed seats per vehicle">
            <input
              type="number"
              min={1}
              value={config.manual?.seats ?? ""}
              onChange={(e) =>
                manual({ seats: Number(e.target.value), serviceType: s.type })
              }
            />
          </Field>
          <Field label="Confirmed bag-equivalents per vehicle">
            <input
              type="number"
              min={1}
              value={config.manual?.bagCapacity ?? ""}
              onChange={(e) =>
                manual({
                  bagCapacity: Number(e.target.value),
                  serviceType: s.type,
                })
              }
            />
          </Field>
          <Field label="Vehicle count">
            <input
              type="number"
              min={1}
              value={config.vehicles}
              onChange={(e) => patch({ vehicles: Number(e.target.value) })}
            />
          </Field>
          <Field label="Suitcases">
            <input
              type="number"
              min={0}
              value={config.bags}
              onChange={(e) => patch({ bags: Number(e.target.value) })}
            />
          </Field>
          <Field label="Hand bags">
            <input
              type="number"
              min={0}
              value={config.handBags}
              onChange={(e) => patch({ handBags: Number(e.target.value) })}
            />
          </Field>
        </div>
      ) : null}
      <table className="pl-table">
        <thead>
          <tr>
            <th>Charge</th>
            <th>Quantity</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r, i) => (
            <tr key={i}>
              <td>{r.label}</td>
              <td>{r.quantity}</td>
              <td>{money(r.rate)}</td>
              <td>{money(r.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Supplier net {money(result.net)} + supplier tax{" "}
        {money(result.supplierTax)} = {money(result.supplierTotal)} · Service
        selling {money(result.sell)}
      </p>
      {result.issues.length ? (
        <div className="pl-warning" role="alert">
          <strong>Needs attention before sending</strong>
          <ul>
            {result.issues.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
          <p>You can save this as a draft without inventing a rate.</p>
        </div>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      <footer className="pl-actions">
        <Button onClick={cancel}>
          Cancel rate changes
        </Button>
        <Button type="submit" variant="primary">
          Save costing
        </Button>
      </footer>
    </form>
  );
}
export function LCosting({
  p,
  onPatch,
  onTab,
  onDirtyChange,
  initialServiceId,
  onEditRateCard,
}: {
  p: OperationalProposal;
  onPatch: Patch;
  onTab: (tab: OperationTab) => void;
  onDirtyChange: (v: boolean) => void;
  vendorRates?: boolean;
  operationalRates?: boolean;
  initialServiceId?: string | null;
  onEditRateCard?: (service: Service) => void;
}) {
  const isV4 = v4RatesActive(p);
  const groups = [
    ["Stay", "Hotels"],
    ["Transfer", "Transport"],
    ["Flight", "Flights"],
    ["Experience", "Activities"],
    ...(isV4 ? [["Meal", "Meals"], ["Visa", "Visa"]] : []),
    ["Custom", "Custom"],
  ];
  const initialService = p.days
    .flatMap((d) => d.services)
    .find((s) => s.id === initialServiceId);
  const [filter, setFilter] = useState(
      initialService
        ? groups.find(([id]) => id === initialService.type)?.[0] ?? "Custom"
        : "Stay",
    ),
    [editing, setEditing] = useState<string | null>(initialService?.id || null);
  const [terms, setTerms, error] = useDraft(`parya.l.terms.${p.id}`, () => ({
    terms: p.terms,
    inclusions: p.inclusions,
    exclusions: p.exclusions,
    pricing: p.pricing || {
      taxPercent: 0,
      marginMode: "overall" as const,
      marginPercent: 0,
      serviceMargins: {},
    },
    reviewed: operations(p).ratesReviewed,
  }));
  useEffect(() => {
    if (!operations(p).ratesReviewed)
      setTerms((value) => ({ ...value, reviewed: false }));
  }, [p.updated]);
  const rows = p.days
    .flatMap((d, i) => d.services.map((s) => ({ s, day: i + 1 })))
    .filter(({ s }) =>
      filter === "Custom"
        ? !groups.some(([id]) => id !== "Custom" && id === s.type)
        : s.type === filter,
    );
  const close = () => {
    setEditing(null);
    onDirtyChange(false);
  };
  return (
    <section className="pi-page" aria-label="Proposal costing">
      <div className="pi-overview-grid">
        <div className="pi-stack">
          <Panel title="Service rates">
            <div
              className="pl-tabs"
              role="tablist"
              aria-label="Cost categories"
            >
              {groups.map(([id, label]) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  id={`l-tab-${id}`}
                  aria-controls="l-cost-panel"
                  key={id}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              id="l-cost-panel"
              role="tabpanel"
              aria-labelledby={`l-tab-${filter}`}
            >
              {rows.length ? (
                rows.map(({ s, day }) => {
                  const rate = v4RateFor(p, s);
                  const unpriced = rateState(p, s) === "Unpriced";
                  const rateLabel = unpriced
                    ? "Needs quote / review"
                    : rate?.mode === "manual" || (isV4 && !!p.l?.selections[s.id]?.manual && !rate)
                      ? "Manual price"
                      : rate?.pin
                        ? `From rate card · ${rate.pin.cardLabel}`
                        : "Calculated from source";
                  return (
                    <article key={s.id} className="pl-cost-row">
                      <header>
                        <div>
                          <strong>{s.title}</strong>
                          <p>{s.vendorName || "Supplier needed"} · {rateLabel}</p>
                          <small>
                            {unpriced
                              ? rate && rate.mode !== "manual" ? v4RateBlockers(rate)[0] : "Manual quote required"
                              : `Supplier ${money(supplierCostFor(p, s))} · Selling ${money(lineAmount(p, s))}`}
                          </small>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => {
                            if (editing === s.id) close();
                            else if (rate && rate.mode !== "manual" && onEditRateCard) onEditRateCard(s);
                            else setEditing(s.id);
                          }}
                        >
                          Edit costing
                        </Button>
                      </header>
                      {editing === s.id ? (
                        <RateForm
                          key={s.id}
                          p={p}
                          s={s}
                          day={day}
                          manualOnly={isV4}
                          onPatch={onPatch}
                          onCancel={close}
                          onDirtyChange={onDirtyChange}
                        />
                      ) : null}
                    </article>
                  );
                })
              ) : (
                <p>
                  No {groups.find(([id]) => id === filter)?.[1].toLowerCase()}{" "}
                  added.{" "}
                  <Button size="sm" onClick={() => onTab("Itinerary")}>
                    Open itinerary
                  </Button>
                </p>
              )}
            </div>
          </Panel>
          <Panel title="Pricing and terms">
            <form
              className="pl-form"
              onSubmit={(e) => {
                e.preventDefault();
                onPatch(
                  {
                    ...terms,
                    pricing: terms.pricing,
                    operations: {
                      ...operations(p),
                      ratesReviewed: terms.reviewed,
                    },
                  },
                  "Saved pricing and terms",
                );
                localStorage.removeItem(`parya.l.terms.${p.id}`);
                toast("Pricing and terms saved", { tone: "success" });
              }}
            >
              <div className="pl-grid">
                <Field label="Additional proposal markup (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={terms.pricing.marginPercent}
                    onChange={(e) =>
                      setTerms((v) => ({
                        ...v,
                        pricing: {
                          ...v.pricing,
                          marginPercent: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </Field>
                <Field label="Customer tax (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={terms.pricing.taxPercent}
                    onChange={(e) =>
                      setTerms((v) => ({
                        ...v,
                        pricing: {
                          ...v.pricing,
                          taxPercent: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </Field>
              </div>
              <Field label="Inclusions">
                <textarea
                  value={terms.inclusions}
                  onChange={(e) =>
                    setTerms((v) => ({ ...v, inclusions: e.target.value }))
                  }
                />
              </Field>
              <Field label="Exclusions">
                <textarea
                  value={terms.exclusions}
                  onChange={(e) =>
                    setTerms((v) => ({ ...v, exclusions: e.target.value }))
                  }
                />
              </Field>
              <Field label="Payment and cancellation terms">
                <textarea
                  required
                  rows={5}
                  value={terms.terms}
                  onChange={(e) =>
                    setTerms((v) => ({ ...v, terms: e.target.value }))
                  }
                />
              </Field>
              {isV4 ? <Checkbox
                label="I reviewed the saved rates, dates, party and terms"
                checked={terms.reviewed}
                onCheckedChange={(reviewed) => setTerms((value) => ({ ...value, reviewed }))}
              /> : <label className="pl-checkbox">
                <input
                  type="checkbox"
                  checked={terms.reviewed}
                  onChange={(e) =>
                    setTerms((v) => ({ ...v, reviewed: e.target.checked }))
                  }
                />
                I reviewed the saved rates, dates, party and terms
              </label>}
              {error ? <p role="alert">{error}</p> : null}
              <Button type="submit" variant="primary">
                Save pricing & terms
              </Button>
            </form>
          </Panel>
        </div>
        <Quote p={p} onFixRate={(service) => {
          setFilter(groups.find(([id]) => id === service.type)?.[0] ?? "Custom");
          if (v4RateFor(p, service)?.mode === "card" && onEditRateCard) onEditRateCard(service);
          else setEditing(service.id);
        }} />
      </div>
    </section>
  );
}

export function LBookings() {
  const [rows] = useState<DraftBooking[]>(() =>
    Object.values(persistent(bookingStorageKey, {})),
  );
  const [selected, setSelected] = useState<DraftBooking | null>(null);
  const commercial = selected?.snapshot.optionPricing ? new Map(commercialSummary(selected.snapshot.proposal,
    selected.snapshot.proposal.recommendedTierId).services.map((row) => [row.service.id, row])) : undefined;
  return (
    <div className="pl-form">
      <h3>Draft bookings</h3>
      {!rows.length ? (
        <p>No accepted proposal has been converted yet.</p>
      ) : (
        rows.map((b) => (
          <article className="pl-version" key={b.id}>
            <div>
              <strong>
                {b.snapshot.proposal.client} · Version {b.version}
              </strong>
              <p>
                Draft · {money(b.snapshot.sellingTotal)} ·{" "}
                {dateLabel(b.snapshot.proposal.start)}
              </p>
            </div>
            <Button onClick={() => setSelected(b)}>
              Compare with accepted version
            </Button>
          </article>
        ))
      )}
      {selected ? (
        <section>
          <h4>Exact accepted snapshot · {selected.id}</h4>
          <p>
            Source: accepted version {selected.version}. Current rate cards are
            not used to rebuild these lines.
          </p>
          <table className="pl-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Supplier / source</th>
                <th>Dates / allocation</th>
                <th>Supplier cost</th>
                {!commercial && <th>Agreed selling</th>}
              </tr>
            </thead>
            <tbody>
              {selected.snapshot.proposal.days
                .flatMap((d, dayIndex) => d.services.map((service) => ({ service, dayIndex })))
                .map(({ service: s, dayIndex }) => {
                  const c = selected.snapshot.proposal.l?.selections[s.id],
                    card = selected.snapshot.sourceCards.find(
                      (v) => v.id === c?.inventoryId,
                    ),
                    tier = card?.rateCard.tiers.find((t) => t.id === c?.tierId),
                    party = details(selected.snapshot.proposal),
                    participants = party.travellers.filter((t) =>
                      c?.participantIds.includes(t.id),
                    ),
                    count = participants.length || (commercial ? party.travellers.length : 0),
                    acceptedLine = commercial?.get(s.id),
                    supplier = acceptedLine?.supplier ?? s.vendorName,
                    source = acceptedLine?.source === "rate-card" ? `${acceptedLine.rateCard?.cardName} · v${acceptedLine.rateCard?.revision}`
                      : acceptedLine?.source === "manual" ? "Manual quote" : undefined,
                    request = acceptedLine?.rateCard?.request,
                    stay = commercial ? s.customerStay : undefined,
                    stayRequest = request?.kind === "stay" ? request : undefined,
                    transportRequest = request?.kind === "transport" ? request : undefined,
                    start = stay?.checkIn ?? request?.date ?? dateAt(selected.snapshot.proposal.start, c ? c.startDay - 1 : dayIndex),
                    end = stay?.checkOut ?? (stayRequest && addDays(stayRequest.date, stayRequest.nights)) ?? transportRequest?.endDate ??
                      (c && dateAt(selected.snapshot.proposal.start, c.endDay - 1)),
                    allocation =
                      stay
                        ? `${stay.rooms} rooms × ${daysBetween(stay.checkIn, stay.checkOut)} nights${stay.mealPlan ? ` · ${stay.mealPlan}` : ""}`
                        : stayRequest
                          ? `${stayRequest.rooms} rooms × ${stayRequest.nights} nights`
                          : s.type === "Stay"
                        ? `${party.rooms.length} rooms × ${c ? c.endDay - c.startDay : 0} nights${tier?.mealPlan ? ` · ${tier.mealPlan}` : ""}`
                        : s.type === "Transfer"
                          ? `${transportRequest?.vehicles || c?.vehicles || 1} vehicle(s) · ${transportRequest?.passengers ?? count} passengers${commercial && s.vehicle?.type ? ` · ${s.vehicle.type}` : ` · ${transportRequest?.bags ?? c?.bags ?? 0} suitcases + ${c?.handBags || 0} hand bags`}`
                          : s.type === "Flight"
                            ? `${count} passengers${card?.flight ? ` · ${card.flight.cabin} · ${card.flight.checkedBaggageKg} kg checked baggage` : ""}`
                            : `${count} participants`;
                  return (
                    <tr key={s.id}>
                      <td>{s.title}</td>
                      <td>
                        {supplier}
                        <br />
                        {commercial ? source : `${card?.rateCard.id || c?.manual?.reference || ""} · v${c?.cardVersion || 1}`}
                      </td>
                      <td>
                        {commercial ? [dateLabel(start), end && end !== start ? dateLabel(end) : ""].filter(Boolean).join(" – ")
                          : c && end ? `${dateLabel(start)} – ${dateLabel(end)}` : "Dates to confirm"}{" "}
                        {(stay?.roomType || tier?.name) && `· ${stay?.roomType || tier?.name}`}
                        <br />
                        {allocation}
                        {s.type !== "Stay" && participants.length ? (
                          <>
                            <br />
                            {participants.map((t) => t.name).join(", ")}
                          </>
                        ) : null}
                      </td>
                      <td>{money(s.cost)}</td>
                      {!commercial && <td>{money(s.price)}</td>}
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <p>
            Accepted selling total: {money(selected.snapshot.sellingTotal)}.
            Supplier total: {money(selected.snapshot.supplierTotal)}. Customer
            tax: {money(selected.snapshot.customerTax)}.
          </p>
          {details(selected.snapshot.proposal).rooms.map((r, i) => (
            <p key={r.id}>
              Room {i + 1}:{" "}
              {details(selected.snapshot.proposal)
                .travellers.filter((t) => r.travellerIds.includes(t.id))
                .map(
                  (t) =>
                    `${t.name}${t.category === "Child" ? ` (${r.childBeds[t.id] || "With bed"})` : ""}`,
                )
                .join(", ")}
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}

export function LInventory() {
  const [items, setItems] = useState(readInventory),
    [editing, setEditing] = useState<InventoryService | null>(null),
    [error, setError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const edit = (item: InventoryService) => {
    setEditing(structuredClone(item));
    setError("");
    setPhotoError("");
  };
  return (
    <div className="pl-form">
      <p>
        Workspace sample supplier data. One active rate card per vendor service;
        editing creates a new source version.
      </p>
      {editing ? (
        <form
          className="pl-form"
          onSubmit={(e) => {
            e.preventDefault();
            const image = editing.image.trim();
            if (!validInventoryImage(image)) {
              setPhotoError(
                "Use an http(s) photo URL or a relative asset path such as /proposal-media/stay.jpg.",
              );
              photoInput.current?.focus();
              return;
            }
            try {
              const existing = items.find((i) => i.id === editing.id),
                next = {
                  ...editing,
                  image,
                  rateCard: {
                    ...editing.rateCard,
                    serviceId: editing.id,
                    vendorId: editing.vendorId,
                    version: existing ? existing.rateCard.version + 1 : 1,
                  },
                };
              const updated = existing
                ? items.map((i) => (i.id === next.id ? next : i))
                : [...items, next];
              saveInventory(updated);
              setItems(updated);
              setEditing(null);
              setError("");
            } catch (cause) {
              setError((cause as Error).message);
            }
          }}
        >
          <h3>Vendor service and its rate card</h3>
          <div className="pl-grid">
            <Field label="Vendor">
              <input
                required
                value={editing.vendor}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    vendor: e.target.value,
                    vendorId: `vendor-${e.target.value.toLowerCase().replace(/\W+/g, "-")}`,
                  }))
                }
              />
            </Field>
            <Field label="Service name">
              <input
                required
                value={editing.title}
                onChange={(e) =>
                  setEditing((s) => ({ ...s!, title: e.target.value }))
                }
              />
            </Field>
            <Field label="Service type">
              <select
                value={editing.type}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    type: e.target.value,
                    ...(e.target.value === "Flight" && !s!.flight
                      ? {
                          flight: {
                            origin: "",
                            destination: "",
                            stops: 1,
                            checkedBaggageKg: 20,
                            maxLayoverMinutes: 120,
                            overnightLayover: false,
                            cabin: "Economy",
                            returnIncluded: true,
                          },
                        }
                      : {}),
                    rateCard: {
                      ...s!.rateCard,
                      basis:
                        e.target.value === "Stay"
                          ? "room-night"
                          : e.target.value === "Transfer"
                            ? "vehicle"
                            : "person",
                    },
                  }))
                }
              >
                {[
                  "Stay",
                  "Transfer",
                  "Experience",
                  "Flight",
                  "Meal",
                  "Extra",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Location">
              <input
                required
                value={editing.location}
                onChange={(e) =>
                  setEditing((s) => ({ ...s!, location: e.target.value }))
                }
              />
            </Field>
            <Field label="Valid from">
              <input
                required
                type="date"
                value={editing.rateCard.from}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    rateCard: { ...s!.rateCard, from: e.target.value },
                  }))
                }
              />
            </Field>
            <Field label="Valid through">
              <input
                required
                type="date"
                min={editing.rateCard.from}
                value={editing.rateCard.to}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    rateCard: { ...s!.rateCard, to: e.target.value },
                  }))
                }
              />
            </Field>
            <Field label="Rate basis">
              <select
                value={editing.rateCard.basis}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    rateCard: {
                      ...s!.rateCard,
                      basis: e.target
                        .value as InventoryService["rateCard"]["basis"],
                    },
                  }))
                }
              >
                {["room-night", "person", "vehicle", "booking"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Supplier tax (%)">
              <input
                type="number"
                min={0}
                max={100}
                value={editing.rateCard.taxPercent}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    rateCard: {
                      ...s!.rateCard,
                      taxPercent: Number(e.target.value),
                    },
                  }))
                }
              />
            </Field>
            <Field label="Default markup (%)">
              <input
                type="number"
                min={0}
                max={100}
                value={editing.rateCard.markupPercent}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s!,
                    rateCard: {
                      ...s!.rateCard,
                      markupPercent: Number(e.target.value),
                    },
                  }))
                }
              />
            </Field>
          </div>
          <Field label="Hotel / service photo URL">
            <input
              ref={photoInput}
              type="text"
              inputMode="url"
              aria-invalid={!!photoError}
              aria-describedby={
                photoError ? "pl-vendor-photo-error" : undefined
              }
              value={editing.image}
              onChange={(e) => {
                setEditing((s) => ({ ...s!, image: e.target.value }));
                setPhotoError("");
              }}
            />
          </Field>
          {photoError ? (
            <p role="alert" id="pl-vendor-photo-error">
              {photoError}
            </p>
          ) : null}
          <Field label="Internal accessibility and participation notes">
            <textarea
              value={editing.accessibility}
              onChange={(e) =>
                setEditing((s) => ({ ...s!, accessibility: e.target.value }))
              }
            />
          </Field>
          <Field label="Internal service notes">
            <textarea
              value={editing.internalNote || ""}
              onChange={(e) =>
                setEditing((s) => ({ ...s!, internalNote: e.target.value }))
              }
            />
          </Field>
          <Field label="Minimum participant age">
            <input
              type="number"
              min={0}
              max={100}
              value={editing.minAge}
              onChange={(e) =>
                setEditing((s) => ({ ...s!, minAge: Number(e.target.value) }))
              }
            />
          </Field>
          <Field label="Customer service description">
            <textarea
              required
              value={editing.description}
              onChange={(e) =>
                setEditing((s) => ({ ...s!, description: e.target.value }))
              }
            />
          </Field>
          {editing.type === "Flight" && editing.flight ? (
            <fieldset>
              <legend>Flight quotation</legend>
              <div className="pl-grid">
                {(
                  [
                    "origin",
                    "destination",
                    "stops",
                    "checkedBaggageKg",
                    "maxLayoverMinutes",
                    "cabin",
                  ] as const
                ).map((key) => (
                  <Field
                    label={
                      {
                        origin: "Origin airport",
                        destination: "Destination airport",
                        stops: "Maximum stops",
                        checkedBaggageKg: "Checked baggage (kg)",
                        maxLayoverMinutes: "Maximum connection (minutes)",
                        cabin: "Cabin",
                      }[key]
                    }
                    key={key}
                  >
                    <input
                      required
                      type={
                        ["origin", "destination", "cabin"].includes(key)
                          ? "text"
                          : "number"
                      }
                      min={0}
                      value={editing.flight![key]}
                      onChange={(e) =>
                        setEditing((s) => ({
                          ...s!,
                          flight: {
                            ...s!.flight!,
                            [key]: ["origin", "destination", "cabin"].includes(
                              key,
                            )
                              ? e.target.value
                              : Number(e.target.value),
                          },
                        }))
                      }
                    />
                  </Field>
                ))}
              </div>
              <label className="pl-checkbox">
                <input
                  type="checkbox"
                  checked={editing.flight.returnIncluded}
                  onChange={(e) =>
                    setEditing((s) => ({
                      ...s!,
                      flight: {
                        ...s!.flight!,
                        returnIncluded: e.target.checked,
                      },
                    }))
                  }
                />
                Return flight included
              </label>
              <label className="pl-checkbox">
                <input
                  type="checkbox"
                  checked={editing.flight.overnightLayover}
                  onChange={(e) =>
                    setEditing((s) => ({
                      ...s!,
                      flight: {
                        ...s!.flight!,
                        overnightLayover: e.target.checked,
                      },
                    }))
                  }
                />
                Overnight connection
              </label>
            </fieldset>
          ) : null}
          {editing.rateCard.tiers.map((t, index) => (
            <fieldset key={t.id}>
              <legend>Tier {index + 1}</legend>
              <div className="pl-grid">
                {[
                  "name",
                  "mealPlan",
                  ...(editing.rateCard.basis === "room-night"
                    ? [
                        "roomRate",
                        "singleRate",
                        "extraAdult",
                        "childWithBed",
                        "childWithoutBed",
                      ]
                    : editing.rateCard.basis === "person"
                      ? ["adultRate", "childRate", "infantRate"]
                      : ["amount", "seats", "bags"]),
                ].map((key) => (
                  <Field label={key.replace(/([A-Z])/g, " $1")} key={key}>
                    <input
                      required={key !== "mealPlan"}
                      type={
                        ["name", "mealPlan"].includes(key) ? "text" : "number"
                      }
                      min={0}
                      value={t[key as keyof typeof t] ?? ""}
                      onChange={(e) =>
                        setEditing((s) => ({
                          ...s!,
                          rateCard: {
                            ...s!.rateCard,
                            tiers: s!.rateCard.tiers.map((tier, i) =>
                              i === index
                                ? {
                                    ...tier,
                                    [key]: ["name", "mealPlan"].includes(key)
                                      ? e.target.value
                                      : Number(e.target.value),
                                  }
                                : tier,
                            ),
                          },
                        }))
                      }
                    />
                  </Field>
                ))}
              </div>
            </fieldset>
          ))}
          {error ? <p role="alert">{error}</p> : null}
          <div className="pl-actions">
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Save service and rate card
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Button
            variant="primary"
            onClick={() => {
              const id = uid(),
                template = readInventory()[0];
              edit({
                ...template,
                id,
                vendorId: "",
                vendor: "",
                title: "",
                description: "",
                internalNote: "",
                rateCard: {
                  ...template.rateCard,
                  id: `RC-L-${id}`,
                  serviceId: id,
                  vendorId: "",
                  version: 1,
                },
              });
            }}
          >
            Add vendor service
          </Button>
          {items.map((item) => (
            <article className="pl-version" key={item.id}>
              <div>
                <strong>
                  {item.vendor} · {item.title}
                </strong>
                <p>
                  {item.type} · {item.location} · {item.rateCard.id} · v
                  {item.rateCard.version}
                </p>
                <small>
                  {item.rateCard.from}–{item.rateCard.to} ·{" "}
                  {item.rateCard.tiers.map((t) => t.name).join(", ")}
                </small>
              </div>
              <Button size="sm" onClick={() => edit(item)}>
                Edit service and rate card
              </Button>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
