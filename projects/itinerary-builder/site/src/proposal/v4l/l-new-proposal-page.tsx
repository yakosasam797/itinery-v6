/**
 * V4 · L "New proposal" (designer feedback 2026-11-27, second round): collect the requirement, nothing more.
 * Who is travelling (headcount first; rooms and families optional), where the trip starts, goes and ends (the route
 * alone sets the days), and which services the customer wants us to arrange. K's Assigned to stays; no Simple /
 * Advanced choice.
 */
import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  Button, ChoiceChips, Combobox, DateField, FormFooter, FormGrid, FormPageTemplate, FormSection, Icon, IconButton, PageHeader,
  PHONE_COUNTRY_CODES, PhoneField, QuantityField, RadioGroup, Switch, TextField,
} from "@paryatech/ui";
import { useDraft } from "../l-panels";
import { operations } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { routeFor } from "../proposal-route-model";
import { currentUser, proposalAssignees, team } from "../team";
import { AssigneeField, ProposalAssigneesField } from "../v4-assignee";
import { isVariantQ } from "../variant";
import { useEditorDirty } from "../v4s/use-editor-dirty";
import { routeDraftFrom, type FormErrors, type RouteDraft, type RouteStopDraft } from "../v4h/new-proposal-model";
import { lServices, type LService } from "./l-proposal";
import { buildLProposal, lLength, lRequest, lRouteDays, lRouteSummary, namedStops, updateLRequirements, validateLForm, type LNewProposalForm } from "./l-new-proposal-model";
import { LTravellersEditor } from "./l-travellers-editor";
import { lPartyFromProposal, newLParty } from "./l-travellers-model";
import "../v4h/new-proposal.css";
import "./l-form.css";

type SourceKind = "Template" | "Past proposal";
const serviceIcons: Record<LService, "plane" | "bed" | "car" | "compass"> = { flights: "plane", hotels: "bed", transfers: "car", activities: "compass" };

function initialForm(p: OperationalProposal, editing: boolean): LNewProposalForm {
  const fromQuery = !!p.queryId;
  const request = editing && p.requestedRoute !== undefined ? p.requestedRoute : p.route;
  const route = routeDraftFrom(request ?? undefined, editing);
  if (!editing && !route.stops.length && fromQuery && p.days.length > 1 && p.days[0].location.trim())
    route.stops = [{ id: uid(), place: p.days[0].location.trim(), nights: p.days.length - 1 }];
  const record = operations(p);
  const owner = team.some(({ name }) => name === record.owner) ? record.owner : currentUser.name;
  const coverage = p.l?.coverage;
  const contact = editing ? p.l?.customerContact ?? p.requirements : undefined;
  const savedPhone = contact?.phone?.trim() ?? "";
  const countryCode = PHONE_COUNTRY_CODES.find(({ code }) => savedPhone.startsWith(code))?.code ?? "+91";
  return {
    title: p.title, customer: p.client, email: contact?.email ?? "", countryCode,
    phone: savedPhone.startsWith(countryCode) ? savedPhone.slice(countryCode.length).trim() : savedPhone,
    start: editing || fromQuery ? p.start : "", days: (editing ? p.requestedDays : undefined) ?? (p.days.length || 3),
    // A new proposal starts with rooms not decided; staff plan them now or when they add a hotel.
    party: editing ? lPartyFromProposal(p)
      : p.l?.travellers.length ? lPartyFromProposal({ ...p, lRoomsPlanned: p.lRoomsPlanned ?? false }) : newLParty(),
    owner,
    assignees: isVariantQ() ? proposalAssignees({ ...record, owner }) : undefined,
    route, source: "blank",
    services: p.lServicesNeeded ?? (coverage ? (["flights", "hotels", "transfers"] as const).filter((key) => coverage[key]) : ["hotels", "transfers", "activities"]),
  };
}

