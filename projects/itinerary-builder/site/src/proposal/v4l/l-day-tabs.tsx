/**
 * V4 · L day editors, one per category tab. Each edits one kind of thing on the selected day:
 * Itinerary = the day's story (title, weather, intro) and its places to go, in time order; Stay = tonight's hotel
 * with Booked yes / no; Flights, Transport, Activities, Meals = that kind's items; Notes = a customer note and a
 * team note. Everything saves as you type (debounced) and the customer view follows.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, Combobox, Icon, IconButton, Menu, SelectField, StatusChip, Tag, TextArea, TextField, TimeField, type IconName, type MenuItem,
} from "@paryatech/ui";
import { dateAt, type PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { dayDateLabel } from "../v4-itinerary";
import { staysByNight } from "../v4j/j-model";
import { weatherConditions, weatherFor, type WeatherCondition, type WeatherOverride } from "../../weather/weather-normals";
import { WeatherIcon } from "../../weather/weather-icon";
import {
  customerNoteOf, editPlace, hasRegion, moveLine, transportOrder, placeLines, removePlace, setBooking, setCustomerNote, tabOfService, type LTab,
} from "./l-day-model";
import { StayRow } from "./l-stay-card";
import { AddRow, type AddChoice } from "./l-add-row.gap";
import { applyRegion, lRegions, regionByName } from "./regions";
import type { PanelKind } from "./l-add-panel";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
const conditionWords: Record<WeatherCondition, string> = {
  sunny: "mostly sunny", "partly-cloudy": "sun and some cloud", cloudy: "often cloudy", "light-showers": "light showers likely",
  rainy: "rain most days", storms: "afternoon storms likely", hazy: "hazy and warm", cold: "cold, dry days", snow: "snow possible",
};

/** A text field that keeps its own value while typing and saves after a pause (and on blur). */
function useDraftText(value: string, save: (value: string) => void, delay = 500) {
  const [text, setText] = useState(value);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => { if (!pending.current) setText(value); }, [value]);
  useEffect(() => () => { if (pending.current) saveRef.current(textRef.current); clearTimeout(timer.current); }, []);
  const textRef = useRef(text);
  textRef.current = text;
  const change = (next: string) => {
    setText(next);
    pending.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { pending.current = false; saveRef.current(next); }, delay);
  };
  const flush = () => { if (!pending.current) return; clearTimeout(timer.current); pending.current = false; saveRef.current(textRef.current); };
  return { text, change, flush };
}

export interface DayTabProps {
  p: OperationalProposal;
  /** The proposal as the selected option sees it. */
  view: OperationalProposal;
  day: PlannerDay;
  index: number;
  disabled: boolean;
  onDay: (day: PlannerDay, event: string) => void;
  onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
  onOpenPanel: (kind: PanelKind | "region") => void;
  onSelectDay: (dayId: string) => void;
  onTab: (tab: LTab) => void;
  dayMenu: MenuItem[];
  optionName?: string;
}

/** Day N · Sat 6 Feb · Jaipur, with previous / next and the day's menu. Same on every tab. */
export function DayHeader({ p, day, index, onSelectDay, dayMenu, disabled, children }: Pick<DayTabProps, "p" | "day" | "index" | "onSelectDay" | "dayMenu" | "disabled"> & { children?: ReactNode }) {
  const date = dateAt(p.start, index);
  return <header className="lb-day-head">
    <div className="lb-day-id">
      <span className="lb-day-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      <div>
        <h2 id="lb-day-heading" className="lb-day-meta"><span className="lb-sr">Day {index + 1}, </span><span className="lb-day-date">{dayDateLabel(date ?? "", " ")}</span></h2>
        {children}
      </div>
    </div>
    <div className="lb-day-tools">
      <IconButton icon="chevron-up" size="sm" variant="ghost" label="Previous day" disabled={index === 0} onClick={() => onSelectDay(p.days[index - 1].id)} />
      <IconButton icon="chevron-down" size="sm" variant="ghost" label="Next day" disabled={index === p.days.length - 1} onClick={() => onSelectDay(p.days[index + 1].id)} />
      <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`Actions for day ${index + 1}`} disabled={disabled} />} items={dayMenu} />
    </div>
  </header>;
}

