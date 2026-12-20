/**
 * V4 · M in-place editors, copied from L's day editor so L stays as reviewed: the day title (click to edit), the
 * weather chip with its one-line editor, and the small time / text fields a place's line turns into.
 * Class names reuse L's styles (`l-builder.css`); M only re-scales them in `m-builder.css`.
 */
import { useEffect, useRef, useState } from "react";
import { Button, Icon, IconButton, SelectField, TextField, TimeField } from "@paryatech/ui";
import { dateAt, type PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { forecastConditionWords, weatherConditions, weatherFor, type WeatherCondition, type WeatherOverride } from "../../weather/weather-normals";
import { WeatherIcon } from "../../weather/weather-icon";

export const conditionWords: Record<WeatherCondition, string> = {
  sunny: "mostly sunny", "partly-cloudy": "sun and some cloud", cloudy: "often cloudy", "light-showers": "light showers likely",
  rainy: "rain most days", storms: "afternoon storms likely", hazy: "hazy and warm", cold: "cold, dry days", snow: "snow possible",
};

/** The day's title as the customer reads it; click it to edit in place (Enter saves, Escape cancels). */
export function InlineTitle({ value, placeholder, disabled, onSave, id }: { value: string; placeholder: string; disabled: boolean; onSave: (value: string) => void; id?: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const button = useRef<HTMLButtonElement>(null);
  const done = (save: boolean) => {
    setEditing(false);
    if (save && text.trim() !== value) onSave(text.trim());
    requestAnimationFrame(() => button.current?.focus());
  };
  if (editing) return <div className="lb-title-edit mt-title-edit">
    <TextField label={<span className="lb-sr">Day title</span>} value={text} autoFocus maxLength={90} placeholder={placeholder}
      onValueChange={setText} onBlur={() => done(true)}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); done(true); } if (event.key === "Escape") { event.preventDefault(); setText(value); done(false); } }} />
  </div>;
  return <div className="lb-title mt-title" id={id}>
    <button ref={button} type="button" className="lb-title-button" disabled={disabled}
      aria-label={`Day title: ${value || "not set"}. Edit`} onClick={() => { setText(value); setEditing(true); }}>
      <span className="lb-title-text" data-empty={!value || undefined}>{value || placeholder}</span>
      <Icon name="pencil" size="sm" />
    </button>
  </div>;
}

/** One line of a place, edited in place: Enter or leaving the field saves, Escape puts it back. */
export function LineEdit({ value, label, placeholder, maxLength, onSave, onCancel }: {
  value: string; label: string; placeholder: string; maxLength: number; onSave: (value: string) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(value);
  const done = useRef(false);
  const end = (save: boolean) => { if (done.current) return; done.current = true; if (save) onSave(text); else onCancel(); };
  return <TextField className="lb-place-input" size="sm" label={<span className="lb-sr">{label}</span>} value={text} autoFocus
    maxLength={maxLength} placeholder={placeholder} onValueChange={setText} onBlur={() => end(true)}
    onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); end(true); }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); end(false); }
    }} />;
}

/** The time, edited in place with the DS time field; its picker stays part of the edit. */
export function TimeEdit({ value, label, onSave, onCancel }: { value: string; label: string; onSave: (value: string) => void; onCancel: () => void }) {
  const [time, setTime] = useState(value);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const end = (save: boolean) => { if (done.current) return; done.current = true; if (save) onSave(time); else onCancel(); };
  useEffect(() => { box.current?.querySelector<HTMLInputElement>("input")?.focus(); }, []);
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (box.current?.contains(target) || target?.closest?.("[data-radix-popper-content-wrapper]")) return;
      end(true);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  });
  return <div ref={box} className="mt-time-edit"
    onKeyDown={(event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); end(true); }
      if (event.key === "Escape" && event.target instanceof HTMLInputElement) { event.preventDefault(); event.stopPropagation(); end(false); }
    }}
    onBlur={(event) => {
      const next = event.relatedTarget as Element | null;
      if (next && (box.current?.contains(next) || next.closest("[data-radix-popper-content-wrapper]"))) return;
      if (next) end(true);
    }}>
    <TimeField label={<span className="lb-sr">{label}</span>} value={time} onValueChange={setTime} />
  </div>;
}

/**
 * The weather the customer sees, worked out from the place and month, as a chip. Staff correct it in place: the chip
 * opens a one-line editor (high, low, sky) with Save, Cancel and "Use the typical weather". `onEditing` lets the day
 * move the editor out from over the photo.
 */
