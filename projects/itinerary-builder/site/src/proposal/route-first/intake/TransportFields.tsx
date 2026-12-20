import { useEffect, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, IconButton, QuantityField, SelectField } from "@paryatech/ui";
import { MAX_VEHICLE_QUANTITY, VEHICLE_OPTIONS, getSuggestedVehicle, type ProposalVehicle } from "../vehicles";
import { VehiclePhotoField } from "./VehiclePhotoField.gap";
import "./transport.css";

export interface TransportFieldsProps {
  vehicles: ProposalVehicle[];
  travellers: number;
  onChange: (vehicles: ProposalVehicle[]) => void;
  photoBase?: string;
}

type FocusTarget = ProposalVehicle["type"] | "picker" | "add";

const fmt = createFormatters();
const selectOptions = VEHICLE_OPTIONS.map(({ id, label, seats }) => ({
  value: id,
  label,
  description: label.startsWith(`${seats}-seat `) ? undefined : `${fmt.number(seats)} passenger seats`,
}));
const photoOptions = VEHICLE_OPTIONS.map(({ id, label, seats }) => ({
  value: id,
  label: id === "innova" ? "Toyota Innova Crysta" : label,
  description: `${fmt.number(seats)} seats`,
}));

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${fmt.number(count)} ${count === 1 ? singular : plural}`;
}

export function TransportFields({ vehicles, travellers, onChange, photoBase }: TransportFieldsProps) {
  const [adding, setAdding] = useState(false);
  const controls = useRef(new Map<FocusTarget, HTMLButtonElement>());
  const nextFocus = useRef<FocusTarget | null>(null);
  const footer = useRef<HTMLDivElement>(null);
  const empty = vehicles.length === 0;

  useEffect(() => {
    if (nextFocus.current === null) return;
    // Let the old select finish handling Enter before focusing a replacement trigger.
    const frame = requestAnimationFrame(() => {
      const target = nextFocus.current;
      if (target === null) return;
      nextFocus.current = null;
      const revealFooter = vehicles.length > 0 && (target === "picker" || target === "add" || target === vehicles.at(-1)?.type);
      controls.current.get(target)?.focus({ preventScroll: revealFooter });
      if (revealFooter) footer.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [vehicles, adding]);

  const bindControl = (target: FocusTarget) => (control: HTMLButtonElement | null) => {
    if (control) controls.current.set(target, control);
    else controls.current.delete(target);
  };

  const options = photoBase === undefined ? selectOptions : photoOptions;
  const takenTypes = new Set<string>(vehicles.map(({ type }) => type));
  const availableOptions = options.filter(({ value }) => !takenTypes.has(value));
  const photoChoices = photoOptions.map((option) => ({ ...option, disabled: takenTypes.has(option.value) }));
  const seats = vehicles.reduce((total, { type, quantity }) => {
    return total + quantity * (VEHICLE_OPTIONS.find(({ id }) => id === type)?.seats ?? 0);
  }, 0);
  const suggestion = empty ? getSuggestedVehicle(travellers) : null;
  const suggestedType = VEHICLE_OPTIONS.find(({ id }) => id === suggestion?.type);
  const shortfall = travellers - seats;

  const addVehicle = (vehicle: ProposalVehicle) => {
    nextFocus.current = vehicle.type;
    setAdding(false);
    onChange([...vehicles, vehicle]);
  };

  const selectVehicle = (id: string, replacing?: ProposalVehicle) => {
    const option = VEHICLE_OPTIONS.find((vehicle) => vehicle.id === id);
    if (!option) return;
    if (replacing) {
      nextFocus.current = option.id;
      onChange(vehicles.map((vehicle) => vehicle.type === replacing.type ? { ...vehicle, type: option.id } : vehicle));
    } else {
      const quantity = Math.min(MAX_VEHICLE_QUANTITY, Math.max(1, Math.ceil(shortfall / option.seats)));
      addVehicle({ type: option.id, quantity });
    }
  };

  const removeVehicle = (index: number) => {
    nextFocus.current = vehicles[index + 1]?.type ?? vehicles[index - 1]?.type ?? "picker";
    if (vehicles.length === 1) setAdding(false);
    onChange(vehicles.filter((_, currentIndex) => currentIndex !== index));
  };

  return (
    <div className="proposal-transport">
      {vehicles.map((vehicle, index) => {
        const option = VEHICLE_OPTIONS.find(({ id }) => id === vehicle.type);
        if (!option) return null;
        const rowOptions = options.filter(({ value }) => value === vehicle.type || availableOptions.some((available) => available.value === value));
        return (
          <div key={vehicle.type} className="proposal-transport-row" role="group" aria-label={option.label}>
            {photoBase === undefined ? <SelectField ref={bindControl(vehicle.type)} label="Vehicle type" options={rowOptions} value={vehicle.type}
              onValueChange={(value) => selectVehicle(value, vehicle)} />
              : <VehiclePhotoField controlRef={bindControl(vehicle.type)} label="Vehicle type" options={photoChoices} value={vehicle.type}
                photoBase={photoBase} onValueChange={(value) => { if (value !== vehicle.type) selectVehicle(value, vehicle); }} />}
            <QuantityField label="Quantity" unit={{ one: option.singular, other: option.plural }} min={1} max={MAX_VEHICLE_QUANTITY} value={vehicle.quantity}
              onValueChange={(quantity) => onChange(vehicles.map((current) => current.type === vehicle.type ? { ...current, quantity } : current))} />
            <IconButton icon="x" label={`Remove ${option.label}`} variant="ghost" onClick={() => removeVehicle(index)} />
          </div>
        );
      })}
      {(empty || adding) && (
        <div className="proposal-transport-picker">
          {photoBase === undefined ? <SelectField ref={bindControl("picker")} label={empty ? "Vehicle type" : "Additional vehicle type"} optional={empty}
            options={availableOptions} value="" placeholder="Select a vehicle" onValueChange={selectVehicle} />
            : <VehiclePhotoField controlRef={bindControl("picker")} label={empty ? "Vehicle type" : "Additional vehicle type"} optional={empty}
              options={photoChoices} value="" photoBase={photoBase} onValueChange={selectVehicle} />}
          {suggestion && suggestedType && (
            <Button variant="secondary" leadingIcon="plus" size="input" onClick={() => addVehicle(suggestion)}>
              Add {countLabel(suggestion.quantity, suggestedType.singular, suggestedType.plural)}
            </Button>
          )}
          {adding && <IconButton icon="x" label="Cancel adding vehicle" variant="ghost" onClick={() => {
            nextFocus.current = "add";
            setAdding(false);
          }} />}
        </div>
      )}
      <div ref={footer} className="proposal-transport-footer" data-empty={empty || undefined}>
        <p className="proposal-transport-shortfall" role="status">
          {!empty && shortfall > 0 ? `${countLabel(shortfall, "more seat")} needed` : ""}
        </p>
        {!empty && !adding && availableOptions.length > 0 && (
          <Button ref={bindControl("add")} variant="tertiary" leadingIcon="plus" onClick={() => {
            nextFocus.current = "picker";
            setAdding(true);
          }}>
            Add vehicle
          </Button>
        )}
      </div>
    </div>
  );
}