const addChoices: AddChoice<PanelKind | "note">[] = [
  // Fix pass 2: one-word names on hover (the icon carries the rest).
  { value: "place", label: "Place", icon: "map-pin" },
  { value: "activity", label: "Activity", icon: "compass" },
  { value: "stay", label: "Stay", icon: "bed" },
  { value: "meal", label: "Meal", icon: "utensils" },
  { value: "flight", label: "Flight", icon: "plane" },
  { value: "transport", label: "Transport", icon: "car" },
  { value: "note", label: "Note", icon: "notes" },
];

/**
 * Round 3: one Region field. Empty, it reads "Search a city or region"; picked, it shows the region's photo and name.
 * Either way it opens the region search (photo cards) in the side panel.
 */
function RegionField({ day, disabled, onOpen, weather }: { day: PlannerDay; disabled: boolean; onOpen: () => void; weather?: ReactNode }) {
  const region = regionByName(day.location);
  const place = day.location.trim();
  const photo = region?.image ?? (day.image || undefined);
  // Round 4: the region card carries its weather; before a region is picked there is no weather at all.
  return <div className="lb-region">
    <span className="lb-label" id="lb-region-label">Region</span>
    <div className="lb-region-card" data-empty={!place || undefined}>
      <button type="button" className="lb-region-field" data-region-trigger="" disabled={disabled}
        aria-labelledby="lb-region-label lb-region-value" onClick={onOpen}>
        <span className="lb-region-photo" aria-hidden="true">{photo ? <img src={photo} alt="" /> : <Icon name="search" size="sm" />}</span>
        <span className="lb-region-value" id="lb-region-value">{place || "Search a city or region"}</span>
        {region && <span className="lb-region-area">{region.area}</span>}
      </button>
      {place && weather}
    </div>
  </div>;
}

/** The day's title as the customer reads it; click it to edit in place (Enter saves, Escape cancels). */
function InlineTitle({ value, placeholder, disabled, onSave }: { value: string; placeholder: string; disabled: boolean; onSave: (value: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const button = useRef<HTMLButtonElement>(null);
  const done = (save: boolean) => {
    setEditing(false);
    if (save && text.trim() !== value) onSave(text.trim());
    requestAnimationFrame(() => button.current?.focus());
  };
  // Fix pass 2: no "Day title" label over the heading — the heading is the control; the field keeps an accessible name.
  if (editing) return <div className="lb-title-edit">
    <TextField label={<span className="lb-sr">Day title</span>} value={text} autoFocus maxLength={90} placeholder={placeholder}
      onValueChange={setText} onBlur={() => done(true)}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); done(true); } if (event.key === "Escape") { event.preventDefault(); setText(value); done(false); } }} />
  </div>;
  return <div className="lb-title">
    <button ref={button} type="button" className="lb-title-button" disabled={disabled}
      aria-label={`Day title: ${value || "not set"}. Edit`} onClick={() => { setText(value); setEditing(true); }}>
      <span className="lb-title-text" data-empty={!value || undefined}>{value || placeholder}</span>
      <Icon name="pencil" size="sm" />
    </button>
  </div>;
}

/**
 * The day's short description as the customer reads it: plain text at rest, the DS TextArea while editing
 * (click or Enter; leaving the field or Enter saves, Shift+Enter breaks the line, Escape puts it back).
 * DS-GAP: TextArea has no borderless / auto-height variant, and restyling `.pt-control` is not allowed, so the box
 * appears only while editing. Proposed DS addition: `TextArea variant="inline"` (no border until focus, grows with
 * its text).
 */
