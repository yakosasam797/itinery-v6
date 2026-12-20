import { useEffect, useRef, useState } from "react";
import "./inline-day-title.css";

export function InlineDayTitle({
  title,
  dayNumber,
  disabled,
  onSave,
}: {
  title: string;
  dayNumber: number;
  disabled: boolean;
  onSave: (title: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);
  const save = () => {
    const next = draft.trim();
    if (!disabled && next !== title) onSave(next);
    setEditing(false);
  };
  const restoreFocus = () =>
    requestAnimationFrame(() => trigger.current?.focus());

  return (
    <h3 className="pk-day-title" aria-label={title || "Untitled day"}>
      {editing ? (
        <input
          ref={input}
          aria-label={`Day ${dayNumber} title`}
          value={draft}
          disabled={disabled}
          placeholder="Untitled day"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              save();
              restoreFocus();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setEditing(false);
              restoreFocus();
            }
          }}
        />
      ) : (
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          aria-label={`Edit title for day ${dayNumber}: ${title || "Untitled day"}`}
          title="Click to edit day title"
          onClick={() => {
            setDraft(title);
            setEditing(true);
          }}
        >
          {title || "Untitled day"}
        </button>
      )}
    </h3>
  );
}
