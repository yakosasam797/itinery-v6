import { useState } from "react";
import {
  Combobox,
  FormGrid,
  FormSection,
  MultiSelect,
  SegmentedControl,
  SelectField,
  Switch,
  TextField,
} from "@paryatech/ui";
import type { ActivityOption, ActivityRate, SupplierFor, VisaProduct } from "../supply";
import { newId, type SupplierDetails } from "./model";
import { NumberField, RepeatRows, selectOptions } from "./supplier-fields";

export type ActivitySupplier = SupplierFor<"activity"> & SupplierDetails;
export type VisaSupplier = SupplierFor<"visa"> & SupplierDetails;
export type OptionDetails = ActivityOption & {
  method?: ActivityRate["method"];
  unit?: string;
  minAge?: number;
};
export type VisaProductDetails = VisaProduct & { expressDays?: number };
export const makeOption = (): OptionDetails => ({
  id: newId(),
  name: "",
  durationMinutes: 60,
  minParticipants: 1,
  maxParticipants: 8,
  method: "person",
});
export const makeProduct = (): VisaProductDetails => ({
  id: newId(),
  name: "",
  destination: "United Arab Emirates",
  visaType: "Tourist",
  entry: "single",
  stayDays: 30,
  validityDays: 60,
  processing: "standard",
  processingDays: 4,
  nationalities: ["India"],
  applicationCountries: ["India"],
});
const countries = [
  "India",
  "United Arab Emirates",
  "Indonesia",
  "Singapore",
  "Thailand",
  "Australia",
  "United Kingdom",
  "United States",
  "Japan",
  "Malaysia",
  "Vietnam",
  "France",
  "Germany",
  "Canada",
];

export function ActivitySupplierFields({
  value,
  onChange,
  attempt,
}: {
  value: ActivitySupplier;
  onChange: (value: ActivitySupplier) => void;
  attempt: boolean;
}) {
  return (
    <>
      <FormSection title="Activity" icon="compass">
        <FormGrid columns={2}>
          <TextField
            label="Activity name"
            required
            value={value.name}
            onValueChange={(name) => onChange({ ...value, name })}
            error={attempt && !value.name.trim() ? "Enter an activity name" : undefined}
          />
          <TextField
            label="Location"
            value={value.location}
            onValueChange={(location) => onChange({ ...value, location, city: location })}
          />
          <TextField
            label="Meeting point"
            optional
            value={value.meetingPoint ?? ""}
            onValueChange={(meetingPoint) => onChange({ ...value, meetingPoint })}
          />
        </FormGrid>
      </FormSection>
      <FormSection title="Options" icon="ticket">
        <RepeatRows<OptionDetails>
          rows={value.options}
          valueName={(option) => option.name}
          label="option"
          create={makeOption}
          onChange={(options) => onChange({ ...value, options })}
          render={(option, update) => (
            <FormGrid columns={3}>
              <TextField
                label="Option name"
                required
                value={option.name}
                onValueChange={(name) => update({ ...option, name })}
                error={attempt && !option.name.trim() ? "Enter an option name" : undefined}
              />
              <NumberField
                label="Duration (minutes)"
                min={1}
                value={option.durationMinutes ?? 60}
                onValueChange={(durationMinutes) => update({ ...option, durationMinutes })}
              />
              <SelectField
                label="Priced"
                value={option.method ?? "person"}
                options={[
                  { value: "person", label: "Per person by age" },
                  { value: "group", label: "Per group" },
                  { value: "unit", label: "Per unit" },
                ]}
                onValueChange={(method) => {
                  if (method === "person" || method === "group" || method === "unit")
                    update({ ...option, method });
                }}
              />
              {option.method === "unit" && (
                <TextField
                  label="Unit label"
                  value={option.unit ?? "session"}
                  onValueChange={(unit) => update({ ...option, unit })}
                />
              )}
              <NumberField
                label="Min participants"
                min={1}
                value={option.minParticipants}
                onValueChange={(minParticipants) => update({ ...option, minParticipants })}
              />
              <NumberField
                label="Max participants"
                min={1}
                value={option.maxParticipants}
                onValueChange={(maxParticipants) => update({ ...option, maxParticipants })}
                error={
                  option.maxParticipants < option.minParticipants
                    ? "Enter at least the minimum group size"
                    : undefined
                }
              />
              <NumberField
                label="Minimum age"
                optional
                max={120}
                value={option.minAge ?? 0}
                onValueChange={(minAge) => update({ ...option, minAge })}
              />
            </FormGrid>
          )}
        />
      </FormSection>
    </>
  );
}