export function InlineDescription({ value, placeholder, disabled, onSave, name = "Short description", maxLength = 400 }: {
  value: string; placeholder: string; disabled: boolean; onSave: (value: string) => void; name?: string; maxLength?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const button = useRef<HTMLButtonElement>(null);
  const ended = useRef(false);
  const done = (save: boolean) => {
    if (ended.current) return;
    ended.current = true;
    setEditing(false);
    if (save && text.trim() !== value) onSave(text.trim());
    requestAnimationFrame(() => button.current?.focus());
  };
  if (editing) return <div className="lb-intro-edit">
    <TextArea label={<span className="lb-sr">{name}</span>} rows={Math.min(8, Math.max(2, text.split("\n").length, Math.ceil(text.length / 70)))} value={text}
      autoFocus maxLength={maxLength} placeholder={placeholder} onValueChange={setText} onBlur={() => done(true)}
      onFocus={(event) => { const end = event.currentTarget.value.length; event.currentTarget.setSelectionRange(end, end); }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); done(true); }
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setText(value); done(false); }
      }} />
  </div>;
  return <button ref={button} type="button" className="lb-intro-button" disabled={disabled} data-empty={!value || undefined}
    aria-label={value ? `${name}: ${value}. Edit` : `Add ${name.toLowerCase()}`}
    onClick={() => { ended.current = false; setText(value); setEditing(true); }}>
    <span className="lb-intro-text">{value || placeholder}</span>
    <Icon name="pencil" size="sm" />
  </button>;
}

/** Itinerary tab: the day's story and its places to go. */
export function ItineraryDay(props: DayTabProps) {
  const { p, day, index, disabled, onDay } = props;
  const place = day.location.trim();
  const lines = placeLines(day);
  const lastDay = index === p.days.length - 1;
  return <article className="lb-day" aria-labelledby="lb-day-heading" data-day-id={day.id}>
    <DayHeader {...props} />
    <section className="lb-story" aria-label="The day">
      <InlineTitle value={day.title ?? ""} placeholder="Name this day" disabled={disabled}
        onSave={(value) => onDay({ ...day, title: value }, `Renamed Day ${index + 1}`)} />
      <RegionField day={day} disabled={disabled} onOpen={() => props.onOpenPanel("region")}
        weather={<WeatherControl p={p} day={day} index={index} disabled={disabled} onDay={onDay} />} />
      {place && <InlineDescription value={day.description ?? ""} placeholder="Add a short description" disabled={disabled}
        onSave={(value) => onDay({ ...day, description: value }, `Edited Day ${index + 1}`)} />}
    </section>

    {/* Round 4: no empty "Places to go" block; the add row's place icon adds the first one. */}
    {lines.length > 0 && <section className="lb-group" aria-labelledby="lb-places-title">
      <div className="lb-group-head"><h3 id="lb-places-title">Places to go</h3></div>
      <ol className="lb-places" aria-label="Places to go">
        {lines.map((line, n) => <PlaceRow key={line.id} day={day} lineId={line.id} n={n} count={lines.length} disabled={disabled} onDay={onDay} index={index} />)}
      </ol>
    </section>}

    {hasRegion(day) && <AddRow label={`Add to Day ${index + 1}`} triggerLabel="Add" disabled={disabled}
      choices={addChoices.map((choice) => choice.value === "stay" && lastDay ? { ...choice, disabled: true, hint: "Not on the last day" } : choice)}
      onChoose={(value) => value === "note" ? props.onTab("notes") : props.onOpenPanel(value)} />}
  </article>;
}

const tabLabel: Record<LTab, string> = { itinerary: "Day plan", stay: "Stay", flights: "Flights", transport: "Transport", activities: "Activities", meals: "Meals", notes: "Notes" };
function summariseOthers(services: Service[]) {
  const count = (tab: LTab, one: string, many: string) => { const n = services.filter((s) => tabOfService(s) === tab).length; return n ? `${n} ${n === 1 ? one : many}` : ""; };
  return [count("activities", "activity", "activities"), count("meals", "meal", "meals"), count("transport", "transfer", "transfers"), count("flights", "flight", "flights")].filter(Boolean).join(", ");
}

type PlaceField = "time" | "title" | "description";

