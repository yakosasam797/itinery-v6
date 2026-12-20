import { useId } from "react";
import { optionCopy } from "./customer-copy";
import { money } from "./customer-itinerary";

export interface TierChoice {
  id: string;
  name: string;
  note?: string;
  recommended: boolean;
  total?: number;
}

export interface TierSwitcherProps {
  options: TierChoice[];
  selectedId: string;
  onSelect: (id: string) => void;
  locked?: boolean;
  showNote?: boolean;
  /** V4 · C cover: each card carries its own "Our pick" badge and note instead of one note under the list. */
  detailed?: boolean;
  compact?: boolean;
  label?: string;
}

const cardNote = (note?: string) => note?.trim().replace(/^(?:our pick\b(?:\s+for\b|\s*[:·–—-])?\s*)+/i, "");

export function TierSwitcher({ options, selectedId, onSelect, locked, showNote = true, detailed = false, compact = false, label }: TierSwitcherProps) {
  const name = useId();
  if (options.length < 2) return null;
  const selected = options.find((option) => option.id === selectedId);
  const selectedNote = selected?.note?.trim().replace(/^(?:our pick\b(?:\s+for\b|\s*[:·–—-])?\s*)+/i, "");
  const note = [selected?.recommended && optionCopy.recommended, selectedNote].filter(Boolean).join(" · ");
  const stack = options.length > 2 || options.some((option) => option.name.length > 12);
  return <div className="cx-option-picker cx-screen" data-detailed={detailed || undefined} data-compact={compact || undefined}>
    <span className="cx-option-label" id={name}>{locked && selected ? optionCopy.accepted(selected.name) : label ?? (compact ? "Trip options" : optionCopy.choose)}</span>
    <div className="cx-option-list" role="radiogroup" aria-labelledby={name} data-stack={stack || undefined} data-four={options.length === 4 || undefined}>
      {options.map((option) => <label key={option.id} className="cx-option" data-selected={option.id === selectedId || undefined}>
        {/* paryatech-ignore-next-line no-native-control -- Native radios provide keyboard selection in the agency-branded customer document. */}
        <input className="cx-visually-hidden" type="radio" name={name} value={option.id}
          checked={option.id === selectedId} disabled={locked && option.id !== selectedId}
          onChange={() => onSelect(option.id)} />
        <span className="cx-option-dot" aria-hidden="true" />
        <span className="cx-option-name">{option.name}{(detailed || compact) && option.recommended && <span className="cx-option-badge">{optionCopy.recommended}</span>}</span>
        <span className="cx-option-money">{option.total === undefined ? compact ? "Price pending" : optionCopy.pending : <data value={option.total}>{money(option.total)}</data>}</span>
        {detailed && cardNote(option.note) && <span className="cx-option-detail">{cardNote(option.note)}</span>}
      </label>)}
    </div>
    {showNote && !detailed && note && <p className="cx-option-note">{note}</p>}
  </div>;
}
