// DS-GAP: no DS component turns one "Add" control into a row of choices in place. Menu opens a floating list (more
// clicks, hides the day), and ChoiceChips are for picking values, not starting a task. This add row keeps the day
// visible: "+ Add" expands into one round icon button per kind (named in its tooltip and accessible name) (Place, Activity, Stay, Meal,
// Flight, Transport, Note) and a close button; Escape or close collapses it and returns focus to "+ Add".
// Arrow keys move along the row. Proposed DS addition: an `AddChooser` pattern (trigger + inline option row).
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Icon, IconButton, Tooltip, type IconName } from "@paryatech/ui";

export interface AddChoice<T extends string> { value: T; label: string; icon: IconName; disabled?: boolean; hint?: string }

export function AddRow<T extends string>({ label, triggerLabel = label, choices, onChoose, disabled, defaultOpen = false, showLabels = false }: {
  /** "Add to Day 2": names the open row of choices. */
  label: string;
  /** The closed trigger's text, e.g. "Add" — kept distinct from the panel's "Add to Day 2" confirm button. */
  triggerLabel?: string;
  choices: AddChoice<T>[];
  onChoose: (value: T) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  /** V4 · M: a short label under each icon (touch screens have no tooltips). */
  showLabels?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const trigger = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (open && opened.current) row.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    if (!open && opened.current) trigger.current?.focus();
  }, [open]);
  const close = () => { opened.current = true; setOpen(false); };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const buttons = [...(row.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    event.preventDefault();
  };
  if (!open) return <div className="lb-add">
    <Button ref={trigger} variant="secondary" leadingIcon="plus" disabled={disabled} data-add-trigger=""
      onClick={() => { opened.current = true; setOpen(true); }} aria-expanded={false}>{triggerLabel}</Button>
  </div>;
  return <div ref={row} className="lb-add lb-add-open" role="toolbar" aria-label={label} onKeyDown={onKeyDown}>
    <ul className="lb-add-row">
      {choices.map((choice) => <li key={choice.value}>
        <Tooltip content={choice.hint ? `${choice.label} · ${choice.hint}` : choice.label}>
          <button type="button" className="lb-add-choice" aria-label={`Add ${choice.label.toLowerCase()}`} disabled={choice.disabled}
            onClick={() => { onChoose(choice.value); close(); }}>
            <Icon name={choice.icon} size="md" />
            {showLabels && <span className="lb-add-label" aria-hidden="true">{choice.label}</span>}
          </button>
        </Tooltip>
      </li>)}
    </ul>
    <IconButton icon="x" size="md" variant="ghost" label="Close" onClick={close} />
  </div>;
}
