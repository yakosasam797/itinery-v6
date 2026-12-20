import { useState, type ReactNode } from "react";
import { Button, Icon } from "../../../src/index";
import { money, uid, type Service } from "./model";
import { dateAt, dateLabel, modeFor } from "./direction-model";
import {
  lineAmount,
  factsFor,
  operations,
  partyProblems,
  quoteFor,
  rateState,
  readiness,
  versionAvailable,
  type OperationalProposal,
  type OperationTab,
  type FrozenVersion,
  type RoomAllocation,
} from "./operations-model";

const stamp = (value: string) => new Date(value).toLocaleString("en-IN");
export function OperationsTabs({
  value,
  onChange,
}: {
  value: OperationTab;
  onChange: (value: OperationTab) => void;
}) {
  return (
    <nav className="pf-workflow ph-tabs" aria-label="Proposal sections">
      {(
        [
          "Overview",
          "Itinerary",
          "Costing",
          "Settings",
          "Preview",
          "Activity",
        ] as const
      ).map((name) => (
        <button
          key={name}
          type="button"
          aria-current={value === name ? "page" : undefined}
          onClick={() => onChange(name)}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
export function OperationField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="pd-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Overview({
  p,
  onDetails,
  onTab,
  onFreeze,
  onPreview,
  onRevise,
  onRevoke,
  onArchive,
  onTemplate,
}: {
  p: OperationalProposal;
  onDetails: () => void;
  onTab: (t: OperationTab) => void;
  onFreeze: () => void;
  onPreview: (v: FrozenVersion) => void;
  onRevise: () => void;
  onRevoke: (v: FrozenVersion) => void;
  onArchive: () => void;
  onTemplate: () => void;
}) {
  const o = operations(p);
  const issues = readiness(p);
  const quote = quoteFor(p);
  return (
    <section className="ph-record-section" aria-label="Proposal overview">
      <div className="ph-section-heading">
        <div>
          <h2>The people, the plan, the next step.</h2>
          <p>Review the working draft, then preserve a customer version.</p>
        </div>
        <Button leadingIcon="pencil" onClick={onDetails}>
          Edit trip details
        </Button>
      </div>
      <div className="ph-overview-grid">
        <div>
          <dl className="ph-facts">
            <div>
              <dt>Customer</dt>
              <dd>{p.client}</dd>
            </div>
            <div>
              <dt>Trip dates</dt>
              <dd>
                {dateLabel(p.start)} –{" "}
                {dateLabel(dateAt(p.start, p.days.length - 1))}
              </dd>
            </div>
            <div>
              <dt>Travelers</dt>
              <dd>
                {p.travelers - (p.children || 0) - (p.infants || 0)} adults ·{" "}
                {p.children || 0} children · {p.infants || 0} infants
              </dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>{o.owner}</dd>
            </div>
            <div>
              <dt>Itinerary</dt>
              <dd>
                {modeFor(p)} · {p.days.length} days · {p.rooms || 1} rooms
              </dd>
            </div>
            <div>
              <dt>Customer price</dt>
              <dd>{quote.complete ? money(quote.total) : "Awaiting rates"}</dd>
            </div>
          </dl>
          <h3>Route</h3>
          <p className="ph-route">
            {p.days
              .map((d) => d.location || "Place not set")
              .filter((v, i, a) => i === 0 || v !== a[i - 1])
              .join(" → ")}
          </p>
          {o.source ? (
            <p className="ph-muted">
              {o.source}. This draft is independent of its source.
            </p>
          ) : null}
          <div className="ph-inline-actions">
            <Button onClick={onTemplate} leadingIcon="copy">
              Save as itinerary template
            </Button>
            <Button onClick={onArchive}>
              {o.archived ? "Restore proposal" : "Archive proposal"}
            </Button>
          </div>
        </div>
        <aside className="ph-next">
          <Icon
            name={issues.length ? "circle-dashed" : "check-circle"}
            size="lg"
          />
          <h3>
            {issues.length
              ? "Before a customer version"
              : "Ready for a customer version"}
          </h3>
          {issues.length ? (
            <ul>
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : (
            <p>
              Your draft has the people, itinerary, complete price and terms.
            </p>
          )}
          <div className="ph-inline-actions">
            <Button onClick={() => onTab("Costing")}>Review costing</Button>
            <Button onClick={() => onTab("Settings")}>Room allocation</Button>
          </div>
          <Button
            variant="primary"
            onClick={onFreeze}
            disabled={issues.length > 0 || o.archived}
          >
            Create frozen version
          </Button>
          <small>
            A local, immutable customer copy. Nothing is published or sent.
          </small>
        </aside>
      </div>
      <div className="ph-section-heading">
        <div>
          <h3>Customer versions</h3>
          <p>
            Draft edits never change these versions or their recorded responses.
          </p>
        </div>
        {o.versions.length ? (
          <Button onClick={onRevise} leadingIcon="pencil">
            Start revision
          </Button>
        ) : null}
      </div>
      {o.versions.length ? (
        <div className="ph-version-list">
          {o.versions
            .slice()
            .reverse()
            .map((v) => (
              <article key={v.id}>
                <div>
                  <strong>Version {v.number}</strong>
                  <small>
                    Created {stamp(v.created)} · expires {stamp(v.expires)}
                  </small>
                  <p>
                    {v.revoked
                      ? "Revoked"
                      : !versionAvailable(v)
                        ? "Expired"
                        : v.response?.status || "Awaiting local response"}
                    {v.response
                      ? ` · ${v.response.name} · ${stamp(v.response.at)}`
                      : ""}
                  </p>
                  {v.response?.note ? <p>{v.response.note}</p> : null}
                </div>
                <strong>{money(v.document.quotedPrice || 0)}</strong>
                <div className="ph-inline-actions">
                  <Button size="sm" onClick={() => onPreview(v)}>
                    Review version {v.number}
                  </Button>
                  {versionAvailable(v) ? (
                    <Button size="sm" onClick={() => onRevoke(v)}>
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
        </div>
      ) : (
        <p className="ph-empty">
          No customer versions yet. You can preview the draft at any time.
        </p>
      )}
    </section>
  );
}
export function Costing({
  p,
  onPatch,
  onPricing,
  onEditService,
}: {
  p: OperationalProposal;
  onPatch: (p: Partial<OperationalProposal>, title?: string) => void;
  onPricing: () => void;
  onEditService: (dayId: string, s: Service) => void;
}) {
  const q = quoteFor(p);
  const o = operations(p);
  const groups = [
    "Stay",
    "Transfer",
    "Flight",
    "Experience",
    "Meal",
    "Visa",
    "Train",
    "Ferry",
    "Extra",
  ];
  return (
    <section className="ph-record-section">
      <div className="ph-section-heading">
        <div>
          <h2>Every arrangement, one clear price.</h2>
          <p>
            Unit rates, billable quantities and date spans reconcile into line
            totals in INR. Optional services stay outside the quote.
          </p>
        </div>
        <Button variant="primary" onClick={onPricing}>
          Edit pricing & terms
        </Button>
      </div>
      <div className="ph-cost-summary">
        <div>
          <span>Known included subtotal</span>
          <strong>{money(q.base)}</strong>
        </div>
        <div>
          <span>Markup · internal</span>
          <strong>{money(q.margin)}</strong>
        </div>
        <div>
          <span>Tax</span>
          <strong>{money(q.tax)}</strong>
        </div>
        <div>
          <span>Customer total</span>
          <strong>{q.complete ? money(q.total) : "Awaiting rates"}</strong>
        </div>
      </div>
      {q.unpriced ? (
        <p className="ph-warning" role="status">
          {q.unpriced} included line(s) need a rate. Known amounts are a partial
          subtotal; freezing a customer version is blocked.
        </p>
      ) : null}
      {groups.map((type) => {
        const lines = p.days.flatMap((d, i) =>
          d.services
            .filter((s) => s.type === type)
            .map((s) => ({ d, s, day: i + 1 })),
        );
        return lines.length ? (
          <section className="ph-cost-group" key={type}>
            <h3>{type}</h3>
            {lines.map(({ d, s, day }) => (
              <div className="ph-cost-row" key={s.id}>
                <div>
                  <strong>{s.title}</strong>
                  <small>
                    Day {day} · {s.optional ? "Optional, excluded" : "Included"}{" "}
                    · {factsFor(p, s, day).basis}
                  </small>
                </div>
                <span>
                  {rateState(p, s) === "Unpriced"
                    ? "Rate needed"
                    : rateState(p, s) === "Included at no charge"
                      ? "No charge"
                      : money(lineAmount(p, s))}
                </span>
                <Button size="sm" onClick={() => onEditService(d.id, s)}>
                  Edit rate & details
                </Button>
              </div>
            ))}
          </section>
        ) : null;
      })}
      {!p.days.some((d) => d.services.length) ? (
        <p className="ph-empty">
          No service lines yet. Add services in Itinerary or use a package price
          for a Simple day plan.
        </p>
      ) : null}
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
          I have reviewed the current dates, party, copied rates and supplier
          validity. This does not confirm availability.
        </span>
      </label>
    </section>
  );
}
export function Settings({
  p,
  onPatch,
  onBack,
}: {
  p: OperationalProposal;
  onPatch: (p: Partial<OperationalProposal>, title?: string) => void;
  onBack?: () => void;
}) {
  const o = operations(p);
  const [rooms, setRooms] = useState<RoomAllocation[]>(
    structuredClone(o.rooms),
  );
  const [owner, setOwner] = useState(o.owner);
  const [expiryDays, setExpiryDays] = useState(o.expiryDays);
  const [internalNote, setInternalNote] = useState(o.internalNote);
  const [error, setError] = useState("");
  const [ageDrafts, setAgeDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(o.rooms.map((r) => [r.id, r.childAges.join(", ")])),
  );
  const patchRoom = (id: string, patch: Partial<RoomAllocation>) =>
    setRooms((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <section className="ph-record-section">
      <div className="ph-section-heading">
        <div>
          <h2>
            {onBack
              ? "Travelers & proposal details"
              : "People and proposal settings."}
          </h2>
          <p>
            Allocate the saved party exactly once. These room details and
            internal notes stay with the team.
          </p>
        </div>
        {onBack ? (
          <Button size="sm" leadingIcon="arrow-left" onClick={onBack}>
            Back to overview
          </Button>
        ) : null}
      </div>
      <form
        className="ph-settings-form"
        onSubmit={(e) => {
          e.preventDefault();
          const parsedRooms = rooms.map((r) => ({
            ...r,
            childAges: (ageDrafts[r.id] || "").trim()
              ? (ageDrafts[r.id] || "")
                  .split(",")
                  .map((v) => (v.trim() === "" ? NaN : Number(v.trim())))
              : [],
          }));
          const next = {
            ...p,
            operations: {
              ...o,
              rooms: parsedRooms,
              owner,
              expiryDays,
              internalNote,
            },
          };
          const problems =
            p.kind === "Trip" || !p.kind ? partyProblems(next) : [];
          if (problems.length) {
            setError(problems.join(" "));
            return;
          }
          onPatch(
            { operations: next.operations },
            "Saved room allocation and proposal settings",
          );
          setError("");
        }}
      >
        <div className="pd-field-grid">
          <OperationField label="Proposal owner">
            <input
              required
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            />
          </OperationField>
          <OperationField label="Customer version validity (days)">
            <input
              type="number"
              required
              min={1}
              max={365}
              value={expiryDays}
              onChange={(e) => setExpiryDays(Number(e.target.value))}
            />
          </OperationField>
        </div>
        <h3>Room allocation</h3>
        <p>
          {p.travelers - (p.children || 0) - (p.infants || 0)} adults ·{" "}
          {p.children || 0} children (2–17) · {p.infants || 0} infants (under 2)
          · {p.rooms || 1} rooms
        </p>
        {rooms.map((r, index) => (
          <div className="ph-room" key={r.id}>
            <strong>Room {index + 1}</strong>
            <div className="pd-field-grid">
              <OperationField label={`Room ${index + 1} adults`}>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={r.adults}
                  onChange={(e) =>
                    patchRoom(r.id, { adults: Number(e.target.value) })
                  }
                />
              </OperationField>
              <OperationField label={`Room ${index + 1} child ages`}>
                <input
                  placeholder="e.g. 5, 11"
                  value={ageDrafts[r.id] || ""}
                  onChange={(e) =>
                    setAgeDrafts((values) => ({
                      ...values,
                      [r.id]: e.target.value,
                    }))
                  }
                />
              </OperationField>
              <OperationField label={`Room ${index + 1} infants`}>
                <input
                  type="number"
                  min={0}
                  max={99}
                  required
                  value={r.infants}
                  onChange={(e) =>
                    patchRoom(r.id, { infants: Number(e.target.value) })
                  }
                />
              </OperationField>
              <OperationField label={`Room ${index + 1} child bed`}>
                <select
                  value={r.childBeds}
                  onChange={(e) =>
                    patchRoom(r.id, {
                      childBeds: e.target.value as RoomAllocation["childBeds"],
                    })
                  }
                >
                  <option>With bed</option>
                  <option>Without bed</option>
                </select>
              </OperationField>
            </div>
            <Button
              size="sm"
              onClick={() =>
                setRooms((rows) => rows.filter((x) => x.id !== r.id))
              }
            >
              Remove room {index + 1}
            </Button>
          </div>
        ))}
        <Button
          onClick={() =>
            setRooms((rows) => [
              ...rows,
              {
                id: uid(),
                adults: 1,
                childAges: [],
                infants: 0,
                childBeds: "Without bed",
              },
            ])
          }
          disabled={rooms.length >= 100}
        >
          Add room
        </Button>
        <OperationField label="Internal operations note">
          <textarea
            rows={4}
            value={internalNote}
            onChange={(e) => setInternalNote(e.target.value)}
          />
        </OperationField>
        {error ? (
          <p className="ph-warning" role="alert">
            {error}
          </p>
        ) : null}
        <div className="ph-inline-actions">
          <Button variant="primary" type="submit">
            {onBack ? "Save proposal details" : "Save proposal settings"}
          </Button>
        </div>
      </form>
    </section>
  );
}
export function Activity({
  p,
  onPatch,
}: {
  p: OperationalProposal;
  onPatch: (p: Partial<OperationalProposal>, title?: string) => void;
}) {
  const [text, setText] = useState("");
  const o = operations(p);
  return (
    <section className="ph-record-section">
      <div className="ph-section-heading">
        <div>
          <h2>The story so far.</h2>
          <p>
            Local activity and team notes for this proposal. Customer versions
            never contain this history.
          </p>
        </div>
      </div>
      <form
        className="ph-note-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onPatch(
            {
              operations: {
                ...o,
                notes: [
                  ...o.notes,
                  {
                    id: uid(),
                    at: new Date().toISOString(),
                    text: text.trim(),
                  },
                ],
              },
            },
            "Added team note",
          );
          setText("");
        }}
      >
        <OperationField label="Team note">
          <textarea
            required
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </OperationField>
        <Button type="submit">Add team note</Button>
      </form>
      {o.notes
        .slice()
        .reverse()
        .map((n) => (
          <blockquote className="ph-team-note" key={n.id}>
            <p>{n.text}</p>
            <small>{stamp(n.at)}</small>
          </blockquote>
        ))}
      <ol className="ph-events">
        {o.events
          .slice()
          .reverse()
          .map((e) => (
            <li key={e.id}>
              <Icon name="check-circle" />
              <div>
                <strong>{e.title}</strong>
                {e.note ? <p>{e.note}</p> : null}
                <small>
                  {stamp(e.at)} · {o.owner}
                </small>
              </div>
            </li>
          ))}
      </ol>
    </section>
  );
}
export function SimpleServiceGroups({
  p,
  onAdd,
  onEdit,
}: {
  p: OperationalProposal;
  onAdd: (type: string) => void;
  onEdit: (dayId: string, s: Service) => void;
}) {
  const groups = [
    "Stay",
    "Transfer",
    "Flight",
    "Experience",
    "Meal",
    "Visa",
    "Train",
    "Ferry",
    "Extra",
  ];
  return (
    <section
      className="ph-simple-services"
      aria-label="Simple itinerary arrangements"
    >
      <div className="ph-section-heading">
        <div>
          <h3>Travel arrangements</h3>
          <p>
            A Simple day plan with the same complete service records and
            costing.
          </p>
        </div>
      </div>
      {groups.map((type) => {
        const lines = p.days.flatMap((d, i) =>
          d.services
            .filter((s) => s.type === type)
            .map((s) => ({ d, s, day: i + 1 })),
        );
        return (
          <section key={type}>
            <header>
              <h4>
                {type === "Stay"
                  ? "Hotels & rooms"
                  : type === "Transfer"
                    ? "Transport"
                    : type}
              </h4>
              <Button size="sm" onClick={() => onAdd(type)}>
                Add {type.toLowerCase()}
              </Button>
            </header>
            {lines.map(({ d, s, day }) => (
              <button
                className="ph-simple-service"
                key={s.id}
                onClick={() => onEdit(d.id, s)}
              >
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    Day {day} · {s.description}
                  </small>
                </span>
                <span>
                  {rateState(p, s) === "Unpriced"
                    ? "Rate needed"
                    : money(lineAmount(p, s))}
                  <Icon name="pencil" />
                </span>
              </button>
            ))}
            {!lines.length ? (
              <p className="ph-muted">No {type.toLowerCase()} arrangements.</p>
            ) : null}
          </section>
        );
      })}
    </section>
  );
}
