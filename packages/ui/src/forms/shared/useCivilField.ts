import { useEffect, useRef, useState } from "react";
import type { Ref } from "react";
import { createFormatters } from "@paryatech/format";
const fmt = createFormatters();
export function parseCivilDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, d, m, y] = match;
  const civil = `${y}-${m}-${d}`;
  const parsed = new Date(`${civil}T00:00:00Z`);
  return Number(y) > 0 && !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === civil ? civil : null;
}
const dateDraft = (civil: string) => civil ? `${civil.slice(8, 10)}/${civil.slice(5, 7)}/${civil.slice(0, 4)}` : "";
const parseTime = (text: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : null;
const seconds = (time: string) => Number(time.slice(0, 2)) * 3600 + Number(time.slice(3, 5)) * 60 + Number(time.split(":")[2] ?? 0);
/** Internal: locale-independent civil editing, while native inputs retain form semantics. */
export function useCivilField({ kind, dateDisplayFormat = "text", value, onValueChange, min, max, step, required, disabled, readOnly, ref }: { kind: "date" | "time"; dateDisplayFormat?: "text" | "numeric"; value?: string; onValueChange?: (value: string) => void; min?: string; max?: string; step?: number | string; required?: boolean; disabled?: boolean; readOnly?: boolean; ref?: Ref<HTMLInputElement> }) {
  const [internal, setInternal] = useState("");
  const current = value ?? internal;
  const parse = kind === "date" ? parseCivilDate : parseTime;
  const presentDate = (civil: string) => dateDisplayFormat === "numeric" ? dateDraft(civil) : fmt.date(civil);
  const editFormat = kind === "date" ? dateDraft : (text: string) => text;
  const [draft, setDraft] = useState(() => editFormat(current));
  const [focused, setFocused] = useState(false);
  const [revealError, setRevealError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const lastEmitted = useRef<string | null>(null);
  useEffect(() => {
    // An echo of our own civil value must not erase an incomplete editing draft.
    if (current === lastEmitted.current) { lastEmitted.current = null; return; }
    setDraft(editFormat(current));
  }, [current]); // External civil values follow the controlled API.
  const parsed = draft === "" ? "" : parse(draft);
  const scalar = (civil: string) => kind === "date" ? Date.parse(`${civil}T00:00:00Z`) / 86400000 : seconds(civil);
  const stepSize = step === "any" ? 0 : Number(step ?? (kind === "date" ? 1 : 60));
  const base = min ? scalar(min) : kind === "date" ? scalar("1970-01-01") : 0;
  let issue: string | undefined;
  if (!disabled && !readOnly) {
    if (parsed === null) issue = kind === "date" ? "Enter a valid date as dd/mm/yyyy." : "Enter a valid 24-hour time as HH:mm.";
    else if (!parsed && required) issue = kind === "date" ? "Choose a date." : "Choose a time.";
    else if (parsed && kind === "time" && min && max && min > max && parsed < min && parsed > max) issue = `Choose a time at or after ${min}, or at or before ${max}.`;
    else if (parsed && !(kind === "time" && min && max && min > max) && min && parsed < min) issue = `Choose ${kind === "date" ? `a date on or after ${presentDate(min)}` : `a time at or after ${min}`}.`;
    else if (parsed && !(kind === "time" && min && max && min > max) && max && parsed > max) issue = `Choose ${kind === "date" ? `a date on or before ${presentDate(max)}` : `a time at or before ${max}`}.`;
    else if (parsed && stepSize > 0 && (scalar(parsed) - base) % stepSize !== 0) issue = `Choose ${kind === "date" ? "a date" : "a time"} that matches the allowed interval.`;
  }

  useEffect(() => {
    inputRef.current?.setCustomValidity(issue ?? "");
    nativeRef.current?.setCustomValidity(issue ?? "");
  }, [issue]);
  const choose = (civil: string) => { lastEmitted.current = civil; setInternal(civil); setDraft(editFormat(civil)); onValueChange?.(civil); setRevealError(false); };
  return {
    current, nativeValue: parsed ?? "", nativeRef,
    shownError: revealError ? issue : undefined,
    display: focused || parsed === null ? draft : parsed && kind === "date" ? presentDate(parsed) : draft,
    setInputRef: (node: HTMLInputElement | null) => { inputRef.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; },
    focus: () => { setFocused(true); },
    blur: () => { setFocused(false); setRevealError(true); },
    change: (text: string) => { setDraft(text); const civil = text === "" ? "" : parse(text) ?? ""; lastEmitted.current = civil; setInternal(civil); onValueChange?.(civil); },
    invalid: () => { setRevealError(true); inputRef.current?.focus(); },
    choose,
  };
}
