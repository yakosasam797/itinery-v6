import { useEffect, useState } from "react";
import {
  Button, Checkbox, DataTable, DateField, FormFooter, FormGrid, FormPageTemplate, FormSection, Icon,
  Modal, MoneyField, PageHeader, RadioGroup, SelectField, TextArea, TextField, type DataTableColumn,
} from "@paryatech/ui";
import { publicCustomerContact } from "./customer-contact";
import { dateAt, kindFor, modeFor, newDay, type EditMode, type TravelQuery } from "./direction-model";
import { details, operations, partyIssues, partyPatch } from "./l-model";
import { useDraft } from "./l-panels";
import type { AssignedRoom, OperationalProposal, Traveller } from "./l-types";
import { uid } from "./model";
import { reconcileRouteDays } from "./proposal-route-model";
import { currentUser, team } from "./team";
import { isCivilDate } from "../supply/dates";
import { loadPipeline } from "./l-query-pipeline-model";
import { isVariantK, isVariantN, useVariant } from "./variant";
import { FamiliesEditor, familyDraftPatch, initialPartySize, placement } from "./v4b/v4b-families-editor";
import { OptionsEditor, optionNameError } from "./v4b/v4b-options-editor";
import { tiersOf } from "./v4b/tiers-model";
import "./v4b/v4b-staff.css";
import { TravellersEditor } from "./v4k/travellers-editor";
import { applyParty, partyErrors, partyFromProposal, trimNames } from "./v4k/travellers-model";
import { lServices, type LService } from "./v4l/l-proposal";
import { LTravellersEditor } from "./v4l/l-travellers-editor";
import { applyLParty, lPartyErrors, lPartyFromProposal } from "./v4l/l-travellers-model";
import { NTravellerNames } from "./v4n/n-traveller-names";

export function V4CreateChooser({ query, onClose, onChoice }: {
  query: TravelQuery;
  onClose: () => void;
  onChoice: (choice: string) => void;
}) {
  return <Modal open size="md" title="Create a proposal" description={[query.id, query.client, query.destination].filter(Boolean).join(" · ") || "Independent request"}
    onOpenChange={(open) => { if (!open) onClose(); }}>
    <ul className="v4-create-options" aria-label="Proposal starting point">
      {([
      { value: "scratch", icon: "file-plus", label: "Create from scratch", description: "Build a proposal around this request." },
      { value: "existing", icon: "copy", label: "Use an existing proposal", description: "Copy a previous proposal and adapt it." },
      { value: "template", icon: "route", label: "Use an itinerary template", description: "Start with a reusable itinerary." },
      ] as const).map(({ value, icon, label, description }) => <li key={value}>
        <button className="v4-create-option" type="button" onClick={() => onChoice(value)}>
          <span className="v4-create-option-icon"><Icon name={icon} /></span>
          <span className="v4-create-option-copy"><strong>{label}</strong><span>{description}</span></span>
          <Icon name="chevron-right" size="sm" />
        </button>
      </li>)}
    </ul>
  </Modal>;
}

const options = <T extends string>(values: readonly T[]) => values.map((value) => ({ value, label: value }));
const categories = options(["Adult", "Child", "Infant"] as const);
const beds = ["With bed", "Without bed"] as const;

