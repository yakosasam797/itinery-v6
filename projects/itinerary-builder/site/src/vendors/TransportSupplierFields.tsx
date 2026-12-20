import {
  ChoiceChips,
  FormGrid,
  FormSection,
  MultiSelect,
  SelectField,
  Switch,
  TextField,
} from "@paryatech/ui";
import type { SupplierFor, Vehicle } from "../supply";
import { newId, transportMethods, type SupplierDetails } from "./model";
import { NumberField, RepeatRows, selectOptions } from "./supplier-fields";

export type TransportSupplier = SupplierFor<"transport"> & SupplierDetails;
export const makeVehicle = (): Vehicle => ({
  id: newId(),
  name: "Sedan",
  seats: 3,
  bags: 2,
  airConditioned: true,
});
const vehicleNames = [
  "Sedan",
  "SUV",
  "MUV",
  "Tempo Traveller 12",
  "Tempo Traveller 17",
  "Mini coach",
  "Coach 35",
  "Coach 45",
];
const areas = [
  "Kochi",
  "Alleppey",
  "Munnar",
  "Thekkady",
  "Trivandrum",
  "Bengaluru",
  "Chennai",
  "Ubud",
  "Denpasar",
];
export const methodOptions = Object.entries(transportMethods).map(([value, label]) => ({ value, label }));

export function TransportSupplierFields({
  value,
  onChange,
  attempt,
}: {
  value: TransportSupplier;
  onChange: (value: TransportSupplier) => void;
  attempt: boolean;
}) {
  return (
    <>
      <FormSection title="Fleet" icon="car">
        <FormGrid columns={2}>
          <TextField
            label="Supplier name"
            required
            value={value.name}
            onValueChange={(name) => onChange({ ...value, name })}
            error={attempt && !value.name.trim() ? "Enter a supplier name" : undefined}
          />
          <MultiSelect
            label="Service area"
            options={selectOptions([...new Set([...areas, ...(value.serviceAreas ?? [])])])}
            value={value.serviceAreas ?? []}
            onValueChange={(serviceAreas) => onChange({ ...value, serviceAreas })}
          />
          <TextField
            label="Garage / base location"
            value={value.location}
            onValueChange={(location) => onChange({ ...value, location, city: location })}
          />
        </FormGrid>
      </FormSection>
      <FormSection title="Vehicles" icon="van">
        <RepeatRows
          rows={value.vehicles}
          valueName={(vehicle) => vehicle.name}
          label="vehicle"
          create={makeVehicle}
          onChange={(vehicles) => onChange({ ...value, vehicles })}
          render={(vehicle, update) => (
            <FormGrid columns={2}>
              <SelectField
                label="Vehicle type"
                value={vehicle.name}
                options={selectOptions([...new Set([...vehicleNames, vehicle.name])])}
                onValueChange={(name) => update({ ...vehicle, name })}
              />
              <TextField
                label="Example model"
                optional
                value={vehicle.model ?? ""}
                onValueChange={(model) => update({ ...vehicle, model })}
              />
              <NumberField
                label="Seats"
                min={1}
                value={vehicle.seats}
                hint="Excluding the driver"
                onValueChange={(seats) => update({ ...vehicle, seats })}
              />
              <NumberField
                label="Bags"
                value={vehicle.bags}
                hint="Medium suitcases"
                onValueChange={(bags) => update({ ...vehicle, bags })}
              />
              <Switch
                label="AC"
                checked={vehicle.airConditioned}
                onCheckedChange={(airConditioned) => update({ ...vehicle, airConditioned })}
              />
            </FormGrid>
          )}
        />
      </FormSection>
      <FormSection title="How they charge" icon="route">
        <ChoiceChips
          aria-label="Pricing methods"
          options={methodOptions}
          value={value.methods ?? []}
          onValueChange={(methods) =>
            onChange({
              ...value,
              methods: methods.filter((method): method is keyof typeof transportMethods =>
                Object.hasOwn(transportMethods, method),
              ),
            })
          }
        />
      </FormSection>
    </>
  );
}
