// DS-GAP: worksheet cells need direct-open value editors without resizing table rows.
import { cloneElement, useEffect, useRef, useState, type ComponentProps, type ReactElement } from "react";
import { Button, FormGrid, MiniCalendar, Modal, Popover, QuantityField, RadioGroup, TextArea, TextField } from "@paryatech/ui";
import type { Service, ServiceVehicleGroup } from "../../model";
import { WorksheetVehiclePicker } from "./vehicle-picker.gap";

export type WorksheetPickerSpec =
  | { kind: "calendar"; min?: string; max?: string; clearLabel?: string }
  | { kind: "choices"; options: { value: string; label: string; description?: string }[]; custom?: boolean }
  | { kind: "quantity"; max: number }
  | { kind: "text"; maxLength: number; layout?: "paragraph" | "endpoints"; optional?: boolean }
  | { kind: "vehicle"; service: Service; fleet: ServiceVehicleGroup[] };

function textParts(picker: WorksheetPickerSpec, value: string) {
  return picker.kind === "text" && picker.layout === "endpoints" ? value.split("→").map((part) => part.trim()) : [value];
}

export function WorksheetPicker({ picker, label, value, trigger, open, onOpenChange, onSave }: {
  picker: WorksheetPickerSpec;
  label: string;
  value: string;
  trigger: ReactElement<ComponentProps<"button">>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (value: string, fleet?: ServiceVehicleGroup[]) => void;
}) {
  const [initial, initialArrival = ""] = textParts(picker, value);
  const [draft, setDraft] = useState(initial);
  const [arrival, setArrival] = useState(initialArrival);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState("");
  const choices = useRef<HTMLDivElement>(null);
  const choice = picker.kind === "choices" ? picker : undefined;
  const showManual = choice?.custom && (manual || choice.options.length === 0);
  useEffect(() => {
    if (!open || picker.kind !== "choices" || showManual) return;
    const frame = requestAnimationFrame(() => {
      const selected = choices.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
      (selected ?? choices.current?.querySelector<HTMLElement>('[role="radio"]'))?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, picker.kind, showManual]);
  const changeValue = (next: string) => { setDraft(next); setError(""); };
  const save = (next: string, fleet?: ServiceVehicleGroup[]) => {
    try { onSave(next, fleet); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "This change could not be saved."); }
  };
  const changeOpen = (next: boolean) => {
    if (next) {
      setDraft(initial);
      setArrival(initialArrival);
      setManual(false);
      setError("");
    }
    onOpenChange(next);
  };

  const feedback = error && <p className="journey-cell__error" role="alert">{error}</p>;
  if (picker.kind === "calendar") return <Popover title={label} width="sm" trigger={trigger} open={open} onOpenChange={changeOpen}>
    <div className="journey-cell__picker">
      <MiniCalendar aria-label={`Choose ${label.toLowerCase()}`} value={value || null} min={picker.min} max={picker.max}
        autoFocus onValueChange={save} />
      {picker.clearLabel && value && <div className="journey-cell__picker-tool">
        <Button size="sm" variant="ghost" onClick={() => save("")}>{picker.clearLabel}</Button>
      </div>}
      {feedback}
    </div>
  </Popover>;

  if (picker.kind === "quantity") return <Popover aria-label={label} width="sm" trigger={trigger} open={open} onOpenChange={changeOpen}>
    <form className="journey-cell__picker" onSubmit={(event) => { event.preventDefault(); save(draft || "1"); }}>
      <QuantityField className="journey-cell__quantity" layout="inline" label={label} autoFocus min={1} max={picker.max}
        unit={{ one: label.toLowerCase().replace(/s$/, ""), other: label.toLowerCase() }}
        value={Number(draft) || 1} onValueChange={(next) => changeValue(String(next))} />
      {feedback}
      <div className="journey-cell__picker-actions">
        <Button size="sm" variant="secondary" type="button" onClick={() => changeOpen(false)}>Cancel</Button>
        <Button size="sm" variant="primary" type="submit">Apply</Button>
      </div>
    </form>
  </Popover>;

  if (picker.kind === "vehicle") return <>
    {cloneElement(trigger, { "aria-haspopup": "dialog", "aria-expanded": open, onClick: () => changeOpen(true) })}
    {open && <WorksheetVehiclePicker fleet={picker.fleet} service={picker.service} error={error}
      onSave={(fleet) => save(value, fleet)} onClose={() => changeOpen(false)} />}
  </>;

  if (picker.kind === "text") {
    const splitRoute = picker.layout === "endpoints";
    const canSave = Boolean(picker.optional || draft.trim() && (!splitRoute || arrival.trim()));
    return <>
      {cloneElement(trigger, { "aria-haspopup": "dialog", "aria-expanded": open, onClick: () => changeOpen(true) })}
      <Modal open={open} size="sm" title={`Edit ${label.toLowerCase()}`} onOpenChange={changeOpen}
        onSubmit={() => { if (canSave) save(splitRoute ? `${draft.trim()} → ${arrival.trim()}` : draft.replace(/\s*\n\s*/g, " ")); }}
        footer={<>
          <Button variant="secondary" type="button" onClick={() => changeOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={!canSave}>Apply</Button>
        </>}>
        <FormGrid columns={1}>
          {picker.layout === "paragraph" ? <TextArea label={label} value={draft} maxLength={picker.maxLength} autoFocus
            required rows={2} onValueChange={changeValue} />
            : <TextField label={splitRoute ? "Departure" : label} value={draft} maxLength={picker.maxLength} autoFocus
              required={!picker.optional} onValueChange={changeValue} />}
          {splitRoute && <TextField label="Arrival" value={arrival} maxLength={picker.maxLength} required
            onValueChange={(next) => { setArrival(next); setError(""); }} />}
        </FormGrid>
        {feedback}
      </Modal>
    </>;
  }

  const canSave = Boolean(draft.trim() && (showManual || picker.options.some(({ value: option }) => option === draft)));
  return <>
    {cloneElement(trigger, { "aria-haspopup": "dialog", "aria-expanded": open, onClick: () => changeOpen(true) })}
    <Modal open={open} size="sm" title={label} onOpenChange={changeOpen}
      description={picker.custom ? "Choose one category for all rooms in this stay." : "Choose which meals are included in this stay."}
      onSubmit={() => { if (canSave) save(draft); }} footer={<>
        <Button variant="secondary" type="button" onClick={() => changeOpen(false)}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={!canSave}>Apply</Button>
      </>}>
      <div ref={choices} className="journey-cell__choice-body">
        {showManual ? <TextField label="Category name" value={draft} maxLength={60} autoFocus onValueChange={changeValue} />
          : <RadioGroup aria-label={`${label} options`} value={draft} options={picker.options} onValueChange={changeValue} />}
        {picker.custom && picker.options.length > 0 && <div className="journey-cell__picker-tool">
          <Button size="sm" variant="ghost" leadingIcon={manual ? "list" : "plus"} type="button"
            onClick={() => { setManual(!manual); changeValue(manual ? value : ""); }}>
            {manual ? "Show room categories" : "Enter a custom category"}
          </Button>
        </div>}
        {feedback}
      </div>
    </Modal>
  </>;
}
