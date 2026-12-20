import { serviceTypes, type Service } from "./model";
import { ItineraryDetailOptions } from "./itinerary-detail-options";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  Button,
  Icon,
  IconButton,
  Modal,
  type IconName,
} from "../../../src/index";
import {
  dateAt,
  kindFor,
  kindsFor,
  modeFor,
  newDay,
  queries,
  type PlannerProposal,
  type ProposalKind,
} from "./direction-model";
const kindIcons: Record<ProposalKind, IconName> = {
  Trip: "route",
  Visa: "passport",
  Flight: "plane",
  Stay: "bed",
  Transfer: "car",
};
const requestKinds: ProposalKind[] = [
  "Trip",
  "Visa",
  "Flight",
  "Stay",
  "Transfer",
];
const field = (label: string, children: ReactNode, hint?: string) => (
  <label className="pd-field">
    <span>{label}</span>
    {children}
    {hint ? <small>{hint}</small> : null}
  </label>
);
export function SetupForm({
  initial,
  creating = false,
  onSave,
  onCancel,
  viewport = false,
  modal = false,
  additionalFields,
}: {
  initial: PlannerProposal;
  creating?: boolean;
  onSave: (p: PlannerProposal) => void;
  onCancel: () => void;
  viewport?: boolean;
  modal?: boolean;
  additionalFields?: ReactNode;
}) {
  const [draft, setDraft] = useState(initial);
  const [end, setEnd] = useState(
    dateAt(initial.start, initial.days.length - 1),
  );
  const [error, setError] = useState("");
  const [trim, setTrim] = useState<PlannerProposal | null>(null);
  const patch = (value: Partial<PlannerProposal>) =>
    setDraft((p) => ({ ...p, ...value }));
  const kind = kindFor(draft);
  const selectedKinds = kindsFor(draft);
  const selectKind = (item: ProposalKind) => {
    setDraft((current) => {
      const selected = kindsFor(current);
      const kinds =
        item === "Trip"
          ? [item]
          : selected.includes(item)
            ? selected.filter((value) => value !== item)
            : [...selected.filter((value) => value !== "Trip"), item];
      return {
        ...current,
        kinds,
        kind: kinds[0] || current.kind,
        editMode: kinds[0] === "Trip" ? "Simple" : "Advanced",
      };
    });
    setError("");
  };
  const adults = draft.travelers - (draft.children || 0) - (draft.infants || 0);
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedKinds.length) {
      setError("Choose Trip or at least one service.");
      return;
    }
    const length =
      kind === "Trip"
        ? Math.round(
            (new Date(`${end}T12:00:00Z`).getTime() -
              new Date(`${draft.start}T12:00:00Z`).getTime()) /
              86400000,
          ) + 1
        : 1;
    if (!Number.isInteger(length) || length < 1 || length > 60) {
      setError("Choose a return date on or after departure, within 60 days.");
      return;
    }
    if ((draft.groups || 1) > draft.travelers) {
      setError(
        "The number of travel groups cannot exceed the number of travelers.",
      );
      return;
    }
    if (draft.travelers > 100) {
      setError("This proposal supports up to 100 travelers across all groups.");
      return;
    }
    const next = {
      ...draft,
      title: draft.title.trim(),
      client: draft.client.trim(),
      destination: draft.destination.trim(),
      days: Array.from(
        { length },
        (_, i) => draft.days[i] || newDay(draft.destination.split(",")[0]),
      ),
      updated: new Date().toISOString(),
    };
    if (!next.title || !next.client || !next.destination) {
      setError("Enter a title, client, and destination.");
      return;
    }
    if (!creating && length < initial.days.length) {
      setTrim(next);
      return;
    }
    onSave(next);
  };
  const actions = (
    <div className="pd-form-footer">
      <Button onClick={onCancel}>Cancel</Button>
      <Button type="submit" variant="primary" trailingIcon="arrow-right">
        {creating ? "Create proposal" : "Save trip details"}
      </Button>
    </div>
  );
  return (
    <form className="pd-setup-page" onSubmit={save}>
      {!modal ? (
        <div className="pd-setup-intro">
          <Button leadingIcon="arrow-left" onClick={onCancel}>
            {creating ? "All queries" : "Back to itinerary"}
          </Button>
          <h1>{creating ? "Create new proposal" : "Trip details"}</h1>
          <p>
            {creating
              ? "Start with the basics. You'll shape the details next."
              : "Keep the essentials in one place."}
          </p>
        </div>
      ) : null}
      <div className="pd-setup-layout">
        <div className="pd-setup-fields">
          <section>
            <div className="pd-section-title">
              <Icon name="file-plus" />
              <div>
                <h2>What are we planning?</h2>
                <p>Choose Trip on its own, or select one or more services.</p>
              </div>
            </div>
            <div
              className="pd-kind-picker"
              role="group"
              aria-label="Proposal type"
            >
              {requestKinds.map((item) => (
                <button
                  type="button"
                  key={item}
                  disabled={!creating}
                  aria-pressed={selectedKinds.includes(item)}
                  onClick={() => selectKind(item)}
                >
                  <Icon name={kindIcons[item]} size="lg" />
                  <strong>{item}</strong>
                  <small>
                    {item === "Trip" ? "Full itinerary" : "Select services"}
                  </small>
                  {selectedKinds.includes(item) ? (
                    <Icon name="check-circle" />
                  ) : null}
                </button>
              ))}
            </div>
          </section>
          <section>
            <div className="pd-section-title">
              <Icon name="users" />
              <div>
                <h2>The people & the plan</h2>
                <p>
                  {draft.queryId
                    ? `Pre-filled from ${draft.queryId}. Adjust anything below.`
                    : "Who is this proposal for?"}
                </p>
              </div>
            </div>
            <div className="pd-field-grid">
              {field(
                "Proposal title",
                <input
                  required
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder={
                    kind === "Trip"
                      ? "e.g. Five days of island time"
                      : `${kind} booking proposal`
                  }
                />,
              )}
              {field(
                "Client / lead traveler",
                <input
                  required
                  maxLength={120}
                  value={draft.client}
                  onChange={(e) => patch({ client: e.target.value })}
                  placeholder="Full name or company"
                />,
              )}
              {field(
                "Destination / route",
                <input
                  required
                  maxLength={160}
                  value={draft.destination}
                  onChange={(e) => patch({ destination: e.target.value })}
                  placeholder="e.g. Bali, Indonesia"
                />,
              )}
              {field(
                kind === "Trip" ? "Departure date" : "Service date",
                <input
                  required
                  type="date"
                  value={draft.start}
                  onChange={(e) => {
                    patch({ start: e.target.value });
                    if (e.target.value > end) setEnd(e.target.value);
                  }}
                />,
              )}
              {kind === "Trip"
                ? field(
                    "Return date",
                    <input
                      required
                      type="date"
                      min={draft.start}
                      max={dateAt(draft.start, 59)}
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />,
                  )
                : null}
            </div>
            <div className="pd-traveler-fields">
              {field(
                "Adults",
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  value={adults}
                  onChange={(e) =>
                    patch({
                      travelers:
                        Number(e.target.value) +
                        (draft.children || 0) +
                        (draft.infants || 0),
                    })
                  }
                />,
              )}
              {field(
                "Children",
                <input
                  required
                  type="number"
                  min={0}
                  max={99}
                  value={draft.children || 0}
                  onChange={(e) =>
                    patch({
                      children: Number(e.target.value),
                      travelers:
                        adults + Number(e.target.value) + (draft.infants || 0),
                    })
                  }
                />,
              )}
              {field(
                "Infants",
                <input
                  required
                  type="number"
                  min={0}
                  max={99}
                  value={draft.infants || 0}
                  onChange={(e) =>
                    patch({
                      infants: Number(e.target.value),
                      travelers:
                        adults + (draft.children || 0) + Number(e.target.value),
                    })
                  }
                />,
              )}
              {field(
                "Travel groups",
                <input
                  required
                  type="number"
                  min={1}
                  max={draft.travelers}
                  value={draft.groups || 1}
                  onChange={(e) => patch({ groups: Number(e.target.value) })}
                />,
              )}
              {kind === "Trip"
                ? field(
                    "Rooms",
                    <input
                      required
                      type="number"
                      min={1}
                      max={100}
                      value={draft.rooms || 1}
                      onChange={(e) => patch({ rooms: Number(e.target.value) })}
                    />,
                  )
                : null}
            </div>
          </section>
          {additionalFields}
          {kind === "Trip" ? (
            <ItineraryDetailOptions
              value={modeFor(draft)}
              creating={creating}
              onChange={(editMode) => patch({ editMode })}
            />
          ) : null}
          {error ? (
            <p className="pd-error" role="alert">
              {error}
            </p>
          ) : null}
          {!viewport ? actions : null}
        </div>
        <aside
          className="pd-setup-aside"
          tabIndex={viewport ? 0 : undefined}
          aria-label="Journey planning guide"
        >
          <div className="pd-route-art">
            <div className="pd-art-orbit" />
            <Icon name={kindIcons[kind]} size="xl" />
            <span className="pd-art-pin">
              <Icon name="map-pin" size="lg" />
            </span>
          </div>
          <h2>
            {kind === "Trip"
              ? "Room for the whole journey."
              : `Just the ${kind.toLowerCase()}. All the essentials.`}
          </h2>
          <p>
            {kind === "Trip"
              ? "Start with your travelers and dates. Then bring each day to life, at the level of detail that works for you."
              : "Add the service, vendor, price, and terms. Your client gets a focused proposal they can accept or decline."}
          </p>
          <ol>
            <li className="is-current">Basic details</li>
            <li>{kind === "Trip" ? "Build the itinerary" : "Add services"}</li>
            <li>Set pricing & terms</li>
            <li>Preview & client decision</li>
          </ol>
          {draft.queryId ? (
            <blockquote>
              <Icon name="message" />
              <p>{queries.find((q) => q.id === draft.queryId)?.note}</p>
              <cite>From the client's query</cite>
            </blockquote>
          ) : null}
        </aside>
      </div>
      {viewport ? actions : null}
      <Modal
        open={!!trim}
        onOpenChange={(open) => {
          if (!open) setTrim(null);
        }}
        title="Shorten this itinerary?"
        description={`${initial.days.length - (trim?.days.length || 0)} day(s) and their services will be removed from the end of the trip.`}
        footer={
          <>
            <Button onClick={() => setTrim(null)}>Keep existing dates</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (trim) onSave(trim);
              }}
            >
              Shorten itinerary
            </Button>
          </>
        }
      >
        <p>Review the services on those days before continuing.</p>
      </Modal>
    </form>
  );
}

