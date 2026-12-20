/**
 * V4 · H "New proposal": a full create page modelled on the live product's form (section label column, fields on
 * the right, sticky Cancel / Create proposal), with the designer's changes: travellers by family with optional rooms
 * and beds, a planned route (stops with nights, optional start and end points) instead of a trip type, and the days
 * derived from the route. It writes the E/G proposal model (`new-proposal-model.ts`) so pricing and "Find a stay"
 * work straight away.
 */
import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  Button, Combobox, DateField, FormFooter, FormGrid, FormPageTemplate, FormSection, Icon, IconButton, PageHeader, PhoneField,
  Popover, QuantityField, RadioGroup, SearchField, SelectField, Switch, TextField, TextLink,
} from "@paryatech/ui";
import { modeFor } from "../direction-model";
import { useDraft } from "../l-panels";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { routeFor } from "../proposal-route-model";
import { bedChoices } from "../v4g-ui/requirement";
import {
  buildProposal, CHILD_MAX_AGE, CHILD_MIN_AGE, daysMismatch, defaultYoungBed, familiesFromProposal, familyNameFor, familySummary,
  lengthLabel, newFamily, partySummary, routeDays, routeDraftFrom, routeSummary, routeTotalNights, splitRooms, validateForm,
  type FamilyDraft, type FormErrors, type NewProposalForm, type OccupantBed, type RouteDraft, type RouteStopDraft, type YoungTraveller,
} from "./new-proposal-model";
import "./new-proposal.css";

type SourceKind = "Template" | "Past proposal";

function initialForm(p: OperationalProposal): NewProposalForm {
  const fromQuery = !!p.queryId;
  const route = routeDraftFrom(p.route);
  if (!route.stops.length && fromQuery && p.days.length > 1 && p.days[0].location.trim())
    route.stops = [{ id: uid(), place: p.days[0].location.trim(), nights: p.days.length - 1 }];
  return {
    title: p.title, customer: p.client, email: "", countryCode: "+91", phone: "",
    start: fromQuery ? p.start : "", days: null,
    families: familiesFromProposal(p), route,
    editMode: modeFor(p), source: "blank",
  };
}

const childAges = Array.from({ length: CHILD_MAX_AGE - CHILD_MIN_AGE + 1 }, (_, i) => String(i + CHILD_MIN_AGE)).map((value) => ({ value, label: value }));
const infantAges = [{ value: "0", label: "Under 1" }, { value: "1", label: "1" }];
const beds = bedChoices.map(({ value, label }) => ({ value, label }));

