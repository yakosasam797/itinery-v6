import { useState } from "react";
import {
  Button,
  ChoiceChips,
  FormGrid,
  FormSection,
  Popover,
  SelectField,
  TextField,
  TimeField,
} from "@paryatech/ui";
import type { MealPlan, RoomType, SupplierFor } from "../supply";
import { newId, type SupplierDetails } from "./model";
import { NumberField, RepeatRows, selectOptions } from "./supplier-fields";

export type StaySupplier = SupplierFor<"stay"> & SupplierDetails;
export const standardMeals: MealPlan[] = [
  { id: "EP", name: "Room only" },
  { id: "CP", name: "Breakfast" },
  { id: "MAP", name: "Breakfast + one meal" },
  { id: "AP", name: "All meals" },
];
export const makeRoom = (): RoomType => ({
  id: newId(),
  name: "",
  baseOccupancy: 2,
  maxOccupancy: 3,
  maxExtraBeds: 1,
});
type DescribedRoom = RoomType & { description?: string };

export function StaySupplierFields({
  value,
  onChange,
  attempt,
}: {
  value: StaySupplier;
  onChange: (value: StaySupplier) => void;
  attempt: boolean;
}) {
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [custom, setCustom] = useState(false);
  const plans = [
    ...standardMeals,
    ...value.mealPlans.filter((plan) => !standardMeals.some((standard) => standard.id === plan.id)),
  ];
  return (
    <>
      <FormSection title="Property" icon="hotel">
        <FormGrid columns={2}>
          <TextField
            label="Property name"
            required
            value={value.name}
            onValueChange={(name) => onChange({ ...value, name })}
            error={attempt && !value.name.trim() ? "Enter a property name" : undefined}
          />
          <SelectField
            label="Property type"
            value={value.propertyType ?? "Hotel"}
            options={selectOptions(["Hotel", "Resort", "Villa", "Homestay", "Houseboat", "Camp"])}
            onValueChange={(propertyType) => onChange({ ...value, propertyType })}
          />
          <SelectField
            label="Star rating"
            value={String(value.starRating ?? 0)}
            options={[
              { value: "0", label: "Unrated" },
              ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n + " star" })),
            ]}
            onValueChange={(n) => onChange({ ...value, starRating: Number(n) || undefined })}
          />
          <TextField
            label="City / area"
            value={value.location}
            onValueChange={(location) => onChange({ ...value, location, city: location })}
          />
          <TimeField
            label="Check-in time"
            value={value.checkIn ?? "14:00"}
            onValueChange={(checkIn) => onChange({ ...value, checkIn })}
          />
          <TimeField
            label="Check-out time"
            value={value.checkOut ?? "11:00"}
            onValueChange={(checkOut) => onChange({ ...value, checkOut })}
          />
        </FormGrid>
      </FormSection>
      <FormSection title="Room types" icon="bed">
        <RepeatRows<DescribedRoom>
          rows={value.roomTypes}
          valueName={(room) => room.name}
          label="room type"
          create={makeRoom}
          onChange={(roomTypes) => onChange({ ...value, roomTypes })}
          render={(room, update) => (
            <FormGrid columns={3}>
              <TextField
                label="Room name"
                required
                value={room.name}
                onValueChange={(name) => update({ ...room, name })}
                error={attempt && !room.name.trim() ? "Enter a room name" : undefined}
              />
              <TextField
                label="Description"
                optional
                value={room.description ?? ""}
                onValueChange={(description) => update({ ...room, description })}
              />
              <NumberField
                label="Base occupancy"
                min={1}
                max={20}
                value={room.baseOccupancy}
                hint="Guests included in the room price"
                onValueChange={(baseOccupancy) => update({ ...room, baseOccupancy })}
              />
              <NumberField
                label="Max guests"
                min={1}
                max={40}
                value={room.maxOccupancy}
                onValueChange={(maxOccupancy) => update({ ...room, maxOccupancy })}
                error={
                  room.maxOccupancy < room.baseOccupancy ? "Enter at least the base occupancy" : undefined
                }
              />
              <NumberField
                label="Max extra beds"
                max={20}
                value={room.maxExtraBeds}
                onValueChange={(maxExtraBeds) => update({ ...room, maxExtraBeds })}
              />
            </FormGrid>
          )}
        />
      </FormSection>
      <FormSection title="Meal plans" icon="utensils">
        <div className="vendors-stack">
          <ChoiceChips
            aria-label="Meal plans"
            options={plans.map((plan) => ({ value: plan.id, label: plan.id + " · " + plan.name }))}
            value={value.mealPlans.map((plan) => plan.id)}
            onValueChange={(selected) =>
              onChange({ ...value, mealPlans: plans.filter((plan) => selected.includes(plan.id)) })
            }
          />
          <div>
            <Popover
              title="Add custom plan"
              open={custom}
              onOpenChange={setCustom}
              trigger={<Button variant="link">Add custom plan</Button>}
              footer={
                <Button
                  variant="primary"
                  disabled={!code.trim() || !label.trim() || plans.some((plan) => plan.id === code.trim())}
                  onClick={() => {
                    onChange({
                      ...value,
                      mealPlans: [...value.mealPlans, { id: code.trim(), name: label.trim() }],
                    });
                    setCustom(false);
                    setCode("");
                    setLabel("");
                  }}
                >
                  Add plan
                </Button>
              }
            >
              <FormGrid columns={1}>
                <TextField
                  label="Code"
                  value={code}
                  onValueChange={(value) => setCode(value.toUpperCase())}
                />
                <TextField label="Label" value={label} onValueChange={setLabel} />
              </FormGrid>
            </Popover>
          </div>
        </div>
      </FormSection>
      <FormSection title="Guest ages" icon="users" description="Used to price extra guests on rate cards.">
        <FormGrid columns={2}>
          <NumberField
            label="Adults from age"
            max={21}
            value={value.adultAge ?? 12}
            onValueChange={(adultAge) => onChange({ ...value, adultAge })}
          />
          <NumberField
            label="Infants up to age"
            max={5}
            value={value.infantAge ?? 1}
            onValueChange={(infantAge) => onChange({ ...value, infantAge })}
          />
          <NumberField
            label="Children from age"
            max={20}
            value={value.childFrom ?? 6}
            onValueChange={(childFrom) => onChange({ ...value, childFrom })}
          />
          <NumberField
            label="Children up to age"
            max={20}
            value={value.childTo ?? 11}
            onValueChange={(childTo) => onChange({ ...value, childTo })}
          />
        </FormGrid>
      </FormSection>
    </>
  );
}
