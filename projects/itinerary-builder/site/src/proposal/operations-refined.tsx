import { useEffect, useId, useRef, useState } from "react";
import { StatusChip } from "@paryatech/ui";
import * as Drop from "@radix-ui/react-dropdown-menu";
import {
  ActivityTimeline,
  Button,
  Icon,
  IconButton,
  SegmentedControl,
  SearchField,
  useTheme,
  type IconName,
  type MenuItem,
} from "../../../src/index";
import { dateAt, dateLabel, modeFor } from "./direction-model";
import { money, uid, type Service } from "./model";
import {
  factsFor,
  lineAmount,
  operations,
  quoteFor,
  rateState,
  readiness,
  supplierCostFor,
  versionAvailable,
  type FrozenVersion,
  type OperationalProposal,
  type OperationTab,
  type RateState,
  type ServiceFacts,
} from "./operations-model";
import { OperationField as Field } from "./operations-panels";
import { Panel, Fact } from "./overview-primitives";
import "./operations-refined.css";
import "./proposal-polish.css";
import { VendorCostEditor } from "./vendor-cost-editor";
import { calculateVendorCost } from "./vendor-rates";
import {
  DetailedCalculation,
  OperationalCostEditor,
} from "./operational-cost-editor";
import { costingStatus, supplierMoney } from "./service-rate-cards";
import { HotelRateOptions } from "./hotel-rate-options";

type Patch = (patch: Partial<OperationalProposal>, title?: string) => void;
const stamp = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const sections: { name: OperationTab; icon: IconName }[] = [
  { name: "Overview", icon: "layout-grid" },
  { name: "Itinerary", icon: "route" },
  { name: "Costing", icon: "receipt" },
  { name: "Settings", icon: "settings" },
  { name: "Preview", icon: "eye" },
  { name: "Activity", icon: "history" },
];

export function ProposalOptions({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { theme } = useTheme();
  const enter = () => {
    clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    timer.current = setTimeout(() => setOpen(false), 180);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Drop.Root open={open} onOpenChange={setOpen} modal={false}>
      <Drop.Trigger asChild>
        <IconButton
          icon="more-horizontal"
          variant="ghost"
          aria-label="Proposal options"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") enter();
          }}
          onPointerLeave={leave}
        />
      </Drop.Trigger>
      <Drop.Portal>
        <Drop.Content
          className="pt-menu pi-options"
          data-theme={theme}
          align="end"
          sideOffset={5}
          aria-label="Proposal options"
          onPointerEnter={enter}
          onPointerLeave={leave}
        >
          {items.map((item) => (
            <Drop.Item
              className={`pt-menu-item${item.danger ? " pt-text--danger" : ""}`}
              key={item.id}
              disabled={item.disabled}
              onSelect={item.onSelect}
            >
              {item.icon ? <Icon name={item.icon} size="sm" /> : null}
              {item.label}
            </Drop.Item>
          ))}
        </Drop.Content>
      </Drop.Portal>
    </Drop.Root>
  );
}

export function RefinedHeader({
  p,
  headingRef,
  section,
  onSection,
  onPreview,
  items,
  showPrice = true,
  polished = false,
  hideSettings = false,
  vendorStyle = false,
  onEditDetails,
  resolvedQuote,
  assignee,
  previewExamples,
}: {
  p: OperationalProposal;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  section: OperationTab;
  onSection: (s: OperationTab) => void;
  onPreview: () => void;
  items: MenuItem[];
  showPrice?: boolean;
  polished?: boolean;
  hideSettings?: boolean;
  vendorStyle?: boolean;
  onEditDetails?: () => void;
  resolvedQuote?: { complete: boolean; total: number; unpriced: number };
  /** Optional assignee control shown with the record facts (V4). */
  assignee?: React.ReactNode;
  previewExamples?: React.ReactNode;
}) {
  const o = operations(p);
  const quote = resolvedQuote || quoteFor(p);
  return (
    <>
      <header className="pi-record-header">
        <div
          className={`pi-title-card${vendorStyle ? " pi-vendor-title-card" : ""}`}
        >
          <div className="pi-record-mark">
            <Icon name="route" size="xl" />
          </div>
          <div className="pi-record-title">
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {p.title}
              </h1>
              <span className="pi-status">
                {o.archived ? "Archived" : "Draft"}
              </span>
            </div>
            <p>
              <span>
                <Icon name="user" size="sm" />
                {p.client || "Customer not set"}
              </span>
              <span>
                <Icon name="calendar" size="sm" />
                {dateLabel(p.start)} –{" "}
                {dateLabel(dateAt(p.start, p.days.length - 1))}
              </span>
              <span>
                <Icon name="users" size="sm" />
                {p.travelers} travelers · {p.rooms || 1} room
                {(p.rooms || 1) === 1 ? "" : "s"}
              </span>
              <span className="pi-mode">{modeFor(p)}</span>
              {assignee}
              {showPrice && !polished && previewExamples && !quote.complete ? (
                <StatusChip tone="warning" size="sm">Awaiting rates</StatusChip>
              ) : showPrice && !polished ? (
                <span className="pi-price-tag">
                  {quote.complete ? money(quote.total) : "Awaiting rates"}
                </span>
              ) : null}
            </p>
          </div>
          {showPrice && polished ? (
            <div className="pj-header-quote">
              <span>Proposal total</span>
              <strong>
                {quote.complete ? money(quote.total) : "Awaiting rates"}
              </strong>
              <small>
                {quote.complete
                  ? `For ${p.travelers} travelers`
                  : `${quote.unpriced} services to confirm`}
              </small>
            </div>
          ) : null}
          {vendorStyle && onEditDetails ? (
            <Button
              variant="primary"
              leadingIcon="pencil"
              disabled={o.archived}
              onClick={onEditDetails}
            >
              Edit proposal
            </Button>
          ) : null}
          <ProposalOptions items={items} />
        </div>
      </header>
      <div className="pi-navigation">
        <nav aria-label="Proposal sections">
          {sections
            .filter((v) => !(polished || hideSettings) || v.name !== "Settings")
            .map(({ name, icon }) => (
              <button
                type="button"
                key={name}
                aria-current={name === section ? "page" : undefined}
                onClick={() => onSection(name)}
              >
                <Icon name={icon} size="sm" />
                {name}
                {name === "Itinerary" ? <span>{p.days.length}</span> : null}
              </button>
            ))}
        </nav>
        {!vendorStyle || section === "Preview" ? (
          <Button
            className={vendorStyle ? "pi-preview-open" : undefined}
            size="sm"
            variant={previewExamples ? "secondary" : "primary"}
            leadingIcon="eye"
            onClick={onPreview}
          >
            {vendorStyle ? "Open client preview" : "Preview proposal"}
          </Button>
        ) : null}
        {section === "Preview" && previewExamples}
      </div>
    </>
  );
}