export function V4LNewProposal({ initial, packages, pastProposals, customers, copy, onCancel, onCreate, onDirtyChange, editing = false }: {
  initial: OperationalProposal;
  packages: OperationalProposal[];
  pastProposals: OperationalProposal[];
  customers: string[];
  copy: (source: OperationalProposal, kind: SourceKind) => OperationalProposal;
  onCancel: () => void;
  onCreate: (proposal: OperationalProposal) => void;
  onDirtyChange?: (dirty: boolean) => void;
  editing?: boolean;
}) {
  const key = `parya.l4.new-proposal.${initial.id}`;
  const [form, setForm, storageError] = useDraft<LNewProposalForm>(editing ? null : key, () => initialForm(initial, editing));
  const initialParty = useRef(form.party);
  const original = useRef(form);
  useEditorDirty(onDirtyChange, !!onDirtyChange && JSON.stringify(form) !== JSON.stringify(original.current));
  const [tried, setTried] = useState(false);
  const q = isVariantQ();
  const formTitle = editing ? "Edit trip requirements" : "New proposal";
  const formRef = useRef<HTMLDivElement>(null);
  const patch = (value: Partial<LNewProposalForm>) => setForm((current) => ({ ...current, ...value }));

  const sources = form.source === "package" ? packages : form.source === "past" ? pastProposals : [];
  const sourceRecord = sources.find(({ id }) => id === form.sourceId);
  const base = useMemo(() => sourceRecord ? copy(sourceRecord, form.source === "package" ? "Template" : "Past proposal") : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceRecord?.id]);
  const validate = (): FormErrors => ({
    ...validateLForm(form, base?.days, editing),
    ...(editing && !form.start ? { start: "Choose the trip start date." } : {}),
  });
  const errors = tried ? validate() : {};
  const errorCount = Object.keys(errors).length;

  const chooseSource = (sourceId: string) => {
    const record = sources.find(({ id }) => id === sourceId);
    if (!record) return;
    setForm((current) => ({
      ...current, sourceId,
      title: current.title.trim() ? current.title : record.title,
      route: current.route.stops.length ? current.route : routeDraftFrom(routeFor(record)),
    }));
  };

  function submit() {
    const found = validate();
    if (Object.keys(found).length) {
      setTried(true);
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>("[data-k-error], [aria-invalid='true'], [data-h-error]");
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: "center" });
      });
      return;
    }
    if (editing) onCreate(updateLRequirements(initial, form, form.party !== initialParty.current));
    else {
      const proposal = buildLProposal(base ?? initial, form);
      onCreate(q ? { ...proposal, ...lRequest(form, proposal.days.length) } : proposal);
    }
    if (!editing) {
      try { localStorage.removeItem(key); } catch { /* the draft is only a convenience */ }
    }
  }

  const routeDays = lRouteDays(form.route);

  return <div ref={formRef} className="h-np l-np">
    <FormPageTemplate header={<PageHeader title={formTitle} />} formLabel={formTitle} onSubmit={submit}
      banner={storageError || errorCount > 0 ? <p className="h-np-banner" role="alert">
        <Icon name="alert-circle" size="sm" />
        {storageError || `Check ${errorCount === 1 ? "the highlighted field" : `the ${errorCount} highlighted fields`} before ${editing ? "saving" : "creating the proposal"}.`}
      </p> : undefined}
      footer={<FormFooter>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit">{editing ? "Save requirements" : "Create proposal"}</Button>
      </FormFooter>}>

      <FormSection title="Proposal" icon="file-text">
        <FormGrid columns={2}>
          <TextField label="Title" required placeholder="Goa beach escape" value={form.title} error={errors.title}
            onValueChange={(title) => patch({ title })} />
          {q ? <ProposalAssigneesField value={form.assignees ?? [form.owner]}
            onChange={(assignees) => patch({ assignees })} />
            : <AssigneeField quiet value={form.owner} onChange={(owner) => patch({ owner })} />}
          {/* Fix pass 3: one field — pick a known customer or type a new name (no "Pick a traveller" link under the form). */}
          <Combobox label={q ? "Lead traveller" : "Customer"} optional placeholder="Rahul Mehta" searchPlaceholder="Search or type a name" createLabel="Use this name"
            options={[...new Set([...(form.customer.trim() ? [form.customer.trim()] : []), ...customers])].map((name) => ({ value: name, label: name }))}
            value={form.customer.trim() || undefined} onValueChange={(customer) => patch({ customer })} onCreate={(customer) => patch({ customer: customer.trim() })} />
          <TextField label="Email" optional type="email" placeholder="name@example.com" value={form.email} error={errors.email}
            onValueChange={(email) => patch({ email })} />
          <PhoneField label="Phone" optional countryCode={form.countryCode} onCountryCodeChange={(countryCode) => patch({ countryCode })}
            value={form.phone} onValueChange={(phone) => patch({ phone })} placeholder="81234 56789" error={errors.phone} />
        </FormGrid>
      </FormSection>

      <FormSection title="Travellers" icon="users">
        <LTravellersEditor party={form.party} customer={form.customer} errors={errors} onChange={(party) => patch({ party })} />
      </FormSection>

      <FormSection title="Route and dates" icon="route">
        <div className="h-np-stack">
          <FormGrid columns={2}>
            <DateField label="Start date" optional={!editing} required={editing} value={form.start} error={errors.start} onValueChange={(start) => patch({ start })} />
            {routeDays === undefined
              ? <QuantityField label="Days" value={form.days ?? 1} min={1} max={60} unit={{ one: "day", other: "days" }} error={errors.days}
                onValueChange={(days) => patch({ days })} />
              : <div className="l-length" role="status" aria-live="polite">
                <span className="k-label">Trip length</span>
                <p className="l-length-value"><Icon name="calendar" size="sm" /><strong>{lLength(routeDays)}</strong></p>
              </div>}
          </FormGrid>
          <LRouteEditor route={form.route} errors={errors} includeDayStops={editing} onChange={(route) => patch({ route })} />
        </div>
      </FormSection>

      {q && <FormSection title="Services needed" icon="list">
        <ChoiceChips aria-label="Services needed" options={lServices.map(({ value, label }) => ({ value, label, icon: serviceIcons[value] }))}
          value={form.services} onValueChange={(services) => patch({ services: services as LService[] })} />
      </FormSection>}

      {!editing && <FormSection title="Start from" icon="copy">
        <div className="h-np-group">
          <RadioGroup aria-label="Start from" orientation="horizontal" value={form.source}
            options={[
              { value: "blank", label: "Blank itinerary" },
              { value: "package", label: "Package", ...(!packages.length && { description: "No packages saved yet." }), disabled: !packages.length },
              { value: "past", label: "Past proposal", ...(!pastProposals.length && { description: "No past proposals yet." }), disabled: !pastProposals.length },
            ]}
            onValueChange={(source) => patch({ source: source as LNewProposalForm["source"], sourceId: undefined })} />
          {form.source !== "blank" && <div className="h-np-source">
            <Combobox label={form.source === "package" ? "Package" : "Past proposal"} value={form.sourceId ?? ""}
              placeholder={form.source === "package" ? "Choose a package" : "Choose a proposal"} searchPlaceholder="Search title or destination"
              options={sources.map((p) => ({ value: p.id, label: p.title || "Untitled", description: `${p.destination || "No destination"} · ${p.days.length} days` }))}
              onValueChange={chooseSource} error={errors.source}
              />
          </div>}
        </div>
      </FormSection>}
    </FormPageTemplate>
  </div>;
}

