// DS-GAP: SelectField has text and icon options but no vehicle thumbnails.
import { useId, useState } from "react";
import { Button, Field, Icon, Popover, type SelectOption } from "@paryatech/ui";
import { vehiclePhoto } from "../journey/vehicle-photo";

export function VehiclePhotoField({ label, options, value, onValueChange, photoBase, optional, controlRef }: {
  label: string;
  options: SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  photoBase: string;
  optional?: boolean;
  controlRef: (control: HTMLButtonElement | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const buttonLabel = selected?.label ?? "Select a vehicle";
  return <Field label={label} htmlFor={id} optional={optional}>
    <Popover width="sm" align="start" aria-label={label} open={open} onOpenChange={setOpen}
      trigger={<Button id={id} ref={controlRef} size="input" trailingIcon="chevron-down" fullWidth
        className="proposal-vehicle-photo-trigger" aria-label={`${label}, ${buttonLabel}`}>
        {buttonLabel}
      </Button>}>
      <div className="proposal-vehicle-photo-options">
        {options.map((option) => {
          const isSelected = option.value === value;
          const inPlan = option.disabled && !isSelected;
          const photo = vehiclePhoto(option.label, true, photoBase);
          return <Button key={option.value} variant="ghost" className="proposal-vehicle-photo-option" fullWidth
            aria-pressed={isSelected} disabled={inPlan} onClick={() => { setOpen(false); onValueChange(option.value); }}>
            <span className="proposal-vehicle-photo-row">
              <span className="proposal-vehicle-photo-thumb" aria-hidden="true">
                {photo ? <img src={photo} alt="" /> : <Icon name="car" size="sm" />}
              </span>
              <span className="proposal-vehicle-photo-label">
                <span>{option.label}</span>
                <small>{option.description}{inPlan && " · In plan"}</small>
              </span>
              {isSelected && <Icon name="check" size="sm" />}
            </span>
          </Button>;
        })}
      </div>
    </Popover>
  </Field>;
}