function Edit({
  onClick,
  label = "Edit",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button size="sm" variant="ghost" leadingIcon="pencil" onClick={onClick}>
      {label}
    </Button>
  );
}
export function QuoteCard({
  p,
  onCosting,
}: {
  p: OperationalProposal;
  onCosting?: () => void;
}) {
  const q = quoteFor(p);
  const hasServiceMarkup = Object.values(p.operations?.costings || {}).some(
    (c) => c.markup > 0 || c.detail?.sellingOverride,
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
        {q.complete
          ? ` · ${money(Math.round(q.total / p.travelers))} per person`
          : ""}
      </p>
      <dl>
        <div>
          <dt>
            {p.quotedPrice !== undefined
              ? "Package price"
              : "Included services"}
          </dt>
          <dd>{money(q.base)}</dd>
        </div>
        <div>
          <dt>
            {hasServiceMarkup ? "Additional proposal markup" : "Agency markup"}{" "}
            <small>Internal</small>
          </dt>
          <dd>{money(q.margin)}</dd>
        </div>
        <div>
          <dt>
            Tax {p.pricing?.taxPercent ? `(${p.pricing.taxPercent}%)` : ""}
          </dt>
          <dd>{money(q.tax)}</dd>
        </div>
      </dl>
      {q.unpriced ? (
        <p>
          {q.unpriced} included service{q.unpriced === 1 ? " needs" : "s need"}{" "}
          a rate. Amounts above are partial.
        </p>
      ) : null}
      {onCosting ? (
        <Button onClick={onCosting} trailingIcon="arrow-right">
          Open costing
        </Button>
      ) : (
        <small>
          Rates and taxes are entered by your team. Confirm supplier
          availability before sharing.
        </small>
      )}
    </aside>
  );
}