/** One line of a place, edited in place: Enter or leaving the field saves, Escape puts it back. */
function LineEdit({ field, value, label, placeholder, maxLength, onSave, onCancel }: {
  field: PlaceField; value: string; label: string; placeholder: string; maxLength: number; onSave: (value: string) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(value);
  const done = useRef(false);
  const end = (save: boolean) => { if (done.current) return; done.current = true; if (save) onSave(text); else onCancel(); };
  return <TextField className="lb-place-input" data-field={field} size="sm" label={<span className="lb-sr">{label}</span>} value={text} autoFocus
    maxLength={maxLength} placeholder={placeholder} onValueChange={setText} onBlur={() => end(true)}
    onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); end(true); }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); end(false); }
    }} />;
}

/** The time, edited in place with the DS time field; its picker stays part of the edit. */
function TimeEdit({ value, label, onSave, onCancel }: { value: string; label: string; onSave: (value: string) => void; onCancel: () => void }) {
  const [time, setTime] = useState(value);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const end = (save: boolean) => { if (done.current) return; done.current = true; if (save) onSave(time); else onCancel(); };
  useEffect(() => { box.current?.querySelector<HTMLInputElement>("input")?.focus(); }, []);
  // Leaving the field (not into its own picker) saves.
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (box.current?.contains(target) || target?.closest?.("[data-radix-popper-content-wrapper]")) return;
      end(true);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  });
  return <div ref={box} className="lb-place-time-edit"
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