const serviceIcon = (type: string): IconName =>
  type === "Visa"
    ? "passport"
    : serviceTypes.find((s) => s.name === type)?.icon || "ticket";
const allTypes = [
  { name: "Visa", icon: "passport" as IconName, hint: "Visa processing" },
  ...serviceTypes,
];
export function ServiceInspector({
  service,
  dayIndex,
  position,
  totalServices,
  onSave,
  onBack,
  onMove,
  onRemove,
  onMedia,
  onDraftChange,
  formId,
  sectioned = false,
}: {
  service: Service;
  dayIndex: number;
  position: number;
  totalServices: number;
  onSave: (s: Service) => void;
  onBack: () => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
  onMedia: () => void;
  onDraftChange?: (service: Service) => void;
  formId?: string;
  sectioned?: boolean;
}) {
  const [draft, setDraft] = useState(service);
  const change = (patch: Partial<Service>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (onDraftChange) onDraftChange(next);
    else onSave(next);
  };
  return (
    <form
      id={formId}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      <div className="pd-inspector-head">
        <button type="button" onClick={onBack}>
          <Icon name="arrow-left" /> Day {dayIndex + 1}
        </button>
        <span>
          <Icon name={serviceIcon(service.type)} />
          {service.type}
        </span>
      </div>
      <div className="pd-inspector-body">
        <h3 className={sectioned ? "pd-service-section" : undefined}>
          Service details
        </h3>
        {!sectioned && service.vendorName ? (
          <p className="pd-vendor-label">
            <Icon name="briefcase" />
            {service.vendorName}
            <small>Example vendor · availability unconfirmed</small>
          </p>
        ) : !sectioned ? (
          <p className="pd-subtle">Custom service. Add your supplier below.</p>
        ) : null}
        {field(
          "Service title",
          <input
            required
            value={draft.title}
            onChange={(e) => change({ title: e.target.value })}
          />,
        )}
        {field(
          "Service type",
          <select
            value={draft.type}
            onChange={(e) => change({ type: e.target.value })}
          >
            {allTypes.map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
          </select>,
        )}
        {field(
          "Vendor / supplier",
          <input
            value={draft.vendorName || ""}
            onChange={(e) =>
              change({
                vendorName: e.target.value,
                vendorId: undefined,
                inventoryItemId: undefined,
              })
            }
            placeholder="Supplier name"
          />,
        )}
        {field(
          "Time",
          <input
            type="time"
            required
            value={draft.time}
            onChange={(e) => change({ time: e.target.value })}
          />,
        )}
        {field(
          "Client description",
          <textarea
            rows={3}
            required
            value={draft.description}
            onChange={(e) => change({ description: e.target.value })}
            placeholder={
              draft.type === "Visa"
                ? "Visa type, processing time, documents, and validity…"
                : "What's included in this service?"
            }
          />,
        )}
        {sectioned ? (
          <h3 className="pd-service-section">Pricing & team notes</h3>
        ) : null}
        <div className="pd-field-grid">
          {field(
            "Client price (INR)",
            <input
              required
              type="number"
              min={0}
              max={99999999}
              step={1}
              value={draft.price}
              onChange={(e) => change({ price: Number(e.target.value) })}
            />,
          )}
          {field(
            "Internal cost (INR)",
            <input
              required
              type="number"
              min={0}
              max={99999999}
              step={1}
              value={draft.cost}
              onChange={(e) => change({ cost: Number(e.target.value) })}
            />,
          )}
        </div>
        {field(
          "Internal operations note",
          <textarea
            rows={2}
            value={draft.internalNote}
            onChange={(e) => change({ internalNote: e.target.value })}
            placeholder="Only visible to your team"
          />,
        )}
        <label className="pd-check">
          <input
            type="checkbox"
            checked={draft.optional}
            onChange={(e) => change({ optional: e.target.checked })}
          />
          Optional service <small>Excluded from the total</small>
        </label>
        {sectioned ? (
          <h3 className="pd-service-section">Client presentation</h3>
        ) : null}
        <div className="pd-service-presentation">
          <span>Client layout</span>
          <div
            className="pd-layout-options"
            role="group"
            aria-label="Client service layout"
          >
            {(
              [
                ["image-left", "Image & text"],
                ["full-image", "Full image"],
                ["text", "Text only"],
              ] as const
            ).map(([layout, label]) => (
              <button
                key={layout}
                type="button"
                aria-pressed={draft.layout === layout}
                onClick={() => change({ layout })}
              >
                <span className={`pd-layout-mini ${layout}`}>
                  <i />
                  <b />
                </span>
                {label}
              </button>
            ))}
          </div>
          <Button leadingIcon="image" onClick={onMedia}>
            {draft.image ? "Change service image" : "Add service image"}
          </Button>
        </div>
        <Button variant="primary" type="submit" leadingIcon="check">
          Save service
        </Button>
        <div className="pd-day-tools">
          <IconButton
            icon="arrow-left"
            aria-label="Move service earlier"
            disabled={position === 0}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon="arrow-right"
            aria-label="Move service later"
            disabled={position === totalServices - 1}
            onClick={() => onMove(1)}
          />
          <Button leadingIcon="trash" onClick={onRemove}>
            Remove
          </Button>
        </div>
      </div>
    </form>
  );
}
