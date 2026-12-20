import { useId, useState } from "react";
import { Button, ConfirmDialog, DataTable, FormGrid, FormSection, IconButton, Menu, QuantityField, RadioGroup, SelectField, StatusChip, TextArea, TextField, type DataTableColumn } from "@paryatech/ui";
import { details, nameBaliSunita, partyPatch } from "../l-model";
import type { OperationalProposal, Traveller } from "../l-types";
import { uid } from "../model";
import type { BillingMode, FamilyRoom, FamilyTraveller, PartySize, TravelFamily } from "./contracts";
import { billingOf, countParty, familiesOf, partyOf } from "./families-model";
import { isVariantE } from "../variant";
import { FamilyRoomsSummary } from "../v4e/family-rooms-summary";
import { travellerLabels } from "../v4e/traveller-labels";

const categories = [
  { key: "adults", category: "Adult", one: "adult", other: "adults", label: "Adults" },
  { key: "children", category: "Child", one: "child", other: "children", label: "Children" },
  { key: "infants", category: "Infant", one: "infant", other: "infants", label: "Infants" },
] as const;
const beds = ["With bed", "Without bed"] as const;
const bedOptions = beds.map((bed) => ({ value: bed, label: bed }));
type Bed = (typeof beds)[number];
type Confirm = { title: string; label: string; run: () => void };

export function familyDraft(p: OperationalProposal) {
  const trip = details(p);
  const surname = p.client.trim().split(/\s+/).at(-1);
  const families = familiesOf(p).map((family) => trip.families?.length ? family : { ...family, name: surname ? `${surname} family` : "Family 1" });
  const first = families[0].id;
  const validFamily = (id?: string) => families.some((family) => family.id === id);
  const sunitaId = p.queryId === "QRY-L-BALI" ? families.find(({ id }) => id === "sunita")?.payerTravellerId : undefined;
  const travellers: FamilyTraveller[] = trip.travellers.map((person) => ({
    ...(person.id === sunitaId ? nameBaliSunita(person) : person),
    familyId: validFamily(person.familyId) ? person.familyId : first,
  }));
  const rooms: FamilyRoom[] = trip.rooms.map((room) => ({ ...room, familyId: validFamily(room.familyId) ? room.familyId : travellers.find(({ id }) => room.travellerIds.includes(id))?.familyId || first }));
  return { families, travellers, rooms, billing: billingOf(p), party: trip.party };
}

export function placement(target: PartySize, people: readonly Traveller[]) {
  const actual = countParty(people);
  const remaining = categories.flatMap(({ key, one, other }) => {
    const delta = target[key] - actual[key];
    return delta > 0 ? [`${delta} ${delta === 1 ? one : other}`] : [];
  });
  const surplus = categories.flatMap(({ key, one, other }) => {
    const delta = actual[key] - target[key];
    return delta > 0 ? [`${delta} ${delta === 1 ? one : other}`] : [];
  });
  return { remaining, surplus };
}

export function familyDraftPatch(p: OperationalProposal, change: Partial<ReturnType<typeof familyDraft>> & { party: PartySize }) {
  const { families, travellers, rooms, billing, party } = { ...familyDraft(p), ...change };
  const validPayers = families.map((family) => ({ ...family,
    payerTravellerId: travellers.some((person) => person.id === family.payerTravellerId && person.familyId === family.id && person.category === "Adult") ? family.payerTravellerId : undefined,
  }));
  const patch = partyPatch(p, travellers, rooms);
  return { ...patch, l: { ...details(p), ...patch.l, families: validPayers, party, billing } };
}

export function initialPartySize(p: OperationalProposal, query?: { travelers: number; party?: { adults: number; childAges: number[] }; children?: number; infants?: number }): PartySize {
  const party = partyOf(p, query && { ...query, children: query.party?.childAges.length ?? query.children });
  return !p.l?.party && query?.party ? { ...party, adults: query.party.adults } : party;
}