function PlaceRow({ day, lineId, n, count, disabled, onDay, index }: { day: PlannerDay; lineId: string; n: number; count: number; disabled: boolean; index: number; onDay: DayTabProps["onDay"] }) {
  const line = day.plan!.find(({ id }) => id === lineId)!;
  const event = `Edited Day ${index + 1}`;
  const [editing, setEditing] = useState<PlaceField | null>(null);
  const row = useRef<HTMLLIElement>(null);
  const name = line.title || `Place ${n + 1}`;
  const focusField = (field: PlaceField) => requestAnimationFrame(() => row.current?.querySelector<HTMLElement>(`[data-edit="${field}"]`)?.focus());
  const finish = (field: PlaceField, value?: string) => {
    setEditing(null);
    if (value !== undefined && value.trim() !== line[field]) onDay(editPlace(day, lineId, { [field]: value.trim() }), event);
    focusField(field);
  };
  // After a move the row keeps focus on its menu; after a remove, focus goes to the next place (or the one before).
  const move = (by: -1 | 1) => onDay(moveLine(day, lineId, by), event);
  const remove = () => {
    const plan = placeLines(day);
    const neighbour = plan[n + 1] ?? plan[n - 1];
    onDay(removePlace(day, lineId), `Removed ${line.title || "a place"} from Day ${index + 1}`);
    window.setTimeout(() => (neighbour
      ? document.querySelector<HTMLElement>(`#lb-line-${CSS.escape(neighbour.id)} [data-edit="title"]`)
      : document.querySelector<HTMLElement>(".lb-add > button"))?.focus(), 60);
  };
  const menu: MenuItem[] = [
    { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: disabled || n === 0, onSelect: () => move(-1) },
    { id: "later", label: "Move later", icon: "arrow-down", disabled: disabled || n === count - 1, onSelect: () => move(1) },
    { id: "remove", label: `Remove from Day ${index + 1}`, icon: "trash", destructive: true, disabled, onSelect: remove },
  ];
  return <li ref={row} className="lb-place" id={`lb-line-${lineId}`} data-editing={editing ?? undefined}>
    <span className="lb-place-time">
      {editing === "time"
        ? <TimeEdit value={line.time} label={`Time for ${name}`} onSave={(time) => finish("time", time)} onCancel={() => finish("time")} />
        : <button type="button" className="lb-place-edit lb-place-clock" data-edit="time" disabled={disabled} data-empty={!line.time || undefined}
          aria-label={line.time ? `Time ${line.time} for ${name}. Edit` : `Add a time for ${name}`} onClick={() => setEditing("time")}>
          {line.time || "Time"}
        </button>}
    </span>
    <span className="lb-place-photo">{line.image ? <img src={line.image} alt="" loading="lazy" /> : <Icon name="map-pin" size="md" />}</span>
    <span className="lb-place-text">
      {editing === "title"
        ? <LineEdit field="title" value={line.title} label={`Name of place ${n + 1}`} placeholder="Name, e.g. Hawa Mahal" maxLength={80}
          onSave={(value) => value.trim() ? finish("title", value) : finish("title")} onCancel={() => finish("title")} />
        : <button type="button" className="lb-place-edit lb-place-name" data-edit="title" disabled={disabled}
          aria-label={`${name}. Rename`} onClick={() => setEditing("title")}>{name}</button>}
      {editing === "description"
        ? <LineEdit field="description" value={line.description} label={`Line under ${name}`} placeholder="One line under the name" maxLength={160}
          onSave={(value) => finish("description", value)} onCancel={() => finish("description")} />
        : <button type="button" className="lb-place-edit lb-place-sub" data-edit="description" disabled={disabled} data-empty={!line.description || undefined}
          aria-label={line.description ? `${line.description}. Edit the line under ${name}` : `Add a line under ${name}`}
          onClick={() => setEditing("description")}>{line.description || "Add a line under the name"}</button>}
    </span>
    <span className="lb-place-tools">
      <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${name}`} disabled={disabled} />} items={menu} />
    </span>
  </li>;
}

/**
 * The weather chip the customer sees, worked out from the place and month. Staff correct it in place: the chip opens
 * a small inline editor right where it sits (high, low, sky), with Save, Cancel and "Use the typical weather".
 * Escape or Cancel puts it back; focus returns to the chip.
 */
function WeatherControl({ p, day, index, disabled, onDay }: Pick<DayTabProps, "p" | "day" | "index" | "disabled" | "onDay">) {
  const date = dateAt(p.start, index);
  const auto = date ? weatherFor(day.location, date) : undefined;
  const weather = date ? weatherFor(day.location, date, day.weatherOverride) : undefined;
  const [editing, setEditing] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);
  const edited = Boolean(day.weatherOverride && Object.keys(day.weatherOverride).length);
  if (!date || !weather) return null;
  const close = (override?: WeatherOverride | null) => {
    if (override !== undefined) onDay({ ...day, weatherOverride: override ?? undefined },
      override ? `Edited the weather on Day ${index + 1}` : `Reset the weather on Day ${index + 1}`);
    setEditing(false);
    requestAnimationFrame(() => chip.current?.focus());
  };
  if (editing) return <WeatherEditor auto={auto ?? weather} current={day.weatherOverride ?? {}} edited={edited} place={day.location}
    onSave={(override) => close(Object.keys(override).length ? override : null)} onReset={() => close(null)} onCancel={() => close()} />;
  const words = `Typically ${weather.highC}° / ${weather.lowC}° · ${conditionWords[weather.condition]}`;
  return <div className="lb-weather">
    <button ref={chip} type="button" className="lb-weather-chip" disabled={disabled} onClick={() => setEditing(true)}
      aria-label={`Weather: ${words}${edited ? ", edited" : ""}. Edit`}>
      <WeatherIcon condition={weather.condition} />
      <span>{words}</span>
      <Icon name="pencil" size="xs" />
    </button>
  </div>;
}

function WeatherEditor({ auto, current, edited, place, onSave, onReset, onCancel }: {
  auto: { highC: number; lowC: number; condition: WeatherCondition }; current: WeatherOverride; edited: boolean; place: string;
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
    // Keep only what differs from the typical weather, so the rest still follows the place and month.
    onSave({
      ...(highC !== auto.highC && { highC: highC! }), ...(lowC !== auto.lowC && { lowC: lowC! }),
      ...(sky !== auto.condition && { condition: sky }),
    });
  };
  return <div ref={box} className="lb-weather-edit" role="group" aria-label="Weather"
    onKeyDown={(event) => {
      if (event.key === "Escape" && !(event.target as Element).closest("[aria-expanded='true']")) { event.preventDefault(); event.stopPropagation(); onCancel(); }
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); save(); }
    }}>
    {/* Fix pass 3: one line inside the region card — High · Low · Sky, then Save; the labels stay for screen readers. */}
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

const kindOfTab: Partial<Record<LTab, { kinds: { kind: PanelKind; label: string }[]; icon: IconName }>> = {
  transport: { kinds: [{ kind: "flight", label: "Add flight" }, { kind: "transport", label: "Add transport" }], icon: "car" },
  activities: { kinds: [{ kind: "activity", label: "Add activity" }], icon: "compass" },
  meals: { kinds: [{ kind: "meal", label: "Add meal" }], icon: "utensils" },
};

/** Transport (flights and transfers), Activities and Meals: that kind's items on the selected day. */
export function KindDay(props: DayTabProps & { tab: LTab; serviceMenu: (service: Service) => MenuItem[]; onEdit: (service: Service) => void }) {
  const { p, view, day, disabled, tab } = props;
  const meta = kindOfTab[tab]!;
  const viewDay = view.days.find(({ id }) => id === day.id) ?? day;
  const items = viewDay.services.filter((service) => tabOfService(service) === tab)
    .sort(tab === "transport" ? transportOrder : (a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const adds = <div className="lb-adds">{meta.kinds.map(({ kind, label }, i) =>
    <Button key={kind} data-add-trigger="" size="sm" variant={items.length || i ? "ghost" : "secondary"} leadingIcon={kind === "flight" ? "plane" : "plus"}
      disabled={disabled} onClick={() => props.onOpenPanel(kind)}>{label}</Button>)}</div>;
  return <article className="lb-day" aria-labelledby="lb-day-heading">
    <DayHeader {...props} />
    <section className="lb-group" aria-labelledby="lb-kind-title">
      <div className="lb-group-head"><h3 id="lb-kind-title">{tabLabel[tab]}</h3>{props.optionName && <span className="lb-count">{props.optionName}</span>}</div>
      {items.length === 0 ? <div className="lb-empty lb-empty-quiet">{adds}</div> : <>
        <ul className="lb-items">
          {items.map((service) => {
            const booking = service.type === "Flight" ? p.lBookings?.[service.id] : undefined;
            return <ServiceRow key={service.id} service={service} icon={service.type === "Flight" ? "plane" : meta.icon} disabled={disabled}
              menu={[{ id: "edit", label: "Edit details", icon: "pencil", disabled, onSelect: () => props.onEdit(service) }, ...props.serviceMenu(service)]}
              status={booking ? booking.booked
                ? <Tag size="sm" icon="check-circle">Booked{booking.confirmation ? ` · ${booking.confirmation}` : ""}</Tag>
                : <Tag size="sm" icon="circle-dashed">Needs booking</Tag> : undefined} />;
          })}
        </ul>
        {adds}
      </>}
    </section>
  </article>;
}

/**
 * One row grammar for every kind (fix pass 3), the same as a place: time · photo · name and one line · status · ⋯,
 * on a ruled list with no card around it.
 */
function ServiceRow({ service, icon, disabled, menu, status }: { service: Service; icon: IconName; disabled: boolean; menu: MenuItem[]; status?: ReactNode }) {
  const photo = service.image || service.photo;
  const flight = service.type === "Flight";
  const rateNeeded = !(service.price > 0) && !flight;
  return <li className="lb-item" data-service-id={service.id} data-kind={flight ? "flight" : undefined} tabIndex={-1} aria-label={service.title}>
    <span className="lb-item-time">{service.time || "—"}</span>
    <span className="lb-item-media">{photo ? <img src={photo} alt="" loading="lazy" /> : <Icon name={flight ? "plane" : icon} size="md" />}</span>
    <span className="lb-item-text">
      <strong>{service.title}</strong>
      {(service.description || service.vendorName || service.price > 0) && <span className="lb-item-sub">
        {[service.description, service.vendorName].filter(Boolean).join(" · ")}
        {service.price > 0 && <>{service.description || service.vendorName ? " · " : ""}<span className="lb-price" title="Staff only">{money(service.price)}</span></>}
      </span>}
    </span>
    <span className="lb-item-status">{status ?? (rateNeeded ? <StatusChip size="sm" tone="warning">Rate needed</StatusChip> : null)}</span>
    <span className="lb-item-actions">
      <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${service.title}`} disabled={disabled} />} items={menu} />
    </span>
  </li>;
}