export interface RefinedOverviewProps {
  polished?: boolean;
  p: OperationalProposal;
  onDetails: () => void;
  onTab: (t: OperationTab) => void;
  onFreeze: () => void;
  onPreview: (v: FrozenVersion) => void;
  onRevise: () => void;
  onRevoke: (v: FrozenVersion) => void;
}
export function RefinedOverview({
  p,
  onDetails,
  onTab,
  onFreeze,
  onPreview,
  onRevise,
  onRevoke,
  polished = false,
}: RefinedOverviewProps) {
  const o = operations(p),
    issues = readiness(p);
  const route = p.days
    .map((d) => d.location)
    .filter((v, i, a) => v && (i === 0 || v !== a[i - 1]));
  const transport = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.type === "Transfer");
  const latest = o.versions.at(-1);
  const unallocatedChildren = Math.max(
    0,
    (p.children || 0) -
      o.rooms.reduce((count, room) => count + room.childAges.length, 0),
  );
  return (
    <section
      className={`pi-page${polished ? " pj-overview" : ""}`}
      aria-label="Proposal overview"
    >
      <div className="pi-overview-grid">
        <div className="pi-stack">
          {polished ? (
            <section className="pj-trip-brief" aria-label="Trip plan summary">
              <div className="pj-trip-brief-heading">
                <span className="pj-destination-icon">
                  <Icon name="map-pin" size="xl" />
                </span>
                <div>
                  <p>
                    {p.days.length} days · {Math.max(0, p.days.length - 1)}{" "}
                    nights
                  </p>
                  <h3>{p.destination || "Plan your destination"}</h3>
                </div>
                <Button
                  size="sm"
                  onClick={() => onTab("Itinerary")}
                  trailingIcon="arrow-right"
                >
                  Open itinerary
                </Button>
              </div>
              <div className="pj-trip-route">
                <span>Your route</span>
                <ol>
                  {route.map((place, i) => (
                    <li key={`${place}-${i}`}>
                      <span className="pj-route-dot" />
                      {place}
                      {i < route.length - 1 ? (
                        <Icon name="arrow-right" size="sm" />
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
              <footer>
                <span>
                  <Icon name="calendar" size="sm" />
                  {dateLabel(p.start)} –{" "}
                  {dateLabel(dateAt(p.start, p.days.length - 1))}
                </span>
                <span>
                  <Icon name="ticket" size="sm" />
                  {p.days.flatMap((d) => d.services).length} services planned
                </span>
              </footer>
            </section>
          ) : null}
          <Panel
            title="Trip requirements"
            className="pi-trip-panel"
            icon="compass"
            action={<Edit label="Edit trip" onClick={onDetails} />}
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
            {!polished ? (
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
            ) : null}
            <div className="pi-panel-foot">
              <span>Version validity</span>
              <span>{o.expiryDays} days from creation</span>
            </div>
          </Panel>
          <Panel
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
                  `${p.travelers - (p.children || 0) - (p.infants || 0)} adult${p.travelers - (p.children || 0) - (p.infants || 0) === 1 ? "" : "s"}`,
                  p.children
                    ? `${p.children} ${p.children === 1 ? "child" : "children"}`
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
                {[
                  ...o.rooms.flatMap((room) =>
                    room.childAges.map(
                      (age) => `Age ${age}, ${room.childBeds.toLowerCase()}`,
                    ),
                  ),
                  unallocatedChildren
                    ? `${unallocatedChildren} ${unallocatedChildren === 1 ? "child" : "children"}: ages and beds not specified`
                    : "",
                ]
                  .filter(Boolean)
                  .join("; ") || "No children"}
              </Fact>
              {o.rooms.length ? (
                o.rooms.map((room, i) => (
                  <Fact key={room.id} label={`Room ${i + 1}`}>
                    {[
                      `${room.adults} adult${room.adults === 1 ? "" : "s"}`,
                      ...room.childAges.map(
                        (age) => `child ${age} ${room.childBeds.toLowerCase()}`,
                      ),
                      room.infants
                        ? `${room.infants} infant${room.infants === 1 ? "" : "s"}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </Fact>
                ))
              ) : (
                <Fact label="Room allocation" wide>
                  Allocate your travelers to rooms using Edit.
                </Fact>
              )}
            </dl>
          </Panel>
          <Panel
            title="Vehicles & transfers"
            className="pi-vehicles-panel"
            icon="car"
            action={
              <Edit label="Plan transport" onClick={() => onTab("Itinerary")} />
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
          </Panel>
          <Panel
            title="Customer versions"
            className="pi-versions-panel"
            icon="copy"
            action={
              <Button
                size="sm"
                variant="primary"
                leadingIcon="plus"
                disabled={!!issues.length || o.archived}
                onClick={onFreeze}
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
            {o.versions.length ? (
              <div className="pi-versions">
                {o.versions
                  .slice()
                  .reverse()
                  .map((v) => (
                    <article key={v.id}>
                      <div className="pi-version-label">v{v.number}</div>
                      <div>
                        <strong>Version {v.number}</strong>
                        <small>
                          {stamp(v.created)} ·{" "}
                          {v.revoked
                            ? "Revoked"
                            : !versionAvailable(v)
                              ? "Expired"
                              : v.response?.status || "Awaiting local response"}
                        </small>
                        <small>Valid until {stamp(v.expires)}</small>
                        {v.response ? (
                          <p>
                            {v.response.name}
                            {v.response.note ? `: ${v.response.note}` : ""}
                          </p>
                        ) : null}
                      </div>
                      <span className="pi-price-tag">
                        {money(v.document.quotedPrice || 0)}
                      </span>
                      <div className="pi-version-actions">
                        <Button size="sm" onClick={() => onPreview(v)}>
                          Review version {v.number}
                        </Button>
                        {versionAvailable(v) ? (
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
                  ))}
              </div>
            ) : (
              <div className="pi-empty pi-empty-inline">
                <Icon name="file" size="lg" />
                <div>
                  <strong>Your first version starts here</strong>
                  <p>
                    Finish the details below, then create a customer version.
                  </p>
                </div>
              </div>
            )}
          </Panel>
          <details className="pi-record-details">
            <summary>
              Record details <Icon name="chevron-down" size="sm" />
            </summary>
            <dl className="pi-facts">
              <Fact label="Proposal ID">{p.id}</Fact>
              <Fact label="Last updated">{stamp(p.updated)}</Fact>
              <Fact label="Source" wide>
                {o.source || "Created from scratch"}
              </Fact>
            </dl>
          </details>
        </div>
        <aside className="pi-stack pi-overview-aside">
          <QuoteCard p={p} onCosting={() => onTab("Costing")} />
          <Panel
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
                  (latest ? "Version ready for review" : "Not shared yet")}
              </strong>
              <p>
                {latest?.response
                  ? `${latest.response.name} responded to version ${latest.number}.`
                  : latest
                    ? `Version ${latest.number} is saved locally. Customer views are not tracked in this demo.`
                    : "Create a customer version when your proposal is ready."}
              </p>
              <small>Local review only · nothing is sent</small>
            </div>
          </Panel>
        </aside>
      </div>
    </section>
  );
}

export function PolishedOverview(props: RefinedOverviewProps) {
  return <RefinedOverview {...props} polished />;
}

const basicCostTabs: { name: string; icon: IconName; types: string[] }[] = [
  { name: "Hotels", icon: "bed", types: ["Stay"] },
  { name: "Transport", icon: "car", types: ["Transfer", "Train", "Ferry"] },
  { name: "Flights", icon: "plane", types: ["Flight"] },
  { name: "Activities", icon: "compass", types: ["Experience"] },
  { name: "Custom", icon: "ticket", types: ["Meal", "Visa", "Extra"] },
];
function RateEditor({
  p,
  s,
  day,
  onPatch,
  onCancel,
  onDirtyChange,
}: {
  p: OperationalProposal;
  s: Service;
  day: number;
  onPatch: Patch;
  onCancel: () => void;
  onDirtyChange?: (value: boolean) => void;
}) {
  const [price, setPrice] = useState(s.price),
    [cost, setCost] = useState(s.cost);
  const [state, setState] = useState<RateState>(rateState(p, s));
  const [facts, setFacts] = useState(factsFor(p, s, day));
  const [optional, setOptional] = useState(s.optional);
  const f = (patch: Partial<ServiceFacts>) =>
    setFacts((v) => ({ ...v, ...patch }));
  return (
    <form
      className="pi-inline-editor"
      onChange={() => onDirtyChange?.(true)}
      onSubmit={(e) => {
        e.preventDefault();
        if (facts.endDay < facts.startDay) return;
        const o = operations(p);
        const costings = { ...o.costings };
        delete costings[s.id];
        onPatch(
          {
            days: p.days.map((d) => ({
              ...d,
              services: d.services.map((v) =>
                v.id === s.id
                  ? {
                      ...v,
                      price: state === "Included at no charge" ? 0 : price,
                      cost,
                      optional,
                    }
                  : v,
              ),
            })),
            operations: {
              ...o,
              costings,
              rates: { ...o.rates, [s.id]: state },
              facts: { ...o.facts, [s.id]: facts },
            },
          },
          `Updated rate: ${s.title}`,
        );
        onCancel();
      }}
    >
      <h4>Rate & quantity</h4>
      <div className="pd-field-grid">
        <Field label="Rate status">
          <select
            value={state}
            onChange={(e) => setState(e.target.value as RateState)}
          >
            <option>Unpriced</option>
            <option>Priced</option>
            <option>Included at no charge</option>
          </select>
        </Field>
        <Field label="Pricing basis">
          <select
            value={facts.basis}
            onChange={(e) =>
              f({ basis: e.target.value as ServiceFacts["basis"] })
            }
          >
            {["Total", "Per person", "Per room", "Per vehicle"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Unit client rate (INR)">
          <input
            type="number"
            min={state === "Priced" ? 1 : 0}
            max={99999999}
            required
            disabled={state !== "Priced"}
            value={price}
            onChange={(e) => setPrice(Number(e.target.value))}
          />
        </Field>
        <Field label="Quantity">
          <input
            type="number"
            min={1}
            max={100}
            required
            value={facts.quantity}
            onChange={(e) => f({ quantity: Number(e.target.value) })}
          />
        </Field>
        <Field label="From day">
          <input
            type="number"
            required
            min={1}
            max={p.days.length}
            value={facts.startDay}
            onChange={(e) =>
              f({
                startDay: Number(e.target.value),
                endDay: Math.max(facts.endDay, Number(e.target.value)),
              })
            }
          />
        </Field>
        <Field label="To day">
          <input
            type="number"
            required
            min={facts.startDay}
            max={p.days.length}
            value={facts.endDay}
            onChange={(e) => f({ endDay: Number(e.target.value) })}
          />
        </Field>
        <Field label="Supplier cost (internal, total INR)">
          <input
            type="number"
            min={0}
            max={99999999}
            required
            value={cost}
            onChange={(e) => setCost(Number(e.target.value))}
          />
        </Field>
      </div>
      <label className="ph-check">
        <input
          type="checkbox"
          checked={optional}
          onChange={(e) => setOptional(e.target.checked)}
        />
        Optional service · exclude from quote
      </label>
      <div className="pi-form-actions">
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit">
          Save rate
        </Button>
      </div>
    </form>
  );
}
function CustomCost({
  p,
  onPatch,
  onCancel,
}: {
  p: OperationalProposal;
  onPatch: Patch;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(""),
    [amount, setAmount] = useState(0),
    [description, setDescription] = useState("");
  return (
    <form
      className="pi-inline-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || !p.days.length) return;
        const s: Service = {
          id: uid(),
          type: "Extra",
          title: title.trim(),
          description: description.trim() || title.trim(),
          price: amount,
          cost: 0,
          time: "",
          image: "",
          internalNote: "",
          layout: "text",
          optional: false,
        };
        const o = operations(p);
        onPatch(
          {
            days: p.days.map((d, i) =>
              i === 0 ? { ...d, services: [...d.services, s] } : d,
            ),
            operations: {
              ...o,
              rates: { ...o.rates, [s.id]: amount > 0 ? "Priced" : "Unpriced" },
            },
          },
          `Added custom cost: ${s.title}`,
        );
        onCancel();
      }}
    >
      <h4>Add custom cost</h4>
      <div className="pd-field-grid">
        <Field label="Cost name">
          <input
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label="Client amount (INR)">
          <input
            type="number"
            min={0}
            max={99999999}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </Field>
      </div>
      <Field label="Customer description">
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <p className="pi-muted">
        Added to Day 1. A zero amount remains unpriced until reviewed.
      </p>
      <div className="pi-form-actions">
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit">
          Add cost
        </Button>
      </div>
    </form>
  );
}

export function RefinedCosting({
  p,
  onPatch,
  onTab,
  onDirtyChange,
  vendorRates = false,
  operationalRates = false,
}: {
  p: OperationalProposal;
  onPatch: Patch;
  onTab: (t: OperationTab) => void;
  onDirtyChange: (dirty: boolean) => void;
  vendorRates?: boolean;
  operationalRates?: boolean;
}) {
  const costTabs = operationalRates
    ? [
        ...basicCostTabs.slice(0, 4),
        { name: "Visa", icon: "file-text" as IconName, types: ["Visa"] },
        { ...basicCostTabs[4], types: ["Meal", "Extra"] },
      ]
    : basicCostTabs;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All services");
  const [tab, setTab] = useState("Hotels"),
    [editing, setEditing] = useState<string | null>(null),
    [adding, setAdding] = useState(false);
  const [rateDirty, setRateDirty] = useState(false);
  const closeEditor = () => {
    setEditing(null);
    setRateDirty(false);
  };
  const [pricing, setPricing] = useState(
    p.pricing || {
      taxPercent: 0,
      marginMode: "overall" as const,
      marginPercent: 0,
      serviceMargins: {},
    },
  );
  const [packagePrice, setPackagePrice] = useState(
    p.quotedPrice?.toString() || "",
  );
  const [terms, setTerms] = useState(p.terms),
    [inclusions, setInclusions] = useState(p.inclusions),
    [exclusions, setExclusions] = useState(p.exclusions);
  const [saved, setSaved] = useState(false);
  const tabId = useId();
  const dirty =
    JSON.stringify(pricing) !==
      JSON.stringify(
        p.pricing || {
          taxPercent: 0,
          marginMode: "overall",
          marginPercent: 0,
          serviceMargins: {},
        },
      ) ||
    packagePrice !== (p.quotedPrice?.toString() || "") ||
    terms !== p.terms ||
    inclusions !== p.inclusions ||
    exclusions !== p.exclusions;
  const o = operations(p),
    q = quoteFor(p);
  useEffect(() => {
    onDirtyChange(dirty || rateDirty || editing !== null || adding);
    return () => onDirtyChange(false);
  }, [dirty, rateDirty, editing, adding, onDirtyChange]);
  const preview = {
    ...p,
    pricing,
    quotedPrice: packagePrice === "" ? undefined : Number(packagePrice),
  };
  const lines = p.days.flatMap((d, i) =>
    d.services.map((s) => ({
      d,
      s,
      day: i + 1,
      calculation: o.costings?.[s.id]
        ? calculateVendorCost(p, s, o.costings[s.id])
        : undefined,
    })),
  );
  const lineStatus = (line: (typeof lines)[number]) =>
    line.calculation
      ? costingStatus(line.calculation)
      : rateState(p, line.s) === "Unpriced"
        ? "Needs rate"
        : "Manual quote";
  const needsAttention = (line: (typeof lines)[number]) =>
    line.calculation
      ? !!line.calculation.issues.length
      : rateState(p, line.s) === "Unpriced";
  const attention = lines.filter(
    (line) => !line.s.optional && needsAttention(line),
  );
  const currentTab = costTabs.find((t) => t.name === tab)!;
  const filtered = lines.filter(
    (line) =>
      (currentTab.types.includes(line.s.type) ||
        (tab === "Custom" &&
          !costTabs.some((t) => t.types.includes(line.s.type)))) &&
      (!operationalRates ||
        ((!search.trim() ||
          `${line.s.title} ${line.s.vendorName || ""} ${line.calculation?.card?.code || ""}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())) &&
          (statusFilter === "All services" ||
            (statusFilter === "Needs attention" && needsAttention(line)) ||
            lineStatus(line) === statusFilter))),
  );
  useEffect(() => {
    if (!dirty && !rateDirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    addEventListener("beforeunload", guard);
    return () => removeEventListener("beforeunload", guard);
  }, [dirty, rateDirty]);
  return (
    <section
      className={`pi-page${vendorRates ? " pj-operational-costing" : ""}${operationalRates ? " pi-detailed-costing" : ""}`}
      aria-label="Proposal costing"
    >
      <div className="pi-cost-layout">
        <div className="pi-stack">
          {operationalRates && attention.length ? (
            <div className="pi-cost-review-strip">
              <Icon name="alert-circle" />
              <div>
                <strong>
                  {attention.length} included service
                  {attention.length === 1 ? "" : "s"} need attention
                </strong>
                <p>
                  {
                    attention.filter(
                      (line) => line.calculation?.blocking?.length,
                    ).length
                  }{" "}
                  cannot sell · missing rates and supplier confirmations remain
                  unresolved
                </p>
              </div>
              <Button
                size="sm"
                disabled={rateDirty || o.archived}
                onClick={() => {
                  const first = attention[0];
                  setStatusFilter("Needs attention");
                  setSearch("");
                  setTab(
                    costTabs.find((t) => t.types.includes(first.s.type))
                      ?.name || "Custom",
                  );
                  setEditing(first.s.id);
                }}
              >
                Review issues
              </Button>
            </div>
          ) : null}
          <section className="pi-panel pi-services" aria-label="Service costs">
            {operationalRates ? (
              <div className="pi-cost-list-tools">
                <SearchField
                  aria-label="Search service costing"
                  placeholder="Search service, vendor or rate card"
                  value={search}
                  disabled={rateDirty}
                  onValueChange={setSearch}
                />
                <Field label="Costing status">
                  <select
                    disabled={rateDirty}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    {[
                      "All services",
                      "Needs attention",
                      "Cannot sell",
                      "Needs rate",
                      "Needs confirmation",
                      "Needs review",
                      "Calculated",
                      "Manual override",
                      "Manual quote",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
              </div>
            ) : null}
            <div
              role="tablist"
              aria-label="Cost categories"
              className="pi-cost-tabs"
              tabIndex={vendorRates && rateDirty ? 0 : undefined}
            >
              {costTabs.map((t, i) => {
                const count = lines.filter(
                  ({ s }) =>
                    t.types.includes(s.type) ||
                    (t.name === "Custom" &&
                      !costTabs.some((c) => c.types.includes(s.type))),
                ).length;
                return (
                  <button
                    key={t.name}
                    id={`${tabId}-${t.name}`}
                    role="tab"
                    type="button"
                    disabled={vendorRates && rateDirty}
                    aria-selected={tab === t.name}
                    aria-controls={`${tabId}-panel`}
                    tabIndex={tab === t.name ? 0 : -1}
                    onClick={() => {
                      setTab(t.name);
                      setEditing(null);
                    }}
                    onKeyDown={(e) => {
                      if (
                        !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                          e.key,
                        )
                      )
                        return;
                      e.preventDefault();
                      const index =
                        e.key === "Home"
                          ? 0
                          : e.key === "End"
                            ? costTabs.length - 1
                            : (i +
                                (e.key === "ArrowRight" ? 1 : -1) +
                                costTabs.length) %
                              costTabs.length;
                      setTab(costTabs[index].name);
                      setEditing(null);
                      document
                        .getElementById(`${tabId}-${costTabs[index].name}`)
                        ?.focus();
                    }}
                  >
                    <Icon name={t.icon} size="sm" />
                    {t.name}
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>
            <div
              role="tabpanel"
              id={`${tabId}-panel`}
              aria-labelledby={`${tabId}-${tab}`}
              tabIndex={0}
            >
              <div className="pi-service-table-head">
                <h3>{tab}</h3>
                <span>
                  {filtered.length} arrangement
                  {filtered.length === 1 ? "" : "s"}
                </span>
                <Button
                  size="sm"
                  leadingIcon="plus"
                  disabled={vendorRates && (rateDirty || o.archived)}
                  onClick={() => {
                    setTab("Custom");
                    setAdding(true);
                    setEditing(null);
                  }}
                >
                  Add custom cost
                </Button>
              </div>
              {adding && tab === "Custom" ? (
                <CustomCost
                  p={p}
                  onPatch={onPatch}
                  onCancel={() => setAdding(false)}
                />
              ) : null}
              {filtered.length ? (
                filtered.map(({ s, day, calculation }) => {
                  const facts = factsFor(p, s, day);
                  const source = o.costings?.[s.id];
                  const state = calculation
                    ? calculation.issues.length
                      ? "Unpriced"
                      : source?.noCharge
                        ? "Included at no charge"
                        : "Priced"
                    : rateState(p, s);
                  return (
                    <article className="pi-cost-line" key={s.id}>
                      <div className="pi-cost-line-main">
                        <span className="pi-mini-icon">
                          <Icon name={currentTab.icon} />
                        </span>
                        <div>
                          <strong>{s.title}</strong>
                          <p>
                            Day {facts.startDay}
                            {facts.endDay !== facts.startDay
                              ? `–${facts.endDay}`
                              : ""}{" "}
                            · {s.optional ? "Optional, excluded" : "Included"}
                          </p>
                          <small>
                            {facts.basis}
                            {facts.basis !== "Total"
                              ? ` · ${facts.quantity} × ${money(s.price)}${facts.basis === "Per room" ? ` × ${Math.max(1, facts.endDay - facts.startDay)} nights` : ""}`
                              : ""}
                            {s.vendorName ? ` · ${s.vendorName}` : ""}
                          </small>
                          {vendorRates ? (
                            <>
                              <span className="pj-line-source">
                                <Icon
                                  name={source ? "receipt" : "pencil"}
                                  size="sm"
                                />
                                {calculation?.card
                                  ? `${calculation.card.code} · v${source!.cardVersion}`
                                  : "Manual rate · no vendor card linked"}
                              </span>
                              <div className="pj-line-costs">
                                <span>
                                  {operationalRates &&
                                  calculation?.issues.length
                                    ? "Known supplier subtotal"
                                    : "Supplier"}{" "}
                                  <strong>
                                    {operationalRates &&
                                    calculation?.blocking?.length
                                      ? "Unavailable"
                                      : (operationalRates
                                          ? supplierMoney
                                          : money)(
                                          operationalRates &&
                                            calculation?.issues.length
                                            ? calculation.subtotal
                                            : supplierCostFor(p, s),
                                        )}
                                  </strong>
                                </span>
                                <span>
                                  {operationalRates &&
                                  calculation?.issues.length
                                    ? "Provisional sell"
                                    : "Service sell"}{" "}
                                  <strong>
                                    {operationalRates &&
                                    calculation?.blocking?.length
                                      ? "Unavailable"
                                      : money(lineAmount(p, s))}
                                  </strong>
                                </span>
                                {operationalRates ? (
                                  <span>
                                    Profit before proposal adjustments{" "}
                                    <strong>
                                      {calculation?.issues.length
                                        ? "Pending"
                                        : supplierMoney(
                                            (calculation?.sell ??
                                              lineAmount(p, s)) -
                                              (calculation?.supplierTotal ??
                                                s.cost),
                                          )}
                                    </strong>
                                  </span>
                                ) : null}
                                {source ? (
                                  <span>
                                    {calculation!.issues.length
                                      ? "Needs confirmation"
                                      : "Rate card applied"}
                                  </span>
                                ) : null}
                              </div>
                            </>
                          ) : null}
                        </div>
                        {operationalRates ? (
                          <span
                            className="pi-cost-state"
                            data-state={
                              calculation
                                ? costingStatus(calculation)
                                : state === "Unpriced"
                                  ? "Needs rate"
                                  : "Manual quote"
                            }
                          >
                            {calculation
                              ? costingStatus(calculation)
                              : state === "Unpriced"
                                ? "Needs rate"
                                : "Manual quote"}
                          </span>
                        ) : (
                          <span className="pi-price-tag">
                            {state === "Unpriced"
                              ? "Rate needed"
                              : state === "Included at no charge"
                                ? "No charge"
                                : money(lineAmount(p, s))}
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          leadingIcon="pencil"
                          aria-label={`Edit rate for ${s.title}`}
                          disabled={vendorRates && (rateDirty || o.archived)}
                          onClick={() =>
                            setEditing(editing === s.id ? null : s.id)
                          }
                        >
                          {operationalRates ? "Edit costing" : "Edit rate"}
                        </Button>
                      </div>
                      {operationalRates &&
                      s.type === "Stay" &&
                      editing !== s.id ? (
                        <HotelRateOptions
                          key={JSON.stringify([
                            s.id,
                            source,
                            p.start,
                            p.travelers,
                            p.rooms,
                            o.rooms,
                            p.days.map((d) => [d.id, d.location]),
                          ])}
                          p={p}
                          s={s}
                          day={day}
                          disabled={rateDirty}
                          onPatch={onPatch}
                          onDirtyChange={setRateDirty}
                        />
                      ) : null}
                      {vendorRates &&
                      calculation?.issues.length &&
                      editing !== s.id ? (
                        <div className="pj-cost-issue-list">
                          <strong>Review costing</strong>
                          <ul>
                            {calculation.issues.map((v) => (
                              <li key={v}>{v}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {operationalRates && calculation && editing !== s.id ? (
                        <details className="pi-line-audit">
                          <summary>View saved calculation & source</summary>
                          <DetailedCalculation result={calculation} />
                        </details>
                      ) : null}
                      {editing === s.id ? (
                        vendorRates ? (
                          operationalRates || source?.detail ? (
                            <OperationalCostEditor
                              key={s.id}
                              p={p}
                              s={s}
                              day={day}
                              onPatch={onPatch}
                              onCancel={closeEditor}
                              onDirtyChange={setRateDirty}
                              manualEditor={
                                <RateEditor
                                  p={p}
                                  s={s}
                                  day={day}
                                  onPatch={onPatch}
                                  onCancel={closeEditor}
                                  onDirtyChange={setRateDirty}
                                />
                              }
                            />
                          ) : (
                            <VendorCostEditor
                              key={s.id}
                              p={p}
                              s={s}
                              day={day}
                              onPatch={onPatch}
                              onCancel={closeEditor}
                              onDirtyChange={setRateDirty}
                              manualEditor={
                                <RateEditor
                                  p={p}
                                  s={s}
                                  day={day}
                                  onPatch={onPatch}
                                  onCancel={closeEditor}
                                  onDirtyChange={setRateDirty}
                                />
                              }
                            />
                          )
                        ) : (
                          <RateEditor
                            key={s.id}
                            p={p}
                            s={s}
                            day={day}
                            onPatch={onPatch}
                            onCancel={() => setEditing(null)}
                          />
                        )
                      ) : null}
                    </article>
                  );
                })
              ) : !adding || tab !== "Custom" ? (
                <div className="pi-empty">
                  <span className="pi-mini-icon">
                    <Icon name={currentTab.icon} size="xl" />
                  </span>
                  <strong>
                    {operationalRates &&
                    (search || statusFilter !== "All services")
                      ? "No services match these filters"
                      : `No ${tab.toLowerCase()} to price yet`}
                  </strong>
                  <p>
                    {operationalRates &&
                    (search || statusFilter !== "All services")
                      ? "Clear the search or change the costing status to see other services."
                      : tab === "Custom"
                        ? "Add insurance, fees, meals, visas, or another custom cost."
                        : `Add ${tab.toLowerCase()} in the itinerary. Their rates will appear here.`}
                  </p>
                  <Button
                    size="sm"
                    onClick={() =>
                      operationalRates &&
                      (search || statusFilter !== "All services")
                        ? (setSearch(""), setStatusFilter("All services"))
                        : tab === "Custom"
                          ? setAdding(true)
                          : onTab("Itinerary")
                    }
                  >
                    {operationalRates &&
                    (search || statusFilter !== "All services")
                      ? "Clear costing filters"
                      : tab === "Custom"
                        ? "Add custom cost"
                        : "Open itinerary"}
                  </Button>
                </div>
              ) : null}
            </div>
          </section>
          <form
            className="pi-panel pi-pricing-rules"
            onSubmit={(e) => {
              e.preventDefault();
              onPatch(
                {
                  pricing,
                  quotedPrice:
                    packagePrice === "" ? undefined : Number(packagePrice),
                  terms,
                  inclusions,
                  exclusions,
                },
                "Updated pricing & terms",
              );
              setSaved(true);
            }}
          >
            <header>
              <h3>
                <Icon name="sliders" />
                Pricing & terms
              </h3>
              <span className="pi-muted">
                {dirty
                  ? "Unsaved changes"
                  : saved
                    ? "Saved locally"
                    : "INR · whole rupees"}
              </span>
            </header>
            <div className="pi-form-body">
              <div className="pd-field-grid">
                <Field label="Package price (INR, optional)">
                  <input
                    type="number"
                    min={1}
                    max={99999999}
                    placeholder="Use included service rates"
                    value={packagePrice}
                    onChange={(e) => {
                      setPackagePrice(e.target.value);
                      if (e.target.value)
                        setPricing((v) => ({ ...v, marginMode: "overall" }));
                    }}
                  />
                </Field>
                <Field label="Tax (%)">
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    step={0.01}
                    value={pricing.taxPercent}
                    onChange={(e) =>
                      setPricing((v) => ({
                        ...v,
                        taxPercent: Number(e.target.value),
                      }))
                    }
                  />
                </Field>
                <Field
                  label={
                    vendorRates
                      ? "Additional agency markup"
                      : "Apply agency markup"
                  }
                >
                  <select
                    value={pricing.marginMode}
                    onChange={(e) =>
                      setPricing((v) => ({
                        ...v,
                        marginMode: e.target.value as "overall" | "service",
                      }))
                    }
                  >
                    <option value="overall">To the whole proposal</option>
                    <option value="service" disabled={packagePrice !== ""}>
                      Per service
                    </option>
                  </select>
                </Field>
                {pricing.marginMode === "overall" ? (
                  <Field label="Agency markup (%)">
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      step={0.01}
                      value={pricing.marginPercent}
                      onChange={(e) =>
                        setPricing((v) => ({
                          ...v,
                          marginPercent: Number(e.target.value),
                        }))
                      }
                    />
                  </Field>
                ) : null}
              </div>
              {pricing.marginMode === "service" ? (
                <div className="pi-service-markups">
                  {lines
                    .filter(({ s }) => !s.optional)
                    .map(({ s }) => (
                      <Field label={`Markup percent for ${s.title}`} key={s.id}>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          required
                          step={0.01}
                          value={pricing.serviceMargins[s.id] || 0}
                          onChange={(e) =>
                            setPricing((v) => ({
                              ...v,
                              serviceMargins: {
                                ...v.serviceMargins,
                                [s.id]: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </Field>
                    ))}
                </div>
              ) : null}
              <div className="pi-form-divider">
                <h4>Inclusions & terms</h4>
                <div className="pd-field-grid">
                  <Field label="Inclusions">
                    <textarea
                      rows={3}
                      value={inclusions}
                      onChange={(e) => setInclusions(e.target.value)}
                    />
                  </Field>
                  <Field label="Exclusions">
                    <textarea
                      rows={3}
                      value={exclusions}
                      onChange={(e) => setExclusions(e.target.value)}
                    />
                  </Field>
                </div>
                <Field label="Payment & cancellation terms">
                  <textarea
                    required
                    rows={4}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                  />
                </Field>
              </div>
              <label className="ph-check">
                <input
                  type="checkbox"
                  checked={o.ratesReviewed}
                  onChange={(e) =>
                    onPatch(
                      { operations: { ...o, ratesReviewed: e.target.checked } },
                      "Rate validity reviewed",
                    )
                  }
                />
                <span>
                  I have reviewed the dates, party, rates, and supplier
                  validity.
                </span>
              </label>
            </div>
            <footer className="pi-form-actions">
              <span className="pi-muted" role="status">
                {dirty
                  ? "Save to update the proposal quote"
                  : saved
                    ? "Pricing & terms saved"
                    : "Optional services stay outside the total"}
              </span>
              <Button type="submit" variant="primary" leadingIcon="check">
                Save pricing & terms
              </Button>
            </footer>
          </form>
        </div>
        <aside className="pi-stack pi-cost-aside">
          <QuoteCard p={preview} />
          <p className="pi-quote-caption">
            {dirty
              ? "Preview of your unsaved pricing changes"
              : "Current saved proposal price"}
          </p>
          {q.unpriced ? (
            <div className="pi-rate-notice">
              <Icon name="alert-circle" />
              <div>
                <strong>
                  {q.unpriced} rate{q.unpriced === 1 ? "" : "s"} to complete
                </strong>
                <p>
                  Review service rates or explicitly include them at no charge
                  before creating a version.
                </p>
              </div>
            </div>
          ) : null}
          <div className="pi-help">
            <Icon name="lock" />
            <p>
              Supplier costs and agency markup are internal. Your customer sees
              their final quote.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}

export function RefinedActivity({
  p,
  onPatch,
  showTeamNotes = true,
  designSystem = false,
}: {
  p: OperationalProposal;
  onPatch: Patch;
  showTeamNotes?: boolean;
  designSystem?: boolean;
}) {
  const [filter, setFilter] = useState("All activity"),
    [text, setText] = useState("");
  const [presentation, setPresentation] = useState<"timeline" | "table">(
    "timeline",
  );
  const [showAll, setShowAll] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const o = operations(p);
  const items = o.events
    .slice()
    .reverse()
    .filter(
      (e) =>
        filter === "All activity" ||
        (filter === "Team notes"
          ? /note/i.test(e.title)
          : /version|revision/i.test(e.title)),
    )
    .map((e) => ({
      id: e.id,
      at: e.at,
      title: e.title,
      description: e.note,
      icon: (/version/i.test(e.title)
        ? "file"
        : /note/i.test(e.title)
          ? "message"
          : "check-circle") as IconName,
      actor: e.actor ? { name: e.actor } : undefined,
    }));
  const history = items.filter((e) =>
    `${e.title} ${e.description || ""} ${e.actor?.name || ""}`
      .toLowerCase()
      .includes(historyQuery.toLowerCase()),
  );
  return (
    <section
      className={`pi-page${showTeamNotes ? "" : " pj-activity"}`}
      aria-label="Proposal activity"
    >
      <div className="pi-activity-grid">
        <Panel
          title={
            designSystem
              ? showAll
                ? "All activity"
                : "Recent activity"
              : "Proposal history"
          }
          icon="history"
          action={
            designSystem ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setShowAll(!showAll);
                  setHistoryQuery("");
                }}
              >
                {showAll ? "Show recent" : "View all activity"}
              </Button>
            ) : undefined
          }
        >
          {designSystem && showAll ? (
            <div className="pi-ds-activity-controls">
              <SearchField
                aria-label="Search proposal activity"
                placeholder="Search activity"
                value={historyQuery}
                onValueChange={setHistoryQuery}
              />
            </div>
          ) : null}
          <div
            className="pi-activity-filters"
            role="group"
            aria-label="Activity filters"
          >
            {(showTeamNotes
              ? ["All activity", "Team notes", "Customer versions"]
              : ["All activity", "Customer versions"]
            ).map((v) => (
              <button
                key={v}
                aria-pressed={filter === v}
                onClick={() => setFilter(v)}
              >
                {v}
              </button>
            ))}
            {!showTeamNotes ? (
              <SegmentedControl
                aria-label="Activity presentation"
                value={presentation}
                onValueChange={(value) =>
                  setPresentation(value as "timeline" | "table")
                }
                options={[
                  { value: "timeline", label: "Timeline", icon: "history" },
                  { value: "table", label: "Table", icon: "table" },
                ]}
              />
            ) : null}
          </div>
          <div className={designSystem ? "pi-ds-activity" : "pi-timeline"}>
            <ActivityTimeline
              items={
                designSystem ? (showAll ? history : history.slice(0, 4)) : items
              }
              marker={designSystem ? "dot" : showTeamNotes ? "icon" : "dot"}
              actorPlacement={designSystem ? "column" : "below"}
              presentation={presentation}
              label="Proposal history"
              emptyText="No activity in this category yet."
            />
          </div>
        </Panel>
        {showTeamNotes ? (
          <div className="pi-stack">
            <Panel title="Team notes" icon="message">
              <form
                className="pi-note-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  const at = new Date().toISOString();
                  onPatch(
                    {
                      operations: {
                        ...o,
                        notes: [
                          ...o.notes,
                          { id: uid(), at, text: text.trim() },
                        ],
                      },
                    },
                    "Added team note",
                  );
                  setText("");
                }}
              >
                <Field label="Team note">
                  <textarea
                    rows={4}
                    required
                    maxLength={5000}
                    placeholder="Add context for your team…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                </Field>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  leadingIcon="plus"
                >
                  Add team note
                </Button>
              </form>
              {o.notes.length ? (
                <div className="pi-notes">
                  {o.notes
                    .slice()
                    .reverse()
                    .map((n) => (
                      <article key={n.id}>
                        <p>{n.text}</p>
                        <small>{stamp(n.at)}</small>
                      </article>
                    ))}
                </div>
              ) : (
                <p className="pi-no-notes">
                  Keep follow-ups and handover notes here.
                </p>
              )}
            </Panel>
            <div className="pi-help">
              <Icon name="info" />
              <p>
                Activity is stored in this browser. Customer view tracking and
                delivery require a connected service.
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