export function WeatherControl({ p, day, index, disabled, onDay, editing, onEditing }: {
  p: OperationalProposal; day: PlannerDay; index: number; disabled: boolean; onDay: (day: PlannerDay, event: string) => void;
  editing: boolean; onEditing: (editing: boolean) => void;
}) {
  const date = dateAt(p.start, index);
  const auto = date ? weatherFor(day.location, date) : undefined;
  const weather = date ? weatherFor(day.location, date, day.weatherOverride) : undefined;
  const chip = useRef<HTMLButtonElement>(null);
  const edited = Boolean(day.weatherOverride && !day.weatherOverride.forecast && Object.keys(day.weatherOverride).length);
  if (!date || !weather) return null;
  const close = (override?: WeatherOverride | null) => {
    if (override !== undefined) onDay({ ...day, weatherOverride: override ?? undefined },
      override ? `Edited the weather on Day ${index + 1}` : `Reset the weather on Day ${index + 1}`);
    onEditing(false);
    requestAnimationFrame(() => document.getElementById(`mt-weather-${day.id}`)?.focus());
  };
  if (editing) return <WeatherEditor auto={auto ?? weather} current={day.weatherOverride ?? {}} edited={edited}
    onSave={(override) => close(Object.keys(override).length ? override : null)} onReset={() => close(null)} onCancel={() => close()} />;
  const words = `${weather.highC}° / ${weather.lowC}° · ${(weather.forecastDate ? forecastConditionWords : conditionWords)[weather.condition]}`;
  return <button ref={chip} id={`mt-weather-${day.id}`} type="button" className="lb-weather-chip mt-weather-chip" disabled={disabled} onClick={() => onEditing(true)}
    aria-label={`Weather: ${weather.forecastDate ? "forecast" : "typically"} ${words}${edited ? ", edited" : ""}. Edit`}>
    <WeatherIcon condition={weather.condition} />
    <span>{weather.forecastDate && "Forecast · "}{words}</span>
    <Icon name="pencil" size="xs" />
  </button>;
}

function WeatherEditor({ auto, current, edited, onSave, onReset, onCancel }: {
  auto: { highC: number; lowC: number; condition: WeatherCondition }; current: WeatherOverride; edited: boolean;
  onSave: (override: WeatherOverride) => void; onReset: () => void; onCancel: () => void;
}) {
  const [high, setHigh] = useState(String(current.highC ?? auto.highC));
  const [low, setLow] = useState(String(current.lowC ?? auto.lowC));
  const [sky, setSky] = useState<WeatherCondition>(current.condition ?? auto.condition);
  const [tried, setTried] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLInputElement>("input")?.focus(); }, []);
  const number = (value: string) => /^-?\d{1,2}$/.test(value.trim()) ? Number(value) : null;
  const highC = number(high);
  const lowC = number(low);
  const errors = {
    high: highC === null ? "Enter a number, e.g. 26" : lowC !== null && lowC > highC ? "High is below low" : undefined,
    low: lowC === null ? "Enter a number, e.g. 11" : undefined,
  };
  const save = () => {
    if (errors.high || errors.low) { setTried(true); return; }
    onSave({
      ...(highC !== auto.highC && { highC: highC! }), ...(lowC !== auto.lowC && { lowC: lowC! }),
      ...(sky !== auto.condition && { condition: sky }),
    });
  };
  return <div ref={box} className="lb-weather-edit mt-weather-edit" role="group" aria-label="Weather"
    onKeyDown={(event) => {
      if (event.key === "Escape" && !(event.target as Element).closest("[aria-expanded='true']")) { event.preventDefault(); event.stopPropagation(); onCancel(); }
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); save(); }
    }}>
    <TextField className="lb-weather-num" label={<span className="lb-sr">High °C</span>} prefix="High" suffix="°" inputMode="numeric" value={high}
      error={tried ? errors.high : undefined} maxLength={3} onValueChange={setHigh} />
    <TextField className="lb-weather-num" label={<span className="lb-sr">Low °C</span>} prefix="Low" suffix="°" inputMode="numeric" value={low}
      error={tried ? errors.low : undefined} maxLength={3} onValueChange={setLow} />
    <div className="lb-weather-sky">
      <SelectField label={<span className="lb-sr">Sky</span>} value={sky} options={weatherConditions.map((value) => ({ value, label: conditionWords[value] }))}
        onValueChange={(value) => setSky(value as WeatherCondition)} />
    </div>
    <span className="lb-weather-actions">
      {edited && <IconButton size="sm" variant="ghost" icon="rotate-ccw" label="Use the typical weather" onClick={onReset} />}
      <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      <Button size="sm" variant="primary" onClick={save}>Save</Button>
    </span>
  </div>;
}