/** Stay tab: tonight's hotel for the selected day, with Booked yes / no (staff only). */
export function StayDay(props: DayTabProps & { serviceMenu: (service: Service) => MenuItem[]; onEdit: (service: Service) => void;
  stayControls: (service: Service) => ReactNode; roomsLine: string; onPlanRooms?: () => void }) {
  const { p, view, day, index, disabled } = props;
  const lastDay = index === p.days.length - 1;
  const tonight = lastDay ? [] : staysByNight(view)[index] ?? [];
  return <article className="lb-day" aria-labelledby="lb-day-heading">
    <DayHeader {...props} />
    <section className="lb-group" aria-labelledby="lb-stay-title">
      <div className="lb-group-head">
        <h3 id="lb-stay-title">{lastDay ? "Last day" : `Night ${index + 1}`}</h3>
        {props.optionName && <span className="lb-count">{props.optionName}</span>}
      </div>
      {!lastDay && <p className="lb-rooms-line"><Icon name="users" size="sm" /><span>{props.roomsLine}</span>
        {props.onPlanRooms && <Button size="xs" variant="link" onClick={props.onPlanRooms}>Plan rooms</Button>}</p>}
      {lastDay ? <p className="lb-quiet">Check-out day.</p>
        : tonight.length === 0 ? <div className="lb-empty lb-empty-quiet">
          <Button data-add-trigger="" variant="secondary" leadingIcon="search" disabled={disabled} onClick={() => props.onOpenPanel("stay")}>Find a hotel</Button>
        </div>
        : <ul className="lb-items">
          {tonight.map(({ service, night, nights }) => {
            const from = p.days.find(({ services }) => services.some(({ id }) => id === service.id));
            return <StayRow key={service.id} service={service} night={night} nights={nights} booking={p.lBookings?.[service.id]} disabled={disabled}
              fromDay={night > 1 && from ? p.days.indexOf(from) + 1 : undefined}
              menu={[{ id: "edit", label: "Change hotel or rooms", icon: "pencil", disabled, onSelect: () => props.onEdit(service) }, ...props.serviceMenu(service)]}
              onBooked={(booked) => props.onPatch(setBooking(p, service.id, { ...p.lBookings?.[service.id], booked }),
                booked ? `Marked ${service.title} as booked` : `Marked ${service.title} as not booked`)} />;
          })}
        </ul>}
    </section>
  </article>;
}