export function V4HNewProposal({ initial, packages, pastProposals, customers, copy, onCancel, onCreate }: {
  initial: OperationalProposal;
  packages: OperationalProposal[];
  pastProposals: OperationalProposal[];
  /** Known customer names, for "Pick a traveller". */
  customers: string[];
  /** Copy a package or past proposal into a new draft (keeps the original unchanged). */
  copy: (source: OperationalProposal, kind: SourceKind) => OperationalProposal;
  onCancel: () => void;
  onCreate: (proposal: OperationalProposal) => void;
}) {
  const key = `parya.h.new-proposal.${initial.id}`;
  const [form, setForm, storageError] = useDraft<NewProposalForm>(key, () => initialForm(initial));
  const [tried, setTried] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const patch = (value: Partial<NewProposalForm>) => setForm((current) => ({ ...current, ...value }));

  const sources = form.source === "package" ? packages : form.source === "past" ? pastProposals : [];
  const sourceRecord = sources.find(({ id }) => id === form.sourceId);
  const base = useMemo(() => sourceRecord ? copy(sourceRecord, form.source === "package" ? "Template" : "Past proposal") : undefined,
    // A fresh copy only when the chosen source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceRecord?.id]);
  const errors: FormErrors = tried ? validateForm(form, base?.days) : {};
  const errorCount = Object.keys(errors).length;

  const setCustomer = (customer: string) => setForm((current) => ({
    ...current, customer,
    // The first family follows the customer's name until staff rename it.
    families: current.families.map((family, i) => i === 0 && !family.named ? { ...family, name: familyNameFor(customer) } : family),
  }));
  const chooseSource = (sourceId: string) => {
    const record = sources.find(({ id }) => id === sourceId);
    if (!record) return;
    setForm((current) => ({
      ...current, sourceId,
      title: current.title.trim() ? current.title : record.title,
      editMode: modeFor(record),
      route: current.route.stops.length ? current.route : routeDraftFrom(routeFor(record)),
    }));
  };

  function submit() {
    const found = validateForm(form, base?.days);
    if (Object.keys(found).length) {
      setTried(true);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true'], [data-h-error]")?.focus());
      return;
    }
    onCreate(buildProposal(base ?? initial, form));
    try { localStorage.removeItem(key); } catch { /* the draft is only a convenience */ }
  }

  const derived = routeDays(form.route);
  const days = form.days ?? derived ?? initial.days.length;
  const mismatch = daysMismatch(form);

  return <div ref={formRef} className="h-np">
    <FormPageTemplate header={<PageHeader title="New proposal" />} formLabel="New proposal" onSubmit={submit}
      banner={storageError || errorCount > 0 ? <p className="h-np-banner" role="alert">
        <Icon name="alert-circle" size="sm" />
        {storageError || `Check ${errorCount === 1 ? "the highlighted field" : `the ${errorCount} highlighted fields`} before creating the proposal.`}
      </p> : undefined}
      footer={<FormFooter start={!storageError && <span className="h-np-muted">Draft saved on this browser</span>}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit">Create proposal</Button>
      </FormFooter>}>

      <FormSection title="Proposal" description="Who it is for." icon="file-text">
        <FormGrid columns={2}>
          <TextField label="Title" required placeholder="Goa beach escape" value={form.title} error={errors.title}
            onValueChange={(title) => patch({ title })} />
          <TextField label="Customer" optional placeholder="Rahul Mehta" value={form.customer} onValueChange={setCustomer} />
          <TextField label="Email" optional type="email" placeholder="name@example.com" value={form.email} error={errors.email}
            onValueChange={(email) => patch({ email })} />
          <PhoneField label="Phone" optional countryCode={form.countryCode} onCountryCodeChange={(countryCode) => patch({ countryCode })}
            value={form.phone} onValueChange={(phone) => patch({ phone })} placeholder="81234 56789" error={errors.phone} />
        </FormGrid>
        <PickTraveller customers={customers} onPick={setCustomer} />
      </FormSection>

      <FormSection title="Trip" description="Dates and travellers; per-person prices follow the families and their rooms." icon="calendar">
        <FormGrid columns={2}>
          <DateField label="Start date" optional value={form.start} onValueChange={(start) => patch({ start })}
            hint={form.start ? undefined : "Leave empty while the dates are open; you can set them later."} />
          <QuantityField label="Days" value={days} min={1} max={60} unit={{ one: "day", other: "days" }} error={errors.days}
            hint={derived !== undefined && !mismatch ? `Follows the route: ${lengthLabel(routeTotalNights(form.route))}` : undefined}
            onValueChange={(value) => patch({ days: value })} />
        </FormGrid>
        {mismatch && <p className="h-np-warning" role="status">
          <Icon name="alert-triangle" size="sm" /><span>{mismatch}</span>
          <Button size="xs" variant="link" onClick={() => patch({ days: null })}>Use the route’s days</Button>
        </p>}
        <Families families={form.families} customer={form.customer} errors={errors}
          onChange={(families) => patch({ families })} />
      </FormSection>

      <FormSection title="Route" description="Optional: the stops in order set the days and each day’s place." icon="route">
        <RouteEditor route={form.route} errors={errors} onChange={(route) => patch({ route })} />
      </FormSection>

      <FormSection title="Builder and start" description="How you build the itinerary, and what it starts from." icon="sliders">
        <div className="h-np-stack">
          <div className="h-np-group">
            <span className="h-np-label" id="h-np-builder">Builder</span>
            <RadioGroup aria-label="Builder" orientation="horizontal" value={form.editMode}
              options={[
                { value: "Simple", label: "Simple", description: "Day stories and grouped travel." },
                { value: "Advanced", label: "Advanced", description: "Detailed services and pricing by day." },
              ]}
              onValueChange={(editMode) => patch({ editMode: editMode as NewProposalForm["editMode"] })} />
          </div>
          <div className="h-np-group">
            <span className="h-np-label" id="h-np-source">Start from</span>
            <RadioGroup aria-label="Start from" orientation="horizontal" value={form.source}
              options={[
                { value: "blank", label: "Blank itinerary", description: "Days from the route or the day count." },
                { value: "package", label: "Package", description: packages.length ? "Copy a reusable itinerary." : "No packages saved yet.", disabled: !packages.length },
                { value: "past", label: "Past proposal", description: pastProposals.length ? "Copy a proposal and adapt it." : "No past proposals yet.", disabled: !pastProposals.length },
              ]}
              onValueChange={(source) => patch({ source: source as NewProposalForm["source"], sourceId: undefined })} />
            {form.source !== "blank" && <div className="h-np-source">
              <Combobox label={form.source === "package" ? "Package" : "Past proposal"} value={form.sourceId ?? ""}
                placeholder={form.source === "package" ? "Choose a package" : "Choose a proposal"} searchPlaceholder="Search title or destination"
                options={sources.map((p) => ({ value: p.id, label: p.title || "Untitled", description: `${p.destination || "No destination"} · ${p.days.length} days` }))}
                onValueChange={chooseSource} error={errors.source}
                hint="The original stays unchanged. Its days keep their content; the route sets each day’s place." />
            </div>}
          </div>
        </div>
      </FormSection>
    </FormPageTemplate>
  </div>;
}

export function PickTraveller({ customers, onPick }: { customers: string[]; onPick: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const visible = customers.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 8);
  return <Popover open={open} onOpenChange={setOpen} title="Pick a traveller" description="Customers from your queries and proposals." align="start" width="sm"
    trigger={<span className="h-np-pick"><TextLink onClick={() => setOpen(true)}>Pick a traveller</TextLink></span>}>
    <div className="h-np-pick-body">
      <SearchField value={search} onValueChange={setSearch} placeholder="Search customers" shortcut="" />
      {visible.length ? <ul className="h-np-pick-list">
        {visible.map((name) => <li key={name}>
          <button type="button" onClick={() => { onPick(name); setOpen(false); setSearch(""); }}>
            <Icon name="user" size="sm" /><span>{name}</span>
          </button>
        </li>)}
      </ul> : <p className="h-np-muted">No customer matches “{search}”.</p>}
    </div>
  </Popover>;
}

function Families({ families, customer, errors, onChange }: {
  families: FamilyDraft[];
  customer: string;
  errors: FormErrors;
  onChange: (families: FamilyDraft[]) => void;
}) {
  const set = (id: string, family: FamilyDraft) => onChange(families.map((f) => f.id === id ? family : f));
  return <div className="h-np-families" role="group" aria-labelledby="h-np-travellers">
    <div className="h-np-families-head">
      <span className="h-np-label" id="h-np-travellers">Travellers</span>
      <span className="h-np-summary"><Icon name="users" size="sm" />{partySummary(families)}</span>
    </div>
    {errors.party && <p className="h-np-error" role="alert" data-h-error tabIndex={-1}>{errors.party}</p>}
    {families.map((family, index) => <FamilyCard key={family.id} family={family} index={index} errors={errors}
      onChange={(next) => set(family.id, next)}
      onRemove={families.length > 1 ? () => onChange(families.filter(({ id }) => id !== family.id)) : undefined} />)}
    <div>
      <Button size="sm" variant="secondary" leadingIcon="plus" onClick={() => onChange([...families, newFamily(customer, families.length)])}>Add family</Button>
    </div>
  </div>;
}

function FamilyCard({ family, index, errors, onChange, onRemove }: {
  family: FamilyDraft;
  index: number;
  errors: FormErrors;
  onChange: (family: FamilyDraft) => void;
  onRemove?: () => void;
}) {
  const key = `family.${family.id}`;
  const name = family.name.trim() || `Family ${index + 1}`;
  const young: { kind: "child" | "infant"; person: YoungTraveller; n: number }[] = [
    ...family.children.map((person, i) => ({ kind: "child" as const, person, n: i + 1 })),
    ...family.infants.map((person, i) => ({ kind: "infant" as const, person, n: i + 1 })),
  ];
  const setYoung = (kind: "child" | "infant", id: string, value: Partial<YoungTraveller>) => {
    const list = kind === "child" ? "children" : "infants";
    onChange({ ...family, [list]: family[list].map((p) => p.id === id ? { ...p, ...value } : p) });
  };
  const addYoung = (kind: "child" | "infant") => {
    const list = kind === "child" ? "children" : "infants";
    const person: YoungTraveller = { id: uid(), age: null, bed: defaultYoungBed(kind, null), roomId: family.rooms[0]?.id };
    onChange({ ...family, [list]: [...family[list], person] });
  };
  const removeYoung = (kind: "child" | "infant", id: string) => {
    const list = kind === "child" ? "children" : "infants";
    onChange({ ...family, [list]: family[list].filter((p) => p.id !== id) });
  };
  const setAdults = (adults: number) => {
    const next = { ...family, adults };
    // Keep the room split consistent: the last room absorbs the change.
    if (family.rooms.length) {
      const others = family.rooms.slice(0, -1).reduce((sum, room) => sum + room.adults, 0);
      next.rooms = family.rooms.map((room, i) => i === family.rooms.length - 1 ? { ...room, adults: Math.max(0, adults - others) } : room);
    }
    onChange(next);
  };
  const roomOptions = family.rooms.map(({ id }, i) => ({ value: id, label: `Room ${i + 1}` }));
  return <section className="h-np-family" aria-label={name}>
    <header className="h-np-family-head">
      <TextField label="Family name" value={family.name} error={errors[`${key}.name`]} placeholder={`Family ${index + 1}`}
        onValueChange={(value) => onChange({ ...family, name: value, named: true })} />
      <QuantityField label="Adults" value={family.adults} min={0} max={30} unit={{ one: "adult", other: "adults" }}
        onValueChange={setAdults} />
      {onRemove && <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${name}`} onClick={onRemove} />}
    </header>
    {young.length > 0 && <p className="h-np-muted h-np-family-summary">{familySummary(family)}</p>}

    {young.length > 0 && <div className="h-np-young" role="group" aria-label={`Children and infants in ${name}`}>
      {young.map(({ kind, person, n }) => {
        const who = `${name} ${kind === "child" ? "child" : "infant"} ${n}`;
        const error = errors[`${key}.${kind}.${person.id}`];
        return <div className="h-np-young-row" key={person.id} data-rooms={family.rooms.length > 0 || undefined}>
          <span className="h-np-young-label"><Icon name={kind === "child" ? "user" : "heart"} size="sm" />{kind === "child" ? `Child ${n}` : `Infant ${n}`}</span>
          <SelectField label={<span className="h-np-sr">{who} age</span>} placeholder="Age" value={person.age === null ? "" : String(person.age)}
            options={kind === "child" ? childAges : infantAges} error={error}
            onValueChange={(value) => {
              const age = Number(value);
              setYoung(kind, person.id, { age, bed: person.age === null ? defaultYoungBed(kind, age) : person.bed });
            }} />
          {family.rooms.length > 0 && <SelectField label={<span className="h-np-sr">{who} room</span>} value={person.roomId ?? ""}
            options={roomOptions} onValueChange={(roomId) => setYoung(kind, person.id, { roomId })} />}
          <SelectField label={<span className="h-np-sr">{who} bed</span>} value={person.bed} options={beds}
            onValueChange={(bed) => setYoung(kind, person.id, { bed: bed as OccupantBed })} />
          <IconButton icon="x" variant="ghost" size="sm" label={`Remove ${who}`} onClick={() => removeYoung(kind, person.id)} />
        </div>;
      })}
    </div>}
    <div className="h-np-actions">
      <Button size="xs" variant="ghost" leadingIcon="plus" onClick={() => addYoung("child")}>Add child</Button>
      <Button size="xs" variant="ghost" leadingIcon="plus" onClick={() => addYoung("infant")}>Add infant</Button>
    </div>

    <div className="h-np-rooms">
      {family.rooms.length === 0 ? <div className="h-np-rooms-empty">
        <span className="h-np-muted"><Icon name="bed" size="sm" />One room for everyone. Rooms are optional now; split them when you know.</span>
        <Button size="xs" variant="secondary" leadingIcon="plus" onClick={() => onChange(splitRooms(family, 2))}>Add rooms</Button>
      </div> : <>
        <div className="h-np-rooms-head">
          <span className="h-np-label">Rooms</span>
          <Button size="xs" variant="ghost" onClick={() => onChange(splitRooms(family, 0))}>Use one room</Button>
        </div>
        {family.rooms.map((room, i) => {
          const guests = young.filter(({ person }) => person.roomId === room.id);
          const error = errors[`${key}.room.${room.id}`];
          return <div className="h-np-room" key={room.id}>
            <span className="h-np-room-name"><Icon name="bed" size="sm" />Room {i + 1}</span>
            <QuantityField label={<span className="h-np-sr">{name} room {i + 1} adults</span>} layout="inline" value={room.adults} min={0} max={family.adults}
              unit={{ one: "adult", other: "adults" }} error={error}
              onValueChange={(adults) => onChange({ ...family, rooms: family.rooms.map((r) => r.id === room.id ? { ...r, adults } : r) })} />
            <span className="h-np-muted h-np-room-guests">
              {[`${room.adults} ${room.adults === 1 ? "adult" : "adults"}`, ...guests.map(({ kind, person }) =>
                `${kind === "child" ? "child" : "infant"}${person.age !== null ? ` ${person.age}` : ""} (${bedChoices.find(({ value }) => value === person.bed)?.short})`)].join(" + ")}
            </span>
            <IconButton icon="trash" variant="ghost" size="sm" label={`Remove ${name} room ${i + 1}`}
              onClick={() => onChange(splitRooms({ ...family, rooms: family.rooms.filter(({ id }) => id !== room.id) }, family.rooms.length - 1))} />
          </div>;
        })}
        {errors[`${key}.rooms`] && <p className="h-np-error" role="alert" data-h-error tabIndex={-1}>{errors[`${key}.rooms`]}</p>}
        <div>
          <Button size="xs" variant="ghost" leadingIcon="plus" disabled={family.rooms.length >= 10}
            onClick={() => onChange(splitRooms(family, family.rooms.length + 1))}>Add room</Button>
        </div>
      </>}
    </div>
  </section>;
}

export function RouteEditor({ route, errors, onChange }: { route: RouteDraft; errors: FormErrors; onChange: (route: RouteDraft) => void }) {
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
  const nights = routeTotalNights(route);
  return <div className="h-np-stack">
    <FormGrid columns={2}>
      <TextField label="Starts in" optional placeholder="Bengaluru airport" leadingIcon="plane-takeoff" value={route.start}
        hint="Where the trip begins, e.g. the arrival city." onValueChange={(start) => onChange({ ...route, start })} />
      <div className="h-np-end">
        <TextField label="Ends in" optional placeholder={route.endsWhereStarts ? route.start || "Same as the start" : "Kochi airport"} leadingIcon="flag"
          value={route.endsWhereStarts ? route.start : route.end} disabled={route.endsWhereStarts}
          onValueChange={(end) => onChange({ ...route, end })} />
        <Switch label="Ends where it starts" checked={route.endsWhereStarts}
          onCheckedChange={(endsWhereStarts) => onChange({ ...route, endsWhereStarts })} />
      </div>
    </FormGrid>

    <div className="h-np-stops" role="group" aria-labelledby="h-np-stops-label">
      <div className="h-np-families-head">
        <span className="h-np-label" id="h-np-stops-label">Stops</span>
        {route.stops.length > 0 && <span className="h-np-summary"><Icon name="calendar" size="sm" />{lengthLabel(nights)}</span>}
      </div>
      {route.stops.length === 0 && <p className="h-np-muted">No stops yet. Add a city for a single-destination trip, or several for a multi-city route. Without stops, the days follow the Days field.</p>}
      {route.stops.length > 0 && <ol className="h-np-stop-list">
        {route.stops.map((stop, i) => <li key={stop.id} className="h-np-stop" data-dragging={dragging === stop.id || undefined}
          onDragOver={(event) => { if (dragging) event.preventDefault(); }} onDrop={(event) => drop(event, i)}>
          <span className="h-np-grip" draggable aria-hidden="true" title="Drag to reorder"
            onDragStart={(event) => { setDragging(stop.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", stop.id); }}
            onDragEnd={() => setDragging(null)}>
            <Icon name="grip" size="sm" />
          </span>
          <span className="h-np-stop-n" aria-hidden="true">{i + 1}</span>
          <TextField label={<span className="h-np-sr">Stop {i + 1} place</span>} placeholder="City or place, e.g. Mysore" leadingIcon="map-pin"
            value={stop.place} error={errors[`stop.${stop.id}.place`]} onValueChange={(place) => setStop(stop.id, { place })} />
          <QuantityField label={<span className="h-np-sr">Stop {i + 1} nights</span>} value={stop.nights} min={1} max={59}
            unit={{ one: "night", other: "nights" }} error={errors[`stop.${stop.id}.nights`]} onValueChange={(value) => setStop(stop.id, { nights: value })} />
          <span className="h-np-stop-tools">
            <IconButton icon="arrow-up" variant="ghost" size="sm" label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)} />
            <IconButton icon="arrow-down" variant="ghost" size="sm" label={`Move stop ${i + 1} down`} disabled={i === route.stops.length - 1} onClick={() => move(i, i + 1)} />
            <IconButton icon="trash" variant="ghost" size="sm" label={`Remove stop ${i + 1}`} onClick={() => setStops(route.stops.filter(({ id }) => id !== stop.id))} />
          </span>
        </li>)}
      </ol>}
      {errors.route && <p className="h-np-error" role="alert" data-h-error tabIndex={-1}>{errors.route}</p>}
      <div className="h-np-actions">
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={route.stops.length >= 20}
          onClick={() => setStops([...route.stops, { id: uid(), place: "", nights: 2 }])}>Add stop</Button>
      </div>
      {route.stops.length > 0 && <p className="h-np-route" aria-live="polite">
        <Icon name="route" size="sm" /><span>{routeSummary(route)}</span>
      </p>}
    </div>
  </div>;
}