export function VisaSupplierFields({
  value,
  onChange,
}: {
  value: VisaSupplier;
  onChange: (value: VisaSupplier) => void;
}) {
  const products: VisaProductDetails[] = value.products;
  const [productId, setProductId] = useState(products[0]?.id);
  const [documents, setDocuments] = useState(() =>
    (value.documentChecklist.length ? value.documentChecklist : [""]).map((name) => ({ name, id: newId() })),
  );
  const product = products.find((item) => item.id === productId) ?? products[0];
  if (!product) return null;
  const update = (fields: Partial<VisaProductDetails>) => {
    const next = { ...product, ...fields };
    const name =
      fields.destination || fields.visaType || fields.stayDays || !next.name
        ? [next.destination, next.visaType.toLowerCase() + " visa", next.stayDays + " days"].join(" · ")
        : next.name;
    const updateSupplierName =
      products.length === 1 && (fields.destination || fields.visaType || !value.name);
    onChange({
      ...value,
      name: updateSupplierName ? next.destination + " " + next.visaType.toLowerCase() + " visa" : value.name,
      location: products.length === 1 ? next.destination : value.location,
      destination: products.length === 1 ? next.destination : value.destination,
      products: products.map((item) => (item.id === product.id ? { ...next, name } : item)),
    });
  };
  return (
    <>
      <FormSection title="Visa product" icon="passport">
        <FormGrid columns={2}>
          {products.length > 1 && (
            <SelectField
              label="Product to edit"
              span="full"
              options={products.map((item) => ({ value: item.id, label: item.name }))}
              value={product.id}
              onValueChange={setProductId}
            />
          )}
          <Combobox
            label="Destination"
            value={product.destination}
            options={selectOptions([...new Set([...countries, product.destination])])}
            onValueChange={(destination) => update({ destination })}
          />
          <SelectField
            label="Visa type"
            value={product.visaType}
            options={selectOptions([
              ...new Set(["Tourist", "Business", "Transit", "Student", "Medical", product.visaType]),
            ])}
            onValueChange={(visaType) => update({ visaType })}
          />
          <SegmentedControl
            aria-label="Entry"
            value={product.entry}
            options={[
              { label: "Single entry", value: "single" },
              ...(product.entry === "double" ? [{ label: "Double entry", value: "double" }] : []),
              { label: "Multiple entry", value: "multiple" },
            ]}
            onValueChange={(entry) => {
              if (entry === "single" || entry === "double" || entry === "multiple") update({ entry });
            }}
          />
          <NumberField
            label="Stay allowed (days)"
            min={1}
            value={product.stayDays}
            onValueChange={(stayDays) => update({ stayDays })}
          />
          <NumberField
            label="Visa valid for (days)"
            min={1}
            value={product.validityDays ?? 60}
            onValueChange={(validityDays) => update({ validityDays })}
          />
        </FormGrid>
      </FormSection>
      <FormSection title="Processing" icon="clock">
        <FormGrid columns={2}>
          <NumberField
            label="Standard processing (working days)"
            min={1}
            value={product.processingDays ?? 4}
            onValueChange={(processingDays) => update({ processingDays })}
          />
          <Switch
            label="Express available"
            checked={product.expressDays !== undefined}
            onCheckedChange={(enable) => update({ expressDays: enable ? 2 : undefined })}
          />
          {product.expressDays !== undefined && (
            <NumberField
              label="Express processing (working days)"
              min={1}
              value={product.expressDays}
              onValueChange={(expressDays) => update({ expressDays })}
            />
          )}
        </FormGrid>
      </FormSection>
      <FormSection title="Who can apply" icon="globe">
        <FormGrid columns={2}>
          <MultiSelect
            label="Eligible passports"
            value={product.nationalities ?? []}
            options={selectOptions([...new Set([...countries, ...(product.nationalities ?? [])])])}
            onValueChange={(nationalities) => update({ nationalities })}
          />
          <MultiSelect
            label="Apply from"
            value={product.applicationCountries ?? []}
            options={selectOptions([...new Set([...countries, ...(product.applicationCountries ?? [])])])}
            onValueChange={(applicationCountries) => update({ applicationCountries })}
          />
        </FormGrid>
      </FormSection>
      <FormSection
        title="Document checklist"
        icon="file-check"
        description="Shown to your team when preparing the application. Passport files are not stored here."
      >
        <RepeatRows
          rows={documents}
          valueName={(item) => item.name}
          label="requirement"
          create={() => ({ id: newId(), name: "" })}
          onChange={(rows) => {
            setDocuments(rows);
            onChange({
              ...value,
              documentChecklist: rows.map((row) => row.name).filter((name) => name.trim()),
            });
          }}
          render={(item, updateItem, index) => (
            <TextField
              label={"Requirement " + (index + 1)}
              value={item.name}
              onValueChange={(name) => updateItem({ ...item, name })}
            />
          )}
        />
      </FormSection>
    </>
  );
}