/** Notes tab: a note the customer sees at the end of the day, and a team note they never see. */
export function NotesDay(props: DayTabProps) {
  const { p, day, index, disabled, onDay, onPatch } = props;
  const customer = useDraftText(customerNoteOf(day), (value) => onDay(setCustomerNote(day, value), `Edited the note on Day ${index + 1}`));
  const team = useDraftText(p.lStaffNotes?.[day.id] ?? "", (value) => {
    const { [day.id]: _old, ...rest } = p.lStaffNotes ?? {};
    onPatch({ lStaffNotes: value.trim() ? { ...rest, [day.id]: value } : rest }, `Edited the team note on Day ${index + 1}`);
  });
  return <article className="lb-day" aria-labelledby="lb-day-heading">
    <DayHeader {...props} />
    <section className="lb-group lb-notes" aria-label="Notes">
      <TextArea label="Note for the customer" optional rows={3} value={customer.text} disabled={disabled} onBlur={customer.flush} maxLength={300}
        placeholder="e.g. Temples ask for covered shoulders and knees." onValueChange={customer.change} />
      <TextArea label="Team note" optional rows={3} value={team.text} disabled={disabled} onBlur={team.flush} maxLength={1000}
        placeholder="e.g. Driver to wait at gate 2; guide speaks Bengali." hint="Never shown to the customer." onValueChange={team.change} />
    </section>
  </article>;
}
