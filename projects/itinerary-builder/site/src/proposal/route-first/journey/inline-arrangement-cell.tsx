import { createContext, useContext, useId, useState, type FormEvent, type ReactNode } from "react";
import { Icon, IconButton, type IconName } from "@paryatech/ui";
import type { Service, ServiceVehicleGroup } from "../../model";
import { findItineraryStay } from "../../v4q/catalogue";
import { WorksheetPicker, type WorksheetPickerSpec } from "./worksheet-picker.gap";
import { vehiclePhoto } from "./vehicle-photo";

const activeCell = createContext<{ active: string | undefined; select: (cell?: string) => void } | null>(null);

export function WorksheetEditing({ children }: { children: ReactNode }) {
  const [active, select] = useState<string>();
  return <activeCell.Provider value={{ active, select }}>{children}</activeCell.Provider>;
}

function CellAffordance({ icon = "pencil" }: { icon?: IconName }) {
  return <span className="journey-cell__affordance" aria-hidden="true"><Icon name={icon} size="xs" /></span>;
}

export function WorksheetCellButton({ label, children, onClick, serviceId }: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  serviceId?: string;
}) {
  return <button type="button" className="journey-cell__button" aria-label={label} onClick={onClick}
    data-service-id={serviceId} data-hotel-cell>
    {children}<CellAffordance />
  </button>;
}

type CellProps = {
  label: string;
  rowId: string;
  rowLabel: string;
  column: string;
  value: string;
  type?: "text" | "route";
  maxLength?: number;
  align?: "end";
  picker?: WorksheetPickerSpec;
  suggestions?: readonly string[];
  children: ReactNode;
  onSave: (value: string, fleet?: ServiceVehicleGroup[]) => string | undefined;
};

export function WorksheetCell(props: CellProps) {
  const { label, rowLabel, rowId, column, children, align, picker } = props;
  const id = useId();
  const editing = useContext(activeCell);
  const returnFocus = (nextId = rowId) => {
    editing?.select(undefined);
    requestAnimationFrame(() => {
      const control = document.querySelector<HTMLButtonElement>(
        `[data-worksheet-row="${CSS.escape(nextId)}"][data-worksheet-column="${CSS.escape(column)}"]`,
      );
      control?.focus();
    });
  };
  const open = editing?.active === id;
  const button = <button type="button" className="journey-cell__button" aria-label={`Edit ${label.toLowerCase()} for ${rowLabel}`}
      aria-describedby={`${id}-value`}
      data-picker={picker?.kind} data-align={align} data-worksheet-row={rowId} data-worksheet-column={column}
      onClick={picker ? undefined : () => editing?.select(id)}>
      <span id={`${id}-value`} className="journey-cell__value">{children}</span>
      <CellAffordance icon={picker?.kind === "calendar" ? "calendar" : picker && picker.kind !== "text" && picker.kind !== "vehicle" ? "chevron-down" : "pencil"} />
    </button>;
  if (picker) return <WorksheetPicker picker={picker} label={label} value={props.value} trigger={button} open={open}
    onOpenChange={(next) => {
      if (!next && (picker.kind === "text" || picker.kind === "vehicle")) returnFocus();
      else editing?.select(next ? id : undefined);
    }} onSave={(value, fleet) => returnFocus(props.onSave(value, fleet))} />;
  return open ? <CellEditor {...props} onClose={returnFocus} /> : button;
}

function CellEditor({ label, rowLabel, value, suggestions, type = "text", maxLength, onSave, onClose }: CellProps & {
  onClose: (nextId?: string) => void;
}) {
  const [initialFrom, initialTo = ""] = type === "route" ? value.split("→").map((part) => part.trim()) : [value];
  const [draft, setDraft] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [error, setError] = useState("");
  const id = useId();
  const changeValue = (next: string) => { setDraft(next); setError(""); };
  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const next = type === "route" ? `${draft.trim()} → ${to.trim()}` : draft;
      onClose(onSave(next));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This change could not be saved.");
    }
  }
  const fieldProps = { autoFocus: true, "aria-invalid": error ? true : undefined, "aria-describedby": error ? id : undefined,
    className: "journey-cell__input" };
  return <form className="journey-cell__form" aria-label={`Edit ${label.toLowerCase()} for ${rowLabel}`} onSubmit={submit} noValidate
    onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
    <input {...fieldProps} aria-label={type === "route" ? "Departure" : label} type="text"
      value={draft} maxLength={maxLength}
      list={suggestions ? `${id}-options` : undefined}
      onChange={(event) => changeValue(event.target.value)} />
    {type === "route" && <input className="journey-cell__input" aria-label="Arrival" value={to} maxLength={maxLength}
      onChange={(event) => setTo(event.target.value)} />}
    {type === "text" && suggestions && <datalist id={`${id}-options`}>{suggestions.map((name) => <option key={name} value={name} />)}</datalist>}
    {error && <span id={id} className="journey-cell__error" role="alert">{error}</span>}
    <div className="journey-cell__actions">
      <IconButton size="xs" icon="x" variant="ghost" label={`Cancel ${label.toLowerCase()} edit`} type="button" onClick={() => onClose()} />
      <IconButton size="xs" icon="check" variant="outline" label={`Save ${label.toLowerCase()}`} type="submit" />
    </div>
  </form>;
}

function Thumbnail({ src, icon }: { src?: string; icon: IconName }) {
  const [failed, setFailed] = useState(false);
  return <span className="journey-cell__thumbnail" aria-hidden="true">
    {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Icon name={icon} size="sm" />}
  </span>;
}

export function HotelCellMedia({ service, hotelKey }: { service: Service; hotelKey?: string }) {
  const catalogPhoto = hotelKey && !hotelKey.startsWith("ls:own:") ? findItineraryStay(service.title)?.image : undefined;
  const src = service.photo || service.image || catalogPhoto;
  return <span className="journey-cell__media"><Thumbnail key={src} src={src} icon="bed" /><span>{service.title}</span></span>;
}

export function VehicleCellMedia({ service, name, catalogue }: { service: Service; name: string; catalogue?: boolean }) {
  const fleet = service.vehicle?.fleet;
  if (fleet?.length) return <span className="journey-cell__fleet">
    {fleet.map(({ name, units }) => <span key={name} className="journey-cell__media">
      <Thumbnail src={vehiclePhoto(name, true)} icon="car" /><span>{units} × {name}</span>
    </span>)}
  </span>;
  const flight = service.type === "Flight";
  const savedPhoto = service.photo || service.image;
  const src = (service.inventoryItemId && savedPhoto) || vehiclePhoto(name, catalogue) || savedPhoto
    || (flight ? import.meta.env.BASE_URL + "proposal-media/services/aircraft.jpg" : undefined);
  return <span className="journey-cell__media"><Thumbnail key={src} src={src} icon={flight ? "plane" : "car"} /><span>{name || "—"}</span></span>;
}