export function V4TripRequirements({ initial, creating, onCancel, onSave }: {
  initial: OperationalProposal;
  creating: boolean;
  onCancel: () => void;
  onSave: (proposal: OperationalProposal) => void;
}) {
  const isB = useVariant() === "B";
  // V4 · K: travellers are rooms (no families editor, no party-size target) and there is no Simple / Advanced choice.
  const isK = isVariantK();
  const isN = isVariantN() && !creating && kindFor(initial) === "Trip";
  const key = `parya.l.requirements.${initial.id}${isN ? ".n" : isB ? ".b" : ""}`;
  const [draft, setDraft, storageError] = useDraft(key, () => isN && !initial.l?.travellers.length
    ? applyLParty(initial, lPartyFromProposal(initial)) : initial);
  const [end, setEnd] = useState(() => localStorage.getItem(key + ".end") || dateAt(draft.start, draft.days.length - 1));
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState("");
  const trip = details(draft);
  const [initialTarget] = useState(() => isB ? initialPartySize(initial, loadPipeline().rows.find(({ id }) => id === initial.queryId)) : undefined);
  const target = trip.party ?? initialTarget;
  const lParty = isN ? lPartyFromProposal(draft) : undefined;
  const kParty = isK && !lParty ? partyFromProposal(draft) : undefined;
  const kErrors = isK && tried && kParty ? partyErrors(kParty) : {};
  const lErrors = lParty && tried ? lPartyErrors(lParty) : {};
  const record = operations(draft);
  const owner = creating && !team.some(({ name }) => name === record.owner) ? currentUser.name : record.owner;
  const patch = (value: Partial<OperationalProposal>) => setDraft((current) => ({ ...current, ...value }));
  const savedContact = trip.customerContact ?? draft.requirements;
  const leadContact = { email: savedContact?.email ?? "", phone: savedContact?.phone ?? "" };
  const checkedContact = isN ? publicCustomerContact({ name: "Lead traveller", ...leadContact }) : undefined;
  const invalidEmail = isN && !!leadContact.email.trim() && !checkedContact?.email;
  const invalidPhone = isN && !!leadContact.phone.trim() && !checkedContact?.phone;
  const servicesNeeded = draft.lServicesNeeded ?? (["flights", "hotels", "transfers"] as const).filter((service) => trip.coverage?.[service]);
  const setServiceNeeded = (service: LService, needed: boolean) => {
    const services = needed ? [...servicesNeeded, service] : servicesNeeded.filter((value) => value !== service);
    patch({ lServicesNeeded: services, l: { ...trip, coverage: {
      flights: services.includes("flights"), hotels: services.includes("hotels"), transfers: services.includes("transfers"),
    } } });
  };
  const setParty = (travellers: Traveller[], rooms: AssignedRoom[]) => setDraft((current) => ({ ...current, ...partyPatch(current, travellers, rooms) }));
  const change = (id: string, value: Partial<Traveller>) => setParty(trip.travellers.map((traveller) => traveller.id === id ? { ...traveller, ...value } : traveller), trip.rooms);
  const roomFor = (id: string) => trip.rooms.find(({ travellerIds }) => travellerIds.includes(id));
  const place = (travellers: Traveller[], id: string, roomId?: string, bed = roomFor(id)?.childBeds[id]) => {
    setParty(travellers, trip.rooms.map((room) => {
      const { [id]: removed, ...childBeds } = room.childBeds;
      return { ...room, travellerIds: [...room.travellerIds.filter((value) => value !== id), ...(room.id === roomId ? [id] : [])],
        childBeds: room.id === roomId && bed ? { ...childBeds, [id]: bed } : childBeds };
    }));
  };
  const changeRoomCount = (count: number) => {
    if (count < 1 || count > 20) return;
    const rooms: AssignedRoom[] = Array.from({ length: count }, (_, index) => trip.rooms[index]
      ? structuredClone(trip.rooms[index]) : { id: uid(), travellerIds: [], childBeds: {} });
    for (const traveller of trip.travellers) {
      if (rooms.some(({ travellerIds }) => travellerIds.includes(traveller.id))) continue;
      rooms[0].travellerIds.push(traveller.id);
      const bed = roomFor(traveller.id)?.childBeds[traveller.id];
      if (bed) rooms[0].childBeds[traveller.id] = bed;
    }
    setParty(trip.travellers, rooms);
  };
  useEffect(() => {
    try { localStorage.setItem(key + ".end", end); }
    catch { setProblem("The return date draft could not be saved."); }
  }, [end, key]);

  const count = Math.round((Date.parse(end) - Date.parse(draft.start)) / 86400000) + 1;
  const invalidDates = !Number.isInteger(count) || count < 1 || count > 60;
  const invalidText = !draft.title.trim() || !draft.client.trim() || (!isN && !draft.destination.trim());
  const invalidExpiry = !isN && (!Number.isInteger(record.expiryDays) || record.expiryDays < 1 || record.expiryDays > 90);
  function submit() {
    setTried(true);
    if (invalidDates || invalidText || invalidExpiry || invalidEmail || invalidPhone) { setProblem("Review the highlighted trip fields."); return; }
    if (initial.days.slice(count).some(({ services, description, image }) => services.length || description || image)) {
      setProblem("Move or remove content on the final days before shortening this trip."); return;
    }
    const days = Array.from({ length: count }, (_, index) => {
      const day = draft.days[index] || newDay(draft.days.at(-1)?.location || draft.destination);
      const previous = draft.days[index - 1]?.location;
      if (day.title || (!creating && draft.days[index])) return day;
      return { ...day, title: previous && previous !== day.location ? `${previous} → ${day.location}` : day.location };
    });
    const familyPatch = isB && target && !isK ? familyDraftPatch(draft, { party: target }) : undefined;
    if (kParty && Object.keys(partyErrors(kParty)).length) { setProblem("Check the highlighted travellers before saving."); return; }
    if (lParty && Object.keys(lPartyErrors(lParty)).length) { setProblem("Check the highlighted travellers before saving."); return; }
    const party = kParty && applyParty(draft, trimNames(kParty));
    const nDetails = isN ? {
      ...trip,
      travellers: trip.travellers.map((traveller) => ({ ...traveller, name: traveller.name.trim() })),
      customerContact: { email: checkedContact?.email ?? "", phone: checkedContact?.phone ?? "" },
    } : undefined;
    const next = {
      ...draft,
      ...familyPatch,
      ...(party && { l: party.l, travelers: party.travelers, children: party.children, infants: party.infants, rooms: party.rooms }),
      ...(nDetails && { l: nDetails }),
      days,
      route: draft.route && reconcileRouteDays(draft.route, days),
      operations: { ...(familyPatch?.operations ?? record), owner },
    };
    if (isK) {
      const optionError = optionNameError(tiersOf(next));
      if (optionError) { setProblem(optionError); return; }
    } else if (isB && target) {
      const { remaining, surplus } = placement(target, trip.travellers);
      if (remaining.length || surplus.length) {
        const issue = [remaining.length && `still to place: ${remaining.join(", ")}`, surplus.length && `over the party size: ${surplus.join(", ")}`].filter(Boolean).join(" · ");
        setProblem(`Place everyone in a family before saving (${issue}).`);
        return;
      }
      const optionError = optionNameError(tiersOf(next));
      if (optionError) { setProblem(optionError); return; }
    }
    const errors = partyIssues(next, isB);
    if (errors.length) { setProblem(errors.join(" ")); return; }
    onSave(next);
    localStorage.removeItem(key);
    localStorage.removeItem(key + ".end");
  }
  const roomOptions = trip.rooms.map(({ id }, index) => ({ value: id, label: `Room ${index + 1}` }));
  const childRoomOptions = roomOptions.flatMap(({ value: room, label }) => beds.map((bed) => ({
    room, bed, value: `${room}/${bed}`, label: `${label} · ${bed.toLowerCase()}`,
  })));
  const columns: DataTableColumn<Traveller>[] = [
    { id: "name", header: "Name", width: "minmax(8rem, 1.4fr)", cell: (t) => <TextField label={`Traveller ${trip.travellers.indexOf(t) + 1} name`} value={t.name}
      error={tried && !t.name.trim() ? "Enter a name." : undefined} onChange={(event) => change(t.id, { name: event.target.value })} /> },
    { id: "age", header: "Age", width: "minmax(6rem, 0.6fr)", cell: (t) => <TextField label={`${t.name || "Traveller"} age`} type="number" min={0} max={110} value={Number.isFinite(t.age) && t.age >= 0 ? t.age : ""}
      error={tried && (!Number.isInteger(t.age) || t.age < 0 || t.age > 110) ? "Enter an age from 0 to 110." : undefined}
      onChange={(event) => change(t.id, { age: event.target.value === "" ? -1 : Number(event.target.value) })} /> },
    { id: "category", header: "Category", width: "minmax(6rem, 1fr)", cell: (t) => <SelectField label={`${t.name || "Traveller"} category`} value={t.category} options={categories} onValueChange={(value) => change(t.id, { category: value as Traveller["category"] })} /> },
    { id: "room", header: "Room", width: "minmax(11rem, 1fr)", cell: (t) => {
      const room = roomFor(t.id);
      if (t.category !== "Child") return <SelectField label={`${t.name || "Traveller"} room`} value={room?.id ?? ""}
        options={roomOptions} onValueChange={(id) => place(trip.travellers, t.id, id)} />;
      return <SelectField label={`${t.name || "Traveller"} room and bed`}
        value={room ? `${room.id}/${room.childBeds[t.id] ?? "With bed"}` : ""} options={childRoomOptions}
        onValueChange={(value) => {
          const choice = childRoomOptions.find((option) => option.value === value);
          if (choice) place(trip.travellers, t.id, choice.room, choice.bed);
        }} />;
    } },
    { id: "needs", header: "Needs", width: "minmax(8rem, 1.4fr)", cell: (t) => <TextField label={`${t.name || "Traveller"} dietary or mobility needs`} value={t.needs} onChange={(event) => change(t.id, { needs: event.target.value })} /> },
  ];
  const add = () => {
    const traveller: Traveller = { id: uid(), name: "", age: 30, category: "Adult", needs: "" };
    place([...trip.travellers, traveller], traveller.id, trip.rooms[0]?.id);
  };
  return <FormPageTemplate className="v4-requirements" data-variant={isB ? "B" : undefined} header={<PageHeader title={creating ? `New proposal · ${initial.title || "Trip requirements"}` : "Edit trip details"} />}
    formLabel="Trip requirements" onSubmit={submit}
    banner={(storageError || problem) && <p className="v4-form-error" role="alert">{storageError || problem}</p>}
    footer={<FormFooter start={!storageError && <span className="v4-muted">Form draft saved on this browser</span>}>
      <Button onClick={onCancel}>Cancel</Button><Button variant="primary" type="submit">{creating ? "Create proposal" : "Save trip details"}</Button>
    </FormFooter>}>
    <FormSection title="Trip" icon="route">
      <FormGrid columns={2}>
        <TextField label="Proposal title" value={draft.title} error={tried && !draft.title.trim() ? "Enter a proposal title." : undefined} onChange={(event) => patch({ title: event.target.value })} />
        <TextField label="Client / lead traveller" value={draft.client} required={isB || undefined}
          placeholder={isB ? "Lead traveller’s name" : undefined} error={tried && !draft.client.trim() ? "Enter the client’s name." : undefined}
          onChange={(event) => patch({ client: event.target.value })} />
        <TextField label="Destination / route" value={draft.destination} optional={isN || undefined} error={tried && !isN && !draft.destination.trim() ? "Enter a destination." : undefined} onChange={(event) => patch({ destination: event.target.value })} />
        <MoneyField label="Budget including taxes" placeholder="e.g. 1,50,000" value={trip.budget || null} onValueChange={(budget) => patch({ l: { ...trip, budget: budget ?? 0 } })} />
        <DateField label="Departure date" value={draft.start} error={tried && !isCivilDate(draft.start) ? "Enter a departure date." : undefined} onValueChange={(start) => patch({ start })} />
        <DateField label="Return date" value={end} min={draft.start} error={tried && invalidDates ? "Choose a trip of 1 to 60 days." : undefined} onValueChange={setEnd} />
        {!isN && <TextField label="Quote validity (days)" type="number" min={1} max={90} value={record.expiryDays} error={tried && invalidExpiry ? "Enter 1 to 90 days." : undefined} onChange={(event) => patch({ operations: { ...record, expiryDays: Number(event.target.value) } })} />}
        <TextArea label="Trip preferences" className={isB ? "v4b-trip-preferences" : undefined} rows={isB ? 4 : 2} value={trip.preferences}
          onValueChange={(preferences) => patch({ l: { ...trip, preferences } })} />
      </FormGrid>
    </FormSection>
    {isN && <FormSection title="Lead traveller contact" icon="phone">
      <FormGrid columns={2}>
        <TextField label="Email" type="email" autoComplete="email" optional value={leadContact.email}
          error={tried && invalidEmail ? "Enter a valid email address." : undefined}
          onValueChange={(email) => patch({ l: { ...trip, customerContact: { ...leadContact, email } } })} />
        <TextField label="Phone" type="tel" autoComplete="tel" optional hint="Include the country code." value={leadContact.phone}
          error={tried && invalidPhone ? "Enter a valid phone number with its country code." : undefined}
          onValueChange={(phone) => patch({ l: { ...trip, customerContact: { ...leadContact, phone } } })} />
      </FormGrid>
    </FormSection>}
    <FormSection title="Owner" icon="user">
      <FormGrid columns={2}>
        <SelectField label="Assigned to" value={owner} options={options(team.map(({ name }) => name))} onValueChange={(next) => patch({ operations: { ...record, owner: next } })} />
        <TextArea label="Internal proposal note" rows={2} value={record.internalNote} onChange={(event) => patch({ operations: { ...record, internalNote: event.target.value } })} />
      </FormGrid>
    </FormSection>
    {isN ? <FormSection title="Services needed" icon="sliders">
      <div className="v4-inline-actions">
        {lServices.map(({ value, label }) => <Checkbox key={value} label={label} checked={servicesNeeded.includes(value)}
          onCheckedChange={(checked) => setServiceNeeded(value, checked)} />)}
      </div>
    </FormSection> : kindFor(draft) === "Trip" && isK && <FormSection title="Services needed" icon="sliders">
      <div className="v4-inline-actions">
        {(["flights", "hotels", "transfers"] as const).map((kind) => <Checkbox key={kind} label={`Require ${kind}`} checked={trip.coverage[kind]}
          onCheckedChange={(checked) => patch({ l: { ...trip, coverage: { ...trip.coverage, [kind]: checked } } })} />)}
      </div>
    </FormSection>}
    {kindFor(draft) === "Trip" && !isK && <FormSection title="Detail level" icon="sliders">
      <RadioGroup className="v4-choice-rows" aria-label="Detail level" orientation="horizontal" value={modeFor(draft)} disabled={!creating}
        options={[{ value: "Simple", label: "Simple", description: "Day stories and grouped travel." }, { value: "Advanced", label: "Advanced", description: "Detailed services and pricing by day." }]}
        onValueChange={(editMode) => patch({ editMode: editMode as EditMode })} />
      <div className="v4-inline-actions">
        {(["flights", "hotels", "transfers"] as const).map((kind) => <Checkbox key={kind} label={`Require ${kind}`} checked={trip.coverage[kind]}
          onCheckedChange={(checked) => patch({ l: { ...trip, coverage: { ...trip.coverage, [kind]: checked } } })} />)}
      </div>
    </FormSection>}
    {lParty ? <>
      <FormSection title="Travellers and rooms" icon="users">
        <LTravellersEditor party={lParty} customer={draft.client} errors={lErrors}
          onChange={(next) => setDraft((current) => applyLParty(current, next))} />
      </FormSection>
      <NTravellerNames travellers={trip.travellers} onName={(id, name) => patch({ l: { ...trip,
        travellers: trip.travellers.map((traveller) => traveller.id === id ? { ...traveller, name } : traveller),
      } })} />
      <OptionsEditor proposal={draft} tried={tried} onChange={setDraft} />
    </> : isK && kParty ? <>
      <FormSection title="Travellers and rooms" icon="users" description="Rooms with adults (12 years and over) and children (up to 11). Beds are chosen when you add a hotel.">
        <TravellersEditor party={kParty} customer={draft.client} errors={kErrors}
          onChange={(next) => setDraft((current) => applyParty(current, next))} />
      </FormSection>
      <OptionsEditor proposal={draft} tried={tried} onChange={setDraft} />
    </> : isB && target ? <>
      <FamiliesEditor proposal={draft} target={target} tried={tried} onChange={patch} />
      <OptionsEditor proposal={draft} tried={tried} onChange={setDraft} />
    </> : <FormSection title="Travellers and rooms" icon="users">
      <FormGrid columns={2}>
        <SelectField label="Number of rooms" value={String(trip.rooms.length)} options={options(Array.from({ length: 20 }, (_, index) => String(index + 1)))} onValueChange={(value) => changeRoomCount(Number(value))} />
      </FormGrid>
      <DataTable className="v4-traveller-table" label="Travellers" density="compact" mobileLayout="cards" columns={columns} rows={trip.travellers} getRowId={(row) => row.id}
        rowActions={(row) => [{ id: "remove", label: "Remove", icon: "trash", destructive: true, onSelect: () => place(trip.travellers.filter(({ id }) => id !== row.id), row.id) }]} />
      <Button variant="secondary" size="sm" leadingIcon="plus" onClick={add}>Add traveller</Button>
    </FormSection>}
  </FormPageTemplate>;
}