/**
 * Start → stops → end, drawn as the route it is: a vertical line through numbered stops between the start and the
 * end. Each stop has its nights. The summary under it never prints a stop without a place.
 */
export function LRouteEditor({ route, errors, onChange, includeDayStops = false }: {
  route: RouteDraft; errors: FormErrors; onChange: (route: RouteDraft) => void; includeDayStops?: boolean;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const setStops = (stops: RouteStopDraft[]) => onChange({ ...route, stops });
  const setStop = (id: string, value: Partial<RouteStopDraft>) => setStops(route.stops.map((s) => s.id === id ? { ...s, ...value } : s));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= route.stops.length || from === to) return;
    const stops = [...route.stops];
    const [stop] = stops.splice(from, 1);
    stops.splice(to, 0, stop);
    setStops(stops);
  };
  const drop = (event: DragEvent, index: number) => {
    event.preventDefault();
    const from = route.stops.findIndex(({ id }) => id === dragging);
    if (from >= 0) move(from, index);
    setDragging(null);
  };
  const summary = lRouteSummary(route);
  const unnamed = route.stops.length - namedStops(route).length;
  return <div className="l-route">
    <ol className="l-route-line" aria-label="Route">
      <li className="l-route-end">
        <span className="l-route-dot" data-kind="start" aria-hidden="true"><Icon name="plane-takeoff" size="xs" /></span>
        <TextField label="Starts in" optional placeholder="Bengaluru" value={route.start} maxLength={160}
          onValueChange={(start) => onChange({ ...route, start })} />
      </li>
      {route.stops.map((stop, i) => <li key={stop.id} className="l-route-stop" data-dragging={dragging === stop.id || undefined}
        onDragOver={(event) => { if (dragging) event.preventDefault(); }} onDrop={(event) => drop(event, i)}>
        <span className="l-route-dot" aria-hidden="true">{i + 1}</span>
        <div className="l-route-stop-row">
          <span className="h-np-grip" draggable aria-hidden="true" title="Drag to reorder"
            onDragStart={(event) => { setDragging(stop.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", stop.id); }}
            onDragEnd={() => setDragging(null)}>
            <Icon name="grip" size="sm" />
          </span>
          <TextField label={<span className="h-np-sr">Stop {i + 1} place</span>} placeholder="City or place, e.g. Udaipur" leadingIcon="map-pin" maxLength={160}
            value={stop.place} error={errors[`stop.${stop.id}.place`]} onValueChange={(place) => setStop(stop.id, { place })} />
          <QuantityField label={<span className="h-np-sr">Stop {i + 1} nights</span>} value={stop.nights} min={includeDayStops ? 0 : 1} max={59}
            unit={{ one: "night", other: "nights" }} error={errors[`stop.${stop.id}.nights`]} onValueChange={(value) => setStop(stop.id, { nights: value })} />
          <span className="h-np-stop-tools">
            <IconButton icon="arrow-up" variant="ghost" size="sm" label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)} />
            <IconButton icon="arrow-down" variant="ghost" size="sm" label={`Move stop ${i + 1} down`} disabled={i === route.stops.length - 1} onClick={() => move(i, i + 1)} />
            <IconButton icon="trash" variant="ghost" size="sm" label={`Remove stop ${i + 1}`} onClick={() => setStops(route.stops.filter(({ id }) => id !== stop.id))} />
          </span>
        </div>
      </li>)}
      <li className="l-route-add">
        <span className="l-route-dot" data-kind="add" aria-hidden="true"><Icon name="plus" size="xs" /></span>
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={route.stops.length >= 20}
          onClick={() => setStops([...route.stops, { id: uid(), place: "", nights: 2 }])}>{route.stops.length ? "Add another stop" : "Add a stop"}</Button>
      </li>
      <li className="l-route-end">
        <span className="l-route-dot" data-kind="end" aria-hidden="true"><Icon name="flag" size="xs" /></span>
        <div className="l-route-endfield">
          <TextField label="Ends in" optional placeholder={route.endsWhereStarts ? route.start || "Same as the start" : "Bengaluru"} maxLength={160}
            value={route.endsWhereStarts ? route.start : route.end} disabled={route.endsWhereStarts}
            onValueChange={(end) => onChange({ ...route, end })} />
          <Switch label="Ends where it starts" checked={route.endsWhereStarts}
            onCheckedChange={(endsWhereStarts) => onChange({ ...route, endsWhereStarts })} />
        </div>
      </li>
    </ol>
    {errors.route && <p className="h-np-error" role="alert" data-h-error tabIndex={-1}>{errors.route}</p>}
    {summary && <p className="l-route-summary" aria-live="polite">
      <Icon name="route" size="sm" /><span>{summary}</span>
      {unnamed > 0 && <span className="h-np-muted">· {unnamed === 1 ? "1 stop has no place yet" : `${unnamed} stops have no place yet`}</span>}
    </p>}
  </div>;
}
