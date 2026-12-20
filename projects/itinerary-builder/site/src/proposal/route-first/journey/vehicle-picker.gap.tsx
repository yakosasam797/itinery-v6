// DS-GAP: the worksheet needs a searchable photo catalogue with independently editable quantities.
import { useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, EmptyState, Icon, Modal, QuantityField, SearchField, TextField } from "@paryatech/ui";
import type { Service, ServiceVehicleGroup } from "../../model";
import { MAX_VEHICLE_QUANTITY, VEHICLE_OPTIONS } from "../vehicles";
import { vehiclePhoto } from "./vehicle-photo";

const format = createFormatters();

const vehicleKey = (name: string) => {
  const key = name.trim().toLowerCase();
  if (/^(?:toyota )?innova(?:s| crystas?)?$/.test(key)) return "innova";
  return VEHICLE_OPTIONS.find(({ label, plural }) => [label.toLowerCase(), plural.toLowerCase()].includes(key))?.id ?? key;
};
const isCatalogueVehicle = (name: string) => VEHICLE_OPTIONS.some(({ label }) => vehicleKey(label) === vehicleKey(name));

export function WorksheetVehicleOptions({ fleet, onChange, service, autoFocus }: {
  fleet: ServiceVehicleGroup[];
  onChange: (next: ServiceVehicleGroup[]) => void;
  service?: Service;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState<string>();
  const [initialGroups] = useState(fleet);
  const [customNames, setCustomNames] = useState(() => fleet.filter(({ name }) => !isCatalogueVehicle(name)).map(({ name }) => name));
  const words = query.trim().toLowerCase().split(/\s+/);
  const savedGroup = (name: string) => fleet.find((group) => vehicleKey(group.name) === vehicleKey(name));
  const initialGroup = (name: string) => initialGroups.find((group) => vehicleKey(group.name) === vehicleKey(name));
  const options = [...VEHICLE_OPTIONS.map(({ label, seats, id }) => ({
    label: id === "innova" ? "Toyota Innova Crysta" : label, seats, aliases: id === "innova" ? "MPV" : "",
  })), ...customNames.map((label) => ({ label, seats: undefined, aliases: "" }))].map(({ label, seats, aliases }) => {
    const saved = savedGroup(label);
    const name = saved?.name ?? initialGroup(label)?.name ?? label;
    const quantity = saved?.units ?? 0;
    const photo = (initialGroups.length === 1 && initialGroup(name) && service?.inventoryItemId && (service.photo || service.image))
      || vehiclePhoto(name, true);
    const search = `${name} ${label} ${seats ?? ""} ${seats ? "seats" : ""} ${aliases}`.toLowerCase();
    return { name, photo, seats: saved?.seatsPerVehicle ?? initialGroup(name)?.seatsPerVehicle ?? seats, quantity, search };
  }).filter(({ search }) => words.every((word) => search.includes(word)));

  function update(name: string, units: number, seatsPerVehicle?: number) {
    const saved = savedGroup(name);
    const original = saved ?? initialGroup(name);
    const next = original ? { ...original, units } : { name, units, seatsPerVehicle };
    onChange(saved ? fleet.flatMap((group) => group !== saved ? [group] : units ? [next] : []) : [...fleet, next]);
  }

  function addCustom() {
    const name = custom?.trim();
    if (!name) return;
    const existing = savedGroup(name);
    if (!existing) {
      const match = VEHICLE_OPTIONS.find(({ label }) => vehicleKey(label) === vehicleKey(name));
      if (!match && !customNames.some((label) => vehicleKey(label) === vehicleKey(name))) setCustomNames([...customNames, name]);
      update(name, 1, match?.seats);
    }
    setQuery("");
    setCustom(undefined);
  }

  return <div className="journey-vehicle-picker">
    <SearchField value={query} onValueChange={setQuery} placeholder="Search vehicles" shortcut="" autoFocus={autoFocus}
      onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
    {options.length > 0 ? <div className="journey-vehicle-picker__list" role="group" aria-label="Vehicle options">
      <span className="journey-vehicle-picker__units-heading" aria-hidden="true">Units</span>
      {options.map(({ name, photo, seats, quantity }) => <QuantityField key={vehicleKey(name)} layout="inline"
        label={<span className="journey-vehicle-picker__option">
          <span className="journey-vehicle-picker__photo" aria-hidden="true">{photo ? <img src={photo} alt="" /> : <Icon name="car" size="sm" />}</span>
          <span className="journey-vehicle-picker__details"><strong>{name}</strong>{seats !== undefined && <span>{format.number(seats)} seats</span>}</span>
        </span>}
        aria-label={`${name} units`} min={0} max={MAX_VEHICLE_QUANTITY} unit={{ one: name, other: name }} value={quantity}
        onValueChange={(units) => update(name, units, seats)} />)}
    </div> : <EmptyState variant="no-results" size="sm" title="No vehicles found" />}
    {custom === undefined ? <Button variant="tertiary" size="sm" leadingIcon="pencil" type="button"
      onClick={() => setCustom(query.trim().slice(0, 80))}>Enter a custom vehicle</Button>
      : <div className="journey-vehicle-picker__custom">
        <TextField label="Vehicle name" maxLength={80} value={custom} onValueChange={setCustom} autoFocus
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustom(); } }} />
        <div className="journey-cell__picker-actions">
          <Button variant="tertiary" size="sm" type="button" onClick={() => setCustom(undefined)}>Cancel custom entry</Button>
          <Button variant="secondary" size="sm" type="button" disabled={!custom.trim()} onClick={addCustom}>Add vehicle</Button>
        </div>
      </div>}
  </div>;
}

export function WorksheetVehiclePicker({ fleet: initialFleet, service, error, onClose, onSave }: {
  fleet: ServiceVehicleGroup[];
  service: Service;
  error: string;
  onClose: () => void;
  onSave: (fleet: ServiceVehicleGroup[]) => void;
}) {
  const [fleet, setFleet] = useState(initialFleet);
  return <Modal open size="sm" title="Choose vehicles" description="Set units for each vehicle this leg needs."
    onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={() => { if (fleet.length) onSave(fleet); }}
    footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit" disabled={!fleet.length}>Apply</Button>
    </>}>
    <WorksheetVehicleOptions service={service} fleet={fleet} onChange={setFleet} autoFocus />
    {error && <p className="journey-cell__error" role="alert">{error}</p>}
  </Modal>;
}