function transferRoom(rooms: FamilyRoom[], id: string, roomId?: string, bed?: Bed) {
  return rooms.map((room) => {
    const { [id]: oldBed, ...childBeds } = room.childBeds;
    const travellerIds = room.travellerIds.filter((travellerId) => travellerId !== id);
    if (room.id === roomId) {
      travellerIds.push(id);
      if (bed) childBeds[id] = bed;
    }
    return { ...room, travellerIds, childBeds };
  });
}

function allowedAge({ category, age }: Traveller) {
  return Number.isInteger(age) && age >= (category === "Adult" ? 12 : 0) && age <= (category === "Child" ? 17 : category === "Infant" ? 1 : 110);
}

export function FamiliesEditor({ proposal, target, tried, onChange }: {
  proposal: OperationalProposal;
  target: PartySize;
  tried: boolean;
  onChange: (patch: Partial<OperationalProposal>) => void;
}) {
  const { families, travellers, rooms, billing } = familyDraft(proposal);
  const [confirm, setConfirm] = useState<Confirm>();
  const [editingNeeds, setEditingNeeds] = useState<ReadonlySet<string>>(() => new Set());
  const inputPrefix = useId();
  const { remaining, surplus } = placement(target, travellers);
  const multiple = families.length > 1;
  // V4 · E: rooms are chosen per stay (Edit service → Rooms); trip details summarise them per family.
  const roomsByStay = isVariantE();
  // V4 · E: the agency records family names only. Travellers have no name field; they are "Adult 1", "Child · 9",
  // "Infant · 1" under their family, and their ages drive pricing.
  const unnamed = isVariantE();
  const labels = travellerLabels(travellers);
  const who = (person: FamilyTraveller) => unnamed ? labels.get(person.id) ?? person.category : person.name;
  const lead = proposal.client.trim() || "Lead traveller";
  const patch = (change: Partial<ReturnType<typeof familyDraft>>) => onChange(familyDraftPatch(proposal, { party: target, ...change }));
  const changeFamily = (id: string, fields: Partial<TravelFamily>) => patch({ families: families.map((family) => family.id === id ? { ...family, ...fields } : family) });
  const changePerson = (id: string, fields: Partial<FamilyTraveller>) => patch({ travellers: travellers.map((person) => person.id === id ? { ...person, ...fields } : person) });
  const showNeeds = (id: string) => setEditingNeeds((current) => new Set([...current, id]));
  const roomOf = (person: FamilyTraveller) => rooms.find(({ travellerIds }) => travellerIds.includes(person.id));
  const roomLabel = (room: FamilyRoom) => `Room ${rooms.findIndex(({ id }) => id === room.id) + 1}`;
  const move = (index: number, to: number) => {
    const next = [...families];
    next.splice(to, 0, ...next.splice(index, 1));
    patch({ families: next });
  };

  function changeCount(family: TravelFamily, category: Traveller["category"], next: number) {
    const people = travellers.filter((person) => person.familyId === family.id && person.category === category);
    if (next === people.length) return;
    if (next > people.length) {
      const room = rooms.find(({ familyId }) => familyId === family.id);
      const added: FamilyTraveller[] = Array.from({ length: next - people.length }, () => ({
        id: uid(), familyId: family.id, name: "", age: category === "Child" ? -1 : category === "Infant" ? 0 : 30, category, needs: "",
      }));
      const assigned = added.reduce((current, person) => transferRoom(current, person.id, room?.id, category === "Child" ? "With bed" : undefined), rooms);
      patch({ travellers: [...travellers, ...added], rooms: assigned });
      return;
    }
    const removing = [...people.filter(({ name }) => name.trim()), ...people.filter(({ name }) => !name.trim())].slice(next);
    const run = () => {
      const ids = new Set(removing.map(({ id }) => id));
      patch({ travellers: travellers.filter(({ id }) => !ids.has(id)), rooms: removing.reduce((current, person) => transferRoom(current, person.id), rooms) });
    };
    const names = unnamed ? [] : removing.map(({ name }) => name.trim()).filter(Boolean);
    if (names.length) setConfirm({ title: `Remove ${names.join(", ")} from ${family.name || "this family"}?`, label: "Remove travellers", run });
    else run();
  }

  function changeRooms(family: TravelFamily, count: number) {
    const current = rooms.filter(({ familyId }) => familyId === family.id);
    const people = travellers.filter(({ familyId }) => familyId === family.id);
    const next = rooms.filter((room) => !current.slice(count).includes(room));
    if (count > current.length) {
      for (let i = current.length; i < count; i++) next.push({ id: uid(), familyId: family.id, travellerIds: [], childBeds: {} });
    }
    const owned = next.filter(({ familyId }) => familyId === family.id);
    if (!owned.length) { patch({ rooms: next }); return; }
    let assigned = people.reduce<FamilyRoom[]>((result, person) => owned.some(({ travellerIds }) => travellerIds.includes(person.id)) ? result
      : transferRoom(result, person.id, owned[0].id, roomOf(person)?.childBeds[person.id] ?? (person.category === "Child" ? "With bed" : undefined)), next);
    const adults = people.filter(({ category }) => category === "Adult");
    for (const room of owned) {
      const adultIds = (candidate: FamilyRoom) => adults.filter(({ id }) => candidate.travellerIds.includes(id));
      const live = assigned.find(({ id }) => id === room.id)!;
      if (adultIds(live).length) continue;
      const donor = assigned.find((candidate) => candidate.familyId === family.id && adultIds(candidate).length > 1);
      const adult = donor && adultIds(donor).at(-1);
      if (adult) assigned = transferRoom(assigned, adult.id, room.id);
    }
    patch({ rooms: assigned });
  }

  function deleteFamily(family: TravelFamily) {
    const next = families.filter(({ id }) => id !== family.id);
    const destination = next[0];
    const people = travellers.filter(({ familyId }) => familyId === family.id);
    const run = () => patch({ families: next, billing: next.length <= 1 ? "lead" : billing,
      travellers: travellers.map((person) => person.familyId === family.id ? { ...person, familyId: destination.id } : person),
      rooms: rooms.map((room) => room.familyId === family.id ? { ...room, familyId: destination.id } : room),
    });
    if (people.length) setConfirm({ title: `Move ${unnamed ? `${people.length} ${people.length === 1 ? "traveller" : "travellers"}`
      : people.map(({ name }) => name || "unnamed traveller").join(", ")} to ${destination.name || "the first family"} and delete this family?`, label: "Delete family", run });
    else run();
  }

  return <FormSection className="v4b-families-section" title="Travellers, families and rooms" icon="users">
    <div className="v4b-stack">
      <div className="v4b-bar v4b-card-heading"><h3 className="v4b-subtitle">Party size</h3>
        {proposal.queryId && <span className="v4b-muted">From query {proposal.queryId}</span>}
      </div>
      <div className="v4b-quantities">{categories.map(({ key, label, one, other }) => <QuantityField key={key} label={label} unit={{ one, other }}
        value={target[key]} max={100} onValueChange={(value) => patch({ party: { ...target, [key]: value } })} />)}</div>
      <div role="status" className="v4b-stack">
        <div><StatusChip tone={surplus.length ? "danger" : remaining.length ? "warning" : "success"}>
          {surplus.length ? `${surplus.join(", ")} more than the party size.` : remaining.length ? `Still to place: ${remaining.join(", ")}` : "Everyone has a family"}
        </StatusChip></div>
        {surplus.length > 0 && <p className="v4b-muted">Raise the party size or remove travellers.{remaining.length > 0 && ` Still to place: ${remaining.join(", ")}.`}</p>}
      </div>
      {families.map((family, index) => {
        const people = travellers.filter(({ familyId }) => familyId === family.id);
        const counts = countParty(people);
        const adults = people.filter(({ category }) => category === "Adult");
        const owned = rooms.filter(({ familyId }) => familyId === family.id);
        const name = family.name || `Family ${index + 1}`;
        const personLabel = (person: FamilyTraveller) => `${person.category} ${people.filter(({ category }) => category === person.category).indexOf(person) + 1}`;
        const roomOptions = owned.map((room) => ({ value: room.id, label: roomLabel(room) }));
        const label = multiple ? "Family name" : "Family name (optional)";
        const invalidName = tried && multiple && (!family.name.trim() || families.some((other) => other.id !== family.id && other.name.trim().toLowerCase() === family.name.trim().toLowerCase()));
        const ageField = (person: FamilyTraveller, fieldLabel: React.ReactNode) => <TextField label={fieldLabel} className="v4b-family-age" type="number" min={person.category === "Adult" ? 12 : 0}
          max={person.category === "Child" ? 17 : person.category === "Infant" ? 1 : 110} required={person.category === "Child"}
          value={person.age >= 0 ? person.age : ""} error={person.category === "Child" && person.age < 0 ? "Enter the child's age."
            : tried && !allowedAge(person) ? person.category === "Child" ? "Enter an age from 0 to 17." : "Enter a valid age." : undefined}
          onValueChange={(value) => changePerson(person.id, { age: value === "" ? -1 : Number(value) })} />;
        const tableLabel = (label: string) => <span className="v4b-announcement">{label}</span>;
        const columns: DataTableColumn<FamilyTraveller>[] = [
          ...unnamed ? [{ id: "traveller", header: "Traveller", width: "9rem", cell: (person: FamilyTraveller) => <strong>{who(person)}</strong> }] : [{ id: "name", header: "Name", width: "9rem", cell: (person: FamilyTraveller) => <TextField label={tableLabel(`${personLabel(person)} name`)} required value={person.name} hint={person.relationship}
            error={tried && !person.name.trim() ? "Enter the traveller’s name." : undefined} onValueChange={(value) => changePerson(person.id, { name: value })} /> }],
          { id: "age", header: "Age", width: "calc(4ch + var(--pt-space-12))",
            cell: (person) => ageField(person, tableLabel(`${unnamed ? `${name}, ${who(person)}` : person.category === "Child" ? personLabel(person) : person.name || personLabel(person)} age`)) },
          ...unnamed ? [] : [{ id: "category", header: "Category", width: "4.5rem", cell: ({ category }: FamilyTraveller) => <span className="v4b-muted">{category}</span> }],
          { id: "room", header: "Room", width: "7.25rem", cell: (person) => roomOptions.length ? <SelectField label={tableLabel(`${unnamed ? `${name}, ${who(person)}` : person.name || person.category} room`)} value={roomOf(person)?.id ?? ""} options={roomOptions}
            onValueChange={(id) => patch({ rooms: transferRoom(rooms, person.id, id, person.category === "Child" ? roomOf(person)?.childBeds[person.id] ?? "With bed" : undefined) })} /> : "No room" },
          ...(travellers.some(({ category }) => category === "Child") ? [{
            id: "bed", header: "Bed", width: "8rem",
            cell: (person: FamilyTraveller) => {
              if (person.category !== "Child") return <span className="v4b-muted">—</span>;
              const room = roomOf(person);
              return <SelectField label={tableLabel(`${unnamed ? `${name}, ${who(person)}` : personLabel(person)} bed`)} value={room?.childBeds[person.id] ?? "With bed"} disabled={!room}
                options={bedOptions} onValueChange={(bed) => patch({ rooms: transferRoom(rooms, person.id, room?.id, bed as Bed) })} />;
            },
          }] : []),
          { id: "needs", header: "Needs", width: "var(--v4b-needs-column, 1fr)", cell: (person) => {
            const label = unnamed ? `${name}, ${who(person)}` : person.name || personLabel(person);
            return <div className="v4b-family-needs-cell">{person.needs || editingNeeds.has(person.id)
              ? <TextArea className="v4b-family-needs" label={tableLabel(`${label} dietary or mobility needs`)}
                  rows={2} placeholder="Diet, mobility or bed needs" autoFocus={!person.needs} value={person.needs}
                  onValueChange={(needs) => { if (!needs) showNeeds(person.id); changePerson(person.id, { needs }); }} />
              : <Button variant="tertiary" size="sm" leadingIcon="plus" aria-label={`Add needs for ${label}`} onClick={() => showNeeds(person.id)}>Add needs</Button>}
            </div>;
          } },
        ];
        return <section key={family.id} className="v4b-card v4b-family-card" aria-label={name}>
          {multiple && <div className="v4b-bar v4b-card-heading"><h3 className="v4b-subtitle">{name}</h3><Menu trigger={<IconButton icon="more-horizontal" label={`${name} actions`} variant="ghost" size="sm" />} items={[
            { id: "rename", label: "Rename", icon: "pencil", onSelect: () => requestAnimationFrame(() => document.getElementById(`${inputPrefix}-${family.id}`)?.focus()) },
            { id: "up", label: "Move up", icon: "arrow-up", disabled: index === 0, onSelect: () => move(index, index - 1) },
            { id: "down", label: "Move down", icon: "arrow-down", disabled: index === families.length - 1, onSelect: () => move(index, index + 1) },
            { id: "delete", label: "Delete family", icon: "trash", destructive: true, onSelect: () => deleteFamily(family) },
          ]} /></div>}
          <FormGrid columns={2}>
            <TextField id={`${inputPrefix}-${family.id}`} label={label} value={family.name} required={multiple}
              error={invalidName ? "Enter a unique family name." : undefined} onValueChange={(name) => changeFamily(family.id, { name })} />
            {(!unnamed || index === 0) && <SelectField label="Payment reminders to" value={family.payerTravellerId || adults[0]?.id || ""} disabled={!adults.length}
              options={adults.map((person, i) => ({ value: person.id, label: (unnamed ? who(person) : person.name) || `Adult ${i + 1}` }))}
              onValueChange={(payerTravellerId) => changeFamily(family.id, { payerTravellerId })} />}
          </FormGrid>
          <div className="v4b-quantities">{categories.map(({ key, category, label, one, other }) => <QuantityField key={key} label={label} unit={{ one, other }}
            value={counts[key]} max={100} onValueChange={(value) => changeCount(family, category, value)} />)}
            <QuantityField label="Rooms" unit={{ one: "room", other: "rooms" }} value={owned.length} max={Math.max(adults.length, owned.length)} onValueChange={(value) => changeRooms(family, value)} />
          </div>
          {roomsByStay && <FamilyRoomsSummary proposal={proposal} familyId={family.id} />}
          {people.length > 0 && <DataTable className="v4b-family-table" label={`${name} travellers`} rows={people} getRowId={({ id }) => id}
            getRowLabel={(person) => unnamed ? `${name}, ${who(person)}` : person.name || personLabel(person)} columns={columns} density="compact" mobileLayout="cards" bleed={false}
            rowActions={multiple ? (person) => families.filter(({ id }) => id !== family.id).map((destination) => ({ id: destination.id, label: `Move to ${destination.name || "other family"}`,
              onSelect: () => patch({ travellers: travellers.map((item) => item.id === person.id ? { ...item, familyId: destination.id } : item),
                rooms: transferRoom(rooms, person.id, rooms.find(({ familyId }) => familyId === destination.id)?.id, person.category === "Child" ? roomOf(person)?.childBeds[person.id] ?? "With bed" : undefined),
              }),
            })) : undefined} />}
        </section>;
      })}
      <div><Button variant="secondary" leadingIcon="plus" onClick={() => patch({ families: [...families, { id: uid(), name: "" }], billing: unnamed ? "lead" : multiple ? billing : "per-family" })}>Add family</Button></div>
      {/* V4 · E: payment is for the whole trip, so there is no "who pays" choice; families are a price breakdown. */}
      {multiple && unnamed && <p className="v4b-muted">{families[0].name || "The first family"} accepts the proposal for everyone. Payments are for the whole trip; the customer sees each family's share as a price breakdown.</p>}
      {multiple && !unnamed && <div className="v4b-stack">
        <h3 className="v4b-subtitle">Who pays</h3>
        <RadioGroup aria-label="Who pays" value={billing} options={[
          { value: "per-family", label: "Each family pays its own share" },
          { value: "lead", label: `${lead} (lead traveller) pays for everyone` },
        ]} onValueChange={(value) => patch({ billing: value as BillingMode })} />
        <p className="v4b-muted">{lead} accepts the proposal for everyone.</p>
      </div>}
    </div>
    {confirm && <ConfirmDialog open title={confirm.title} confirmLabel={confirm.label} onConfirm={confirm.run} onOpenChange={(open) => { if (!open) setConfirm(undefined); }} />}
  </FormSection>;
}
