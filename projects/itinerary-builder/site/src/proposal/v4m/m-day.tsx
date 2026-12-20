/**
 * V4 · M day: one block of the continuous itinerary. A big brand-teal numeral leads; beside it the small "Day 1 ·
 * Sat, 6 Feb · Jaipur" line, the title (click to edit) and the description directly under it. The region is a wide
 * photo with its name and weather (a calm "Choose where this day is" before one is picked). Under it, the day's line:
 * every item in order on one axis that starts under the numeral, ending with "+ Add".
 * On a category tab the same day shows only that kind, with one quiet add line when it has none.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Icon, IconButton, Menu, Panel, type IconName, type MenuItem } from "@paryatech/ui";
import { usesLocationWeather } from "../../weather/weather-normals";
import { dateAt, type PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { dayDateLabel } from "../v4-itinerary";
import { InlineDescription } from "../v4l/l-day-tabs";
import type { LTab } from "../v4l/l-day-model";
import { AddRow, type AddChoice } from "../v4l/l-add-row.gap";
import type { PanelKind } from "../v4l/l-add-panel";
import { regionByName } from "../v4l/regions";
import { isVariantAG, isVariantAL, isVariantQ } from "../variant";
import { InlineTitle, WeatherControl } from "./m-inline";
import { TimelineItem, kindIcon, type ItemContext } from "./m-items";
import { dayPhotos, filterTimeline, type MFilterTab, type MItem } from "./m-timeline-model";
import type { stayWindow } from "../route-first/model";

export type MAddKind = PanelKind | "note";

const addChoices: AddChoice<MAddKind>[] = [
  { value: "place", label: "Place", icon: "map-pin" },
  { value: "activity", label: "Activity", icon: "compass" },
  { value: "stay", label: "Stay", icon: "bed" },
  { value: "meal", label: "Meal", icon: "utensils" },
  { value: "flight", label: "Flight", icon: "plane" },
  { value: "transport", label: "Transport", icon: "car" },
  { value: "note", label: "Note", icon: "notes" },
];
const journeyChoices = addChoices.filter(({ value }) => value === "place" || value === "activity");
const dayPlanChoices = addChoices.filter(({ value }) => value === "place" || value === "activity" || value === "meal");
/** What a filtered tab can add on a day. */
const tabAdds: Partial<Record<MFilterTab, { kind: MAddKind; label: string }[]>> = {
  places: [{ kind: "place", label: "Add a place" }],
  stay: [{ kind: "stay", label: "Add a stay" }],
  transport: [{ kind: "flight", label: "Add a flight" }, { kind: "transport", label: "Add transport" }],
  activities: [{ kind: "activity", label: "Add an activity" }],
  meals: [{ kind: "meal", label: "Add a meal" }],
  notes: [{ kind: "note", label: "Add a note" }],
  flights: [{ kind: "flight", label: "Add a flight" }],
};

const tabIcon: Partial<Record<MFilterTab, IconName>> = { places: kindIcon.place, stay: kindIcon.stay, flights: kindIcon.flight, transport: kindIcon.transport, activities: kindIcon.activity, meals: kindIcon.meal, notes: kindIcon.note };

export interface MDayProps extends ItemContext {
  routeFirst?: boolean;
  journeyLayout?: "rail" | "compact";
  inDayList?: boolean;
  routeLocation?: string;
  routeStay?: ReturnType<typeof stayWindow>;
  items: MItem[];
  tab: MFilterTab;
  dayMenu: MenuItem[];
  weatherEditing: boolean;
  onWeatherEditing: (editing: boolean) => void;
  onAdd: (kind: MAddKind) => void;
  onRegion: () => void;
  /** A new note waiting for its first words (Add → Note). */
  noteDraft: boolean;
  /** The lead photo (see `heroPhoto`). */
  photo?: string;
  /** The small line under the place name on the photo: what the customer page captions it (`heroLine`). */
  photoCaption?: string;
  onNoteDraftDone: () => void;
  children?: ReactNode;
}

/** The day's lead photo, exactly as the customer page shows it: its own, else its region's. */
export function heroPhoto(day: Pick<PlannerDay, "location" | "image">): string | undefined {
  return day.image || regionByName(day.location)?.image || undefined;
}

function RegionHero({ day, index, disabled, onRegion, weather, photo, caption }: { day: PlannerDay; index: number; disabled: boolean; onRegion: () => void; weather: ReactNode; photo?: string; caption?: string }) {
  const place = day.location.trim();
  if (!place) return <button type="button" className="mt-region-empty" data-region-trigger="" disabled={disabled} onClick={onRegion}>
    <span className="mt-region-empty-icon" aria-hidden="true"><Icon name="map-pin" size="md" /></span>
    <span>Choose where this day is</span>
  </button>;
  return <figure className="mt-region" data-photo={photo ? true : undefined}>
    <button type="button" className="mt-region-photo" data-region-trigger="" disabled={disabled} onClick={onRegion}
      aria-label={`Day ${index + 1} is in ${place}${caption ? `, ${caption}` : ""}. Change`}>
      {photo && <img src={photo} alt="" loading={index > 1 ? "lazy" : undefined} />}
      <span className="mt-region-caption" aria-hidden="true">
        <strong>{place}</strong>
        {caption && <span>{caption}</span>}
      </span>
      <span className="mt-region-change" aria-hidden="true"><Icon name="pencil" size="xs" />Change</span>
    </button>
    {weather}
  </figure>;
}

export function MDay(props: MDayProps) {
  const { p, day, dayIndex: index, disabled, onDay, items, tab } = props;
  const full = tab === "itinerary";
  const routeDayPlan = props.routeFirst && full;
  const journeyDay = routeDayPlan && !props.modern;
  const compactDay = journeyDay && props.journeyLayout === "compact";
  const railDay = compactDay || journeyDay && props.journeyLayout === "rail";
  const railHotel = props.routeFirst && tab === "stay" && props.journeyLayout === "rail";
  const [showDescription, setShowDescription] = useState(false);
  const dayHeader = useRef<HTMLElement>(null);
  const pendingAdd = useRef<MAddKind | undefined>(undefined);
  const pendingDescription = useRef(false);
  const q = isVariantQ();
  const practical = isVariantAL();
  const date = dateAt(p.start, index);
  const lastDay = index === p.days.length - 1;
  const dayLocation = day.location.trim() || (props.routeFirst && practical ? props.routeLocation ?? "" : "");
  const placed = Boolean(dayLocation);
  const draft: MItem | undefined = props.noteDraft && !items.some(({ kind }) => kind === "note")
    ? { key: `note-draft-${day.id}`, kind: "note", time: "", text: "" } : undefined;
  const shown = journeyDay
    ? items.filter(({ kind, service }) => kind === "place" || (kind === "activity" && service?.type === "Experience")
      || (practical && service?.type === "Extra") || (props.inDayList && kind === "meal"))
    : filterTimeline(draft ? [...items.filter(({ kind }) => kind !== "team-note"), draft, ...items.filter(({ kind }) => kind === "team-note")] : items, tab, q && (!props.routeFirst || props.modern));
  // Photos are picked on the whole day (so a filtered tab shows the same thumbnails as Day plan).
  const photos = dayPhotos(items, day, props.photo);
  // Add → Note: the new note opens straight into its field.
  useEffect(() => {
    if (!props.noteDraft) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`#mt-note-${CSS.escape(day.id)} .lb-intro-button`)?.click());
    return () => cancelAnimationFrame(frame);
  }, [props.noteDraft, day.id]);
  useEffect(() => { if (props.noteDraft && items.some(({ kind }) => kind === "note")) props.onNoteDraftDone(); });

  const headingId = `mt-day-h-${day.id}`;
  const menu = journeyDay && placed && !day.description && !showDescription ? [{
    id: "description", label: "Add description", icon: "pencil" as const,
    onSelect: () => { pendingDescription.current = true; },
  }, ...props.dayMenu] : props.dayMenu;
  const weather = placed && (p.routeDayAuthoring !== "manual" || day.weatherOverride || usesLocationWeather()) ? <WeatherControl p={p} day={day.location ? day : { ...day, location: dayLocation }} index={index} disabled={disabled} onDay={onDay}
    editing={props.weatherEditing} onEditing={props.onWeatherEditing} /> : null;
  // Wait for the menu to restore focus before an editor moves it into a field.
  const dayActions = <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`Actions for day ${index + 1}`} disabled={disabled}
    onFocus={() => {
      if (!pendingDescription.current) return;
      pendingDescription.current = false;
      setShowDescription(true);
      requestAnimationFrame(() => dayHeader.current?.querySelector<HTMLButtonElement>(".lb-intro-button")?.click());
    }} />} items={menu} />;
  const title = <InlineTitle value={day.title ?? ""} placeholder="Name this day" disabled={disabled}
    onSave={(value) => onDay({ ...day, title: value }, `Renamed Day ${index + 1}`)} />;
  const description = full && placed && (!props.routeFirst || props.modern || day.description || showDescription) &&
    <InlineDescription value={day.description ?? ""} placeholder="Add a short description" disabled={disabled}
      onSave={(value) => onDay({ ...day, description: value }, `Edited Day ${index + 1}`)} />;
  const adds = (tabAdds[tab] ?? []).filter(({ kind }) => !(q && !props.routeFirst && tab === "transport" && kind === "flight")).map(({ kind, label }) => kind === "stay" && lastDay ? null
    : <Button key={kind} size="sm" variant="ghost" leadingIcon="plus" data-add-trigger="" disabled={disabled || (!placed && kind !== "note")}
      onClick={() => props.onAdd(kind)}>{label}</Button>);

  const dayNumber = `Day ${String(index + 1).padStart(2, "0")}`;
  const dateLabel = date ? dayDateLabel(date, " ") : "";
  const dayLabel = [`Day ${index + 1}`, dateLabel, dayLocation].filter(Boolean).join(", ");
  const dayIdentity = (city?: string) => <h2 className="mt-day-line journey-rail-day-line" id={headingId} tabIndex={-1}>
    <span className="journey-rail-day-number">{dayNumber}</span>
    <span className="journey-rail-day-meta">
      {date && <time className="mt-day-date" dateTime={date}>{dateLabel}</time>}
      {date && city && <span aria-hidden="true">·</span>}
      {city && <span className="journey-rail-day-city">{city}</span>}
    </span>
  </h2>;

  if (railHotel) {
    const stay = props.routeStay;
    const city = stay?.city ?? props.routeLocation;
    return <article className="route-first-accommodation" id={`mt-day-${day.id}`} data-day-index={index}
      data-journey-layout="rail" aria-labelledby={headingId}>
      <header className="journey-rail-day-header" data-hotel="" data-photo={Boolean(stay && props.photo) || undefined}>
        {dayIdentity(city)}
        {stay && <p className="journey-rail-day-route">
          <Icon name="bed" size="sm" aria-hidden="true" />
          <span><time dateTime={stay.checkIn}>{dayDateLabel(stay.checkIn, " ")}</time> – <time dateTime={stay.checkOut}>{dayDateLabel(stay.checkOut, " ")}</time> · {stay.nights} {stay.nights === 1 ? "night" : "nights"}</span>
        </p>}
        {stay && props.photo && <img className="journey-rail-day-photo" src={props.photo} alt="" loading={index ? "lazy" : undefined} />}
      </header>
      {shown.length && stay ? <ol className="mt-line" aria-label={`Hotels in ${city}`}>
        {shown.map((item) => <TimelineItem key={item.key} item={item} ctx={props} photo={photos.get(item.key)} showStayDates />)}
      </ol> : <p className="journey-rail-plan-empty">{stay ? "No hotel planned for this night." : "No overnight stay on this day."}</p>}
      {stay && <footer className="journey-rail-plan-footer">
        <Button size="sm" variant="secondary" leadingIcon="plus" data-add-trigger="stay"
          aria-label={`Add hotel in ${stay.city}`} disabled={disabled} onClick={() => props.onAdd("stay")}>Add hotel</Button>
      </footer>}
    </article>;
  }

  if (props.routeStay) {
    const { city, checkIn, checkOut, nights } = props.routeStay;
    return <article className="route-first-accommodation" id={`mt-day-${day.id}`} data-day-index={index} aria-labelledby={headingId}>
      <header className="route-first-stop">
        {props.photo && <img src={props.photo} alt="" loading={index ? "lazy" : undefined} />}
        <div>
          <h2 id={headingId} tabIndex={-1}>{city}</h2>
          <p><time dateTime={checkIn}>{dayDateLabel(checkIn, " ")}</time> – <time dateTime={checkOut}>{dayDateLabel(checkOut, " ")}</time> · {nights} {nights === 1 ? "night" : "nights"}</p>
        </div>
        <Button size="sm" variant="secondary" leadingIcon="plus" data-add-trigger=""
          aria-label={`Add hotel in ${city}`} disabled={disabled} onClick={() => props.onAdd("stay")}>Add hotel</Button>
      </header>
      {shown.length ? <ol className="mt-line" aria-label={`Hotels in ${city}`}>
        {shown.map((item) => <TimelineItem key={item.key} item={item} ctx={props} photo={photos.get(item.key)} />)}
      </ol> : <p className="route-first-hotel-empty">No hotel selected for this stop.</p>}
    </article>;
  }

  const photoLabel = props.photo ? `Change photo or location for Day ${index + 1}`
    : placed ? `Add a photo for Day ${index + 1}` : `Choose the location for Day ${index + 1}`;
  const destinationPhoto = <button type="button" className={railDay ? "journey-day-photo journey-rail-day-photo" : "journey-day-photo"}
    data-region-trigger="" disabled={disabled} aria-label={photoLabel} title={photoLabel} onClick={props.onRegion}>
    {props.photo ? <img src={props.photo} alt="" loading={index > 1 ? "lazy" : undefined} />
      : <Icon name={placed ? "image" : "map-pin"} size="md" />}
  </button>;
  const addItem = journeyDay && !railDay && placed && <Menu
    trigger={<Button size="sm" variant="secondary" leadingIcon="plus" data-add-trigger=""
      aria-label={`Add to Day ${index + 1}`} disabled={disabled} onFocus={() => {
        const kind = pendingAdd.current;
        if (!kind) return;
        pendingAdd.current = undefined;
        props.onAdd(kind);
      }}>Add</Button>}
    items={journeyChoices.map(({ value, label, icon }) => ({
      id: value, label, icon, onSelect: () => { pendingAdd.current = value; },
    }))}
  />;
  const plan = shown.length ? <ol className="mt-line" aria-label={`Day ${index + 1} plan`}>
    {shown.map((item) => <TimelineItem key={item.key} item={item} ctx={props} photo={photos.get(item.key)} />)}
  </ol> : journeyDay && <p className={railDay ? "journey-rail-plan-empty" : "journey-day-empty"}>
    {props.inDayList ? (placed ? "Nothing planned for this day yet." : "Choose a location to start planning this day.")
      : placed ? "No places or activities planned yet." : railDay ? "Plan this day to add places and activities." : "Choose a location to start planning this day."}
  </p>;
  const visitActionVariant = compactDay ? "brand" : "secondary";
  const outlinedDayActions = isVariantAG();
  const visitActions = railDay && <>
    <Button size="sm" variant={visitActionVariant} leadingIcon="plus" data-add-trigger="place"
      disabled={disabled || !placed} onClick={() => props.onAdd("place")}>Add place</Button>
    <Button size="sm" variant={visitActionVariant} leadingIcon="plus" data-add-trigger="activity"
      disabled={disabled || !placed} onClick={() => props.onAdd("activity")}>Add activity</Button>
  </>;
  if (props.inDayList) return <article className="journey-day-agenda" id={`mt-day-${day.id}`} aria-label={`${dayNumber}, ${day.title?.trim() || day.location || props.routeLocation || "Day plan"}`}>
    {(description || weather) && <div className="journey-day-agenda__intro">
      {description && <div className="journey-day-agenda__description">{description}</div>}
      {weather && <div className="journey-day-agenda__weather" data-editing={props.weatherEditing || undefined}>{weather}</div>}
    </div>}
    <section className="journey-day-agenda__plan" aria-label="Day plan" data-has-items={shown.length > 0 || undefined}>
      {plan}
      <div className="journey-day-agenda__actions" role="group" aria-label="Add to day plan" data-outlined={outlinedDayActions || undefined}>
        {dayPlanChoices.map(({ value, label }) => <Button key={value} size="xs" variant={outlinedDayActions ? "secondary" : "ghost"} leadingIcon="plus"
          data-add-trigger={value} aria-label={`Add ${label.toLowerCase()}`} aria-haspopup="dialog"
          disabled={disabled || !placed} onClick={() => props.onAdd(value)}>
          <span className="journey-day-agenda__add-prefix">Add </span><span className="journey-day-agenda__add-kind">{label.toLowerCase()}</span>
        </Button>)}
      </div>
    </section>
  </article>;
  const editDayAction = <Button size="sm" variant={placed ? "ghost" : "secondary"} leadingIcon="pencil" data-day-editor-trigger=""
    aria-label={`${placed ? "Edit" : "Plan"} day ${index + 1}`} disabled={disabled} onClick={props.onRegion}>
    {placed ? "Edit day" : "Plan day"}
  </Button>;
  return <article className="mt-day" id={`mt-day-${day.id}`} data-day-index={index} data-full={full || undefined}
    data-journey-layout={railDay ? props.journeyLayout : undefined} aria-labelledby={headingId}>
    {railDay ? <header className="journey-rail-day-header" ref={dayHeader}
      data-photo={Boolean(props.photo) || undefined}
      data-weather-editing={props.weatherEditing || undefined}>
      {dayIdentity(dayLocation)}
      <div className="journey-rail-day-actions">{editDayAction}</div>
      {placed ? <div className="journey-rail-day-copy">
        {title}
        {description}
      </div> : props.routeLocation && <p className="journey-rail-day-route">
        <Icon name="route" size="sm" /> Route stop · {props.routeLocation}
      </p>}
      {props.photo && destinationPhoto}
      {weather && <div className="journey-rail-day-weather">{weather}</div>}
    </header> : journeyDay ? <header className="journey-day-header" ref={dayHeader} data-weather-editing={props.weatherEditing || undefined}>
      <div className="journey-day-summary">
        <h2 className="mt-day-line" id={headingId} tabIndex={-1} aria-label={dayLabel}>
          <span className="journey-day-marker">Day {index + 1}</span>
          {date && <time className="mt-day-date" dateTime={date}>{dayDateLabel(date, " ")}</time>}
        </h2>
        {title}
        {placed && <p className="journey-day-location"><Icon name="map-pin" size="sm" />{dayLocation}</p>}
      </div>
      {destinationPhoto}
      {description && <div className="journey-day-description">{description}</div>}
      {weather && <div className="journey-day-weather">{weather}</div>}
      <div className="journey-day-actions">{addItem}{dayActions}</div>
    </header> : <>
      <span className="mt-num" aria-hidden="true"><span className="mt-num-day">Day</span><span className="mt-num-figure">{String(index + 1).padStart(2, "0")}</span></span>
      <header className="mt-head" ref={dayHeader}>
        <div className="mt-head-line">
          <h2 className="mt-day-line" id={headingId} tabIndex={-1} aria-label={dayLabel}>
            <span className="mt-day-date">{[date ? dayDateLabel(date, " ") : "", props.routeFirst && props.photo && !props.modern ? "" : dayLocation].filter(Boolean).join(" · ")}</span>
          </h2>
          {(full || !q) && dayActions}
        </div>
        {q && !full ? <div className="lb-title mt-title"><span className="lb-title-text">{day.title || "Untitled day"}</span></div> : title}
        {description}
      </header>
      {full && <div className="mt-hero">
        <RegionHero day={props.modern ? { ...day, location: dayLocation } : day} index={index} disabled={disabled} onRegion={props.onRegion} photo={props.photo} caption={props.photoCaption} weather={props.weatherEditing ? null : weather} />
        {props.weatherEditing && weather}
      </div>}
    </>}

    {compactDay ? <>
      <Panel aria-label="Places and activities" padding="none">{plan}</Panel>
      <div className="journey-compact-visit-actions" role="group" aria-label="Add to day plan">{visitActions}</div>
    </> : <>
      {plan}
      {railDay && <footer className="journey-rail-plan-footer">{visitActions}</footer>}
    </>}

    {full ? !journeyDay && placed && <div className="mt-end">
      <span className="mt-end-node" aria-hidden="true" />
      <AddRow label={`Add to Day ${index + 1}`} triggerLabel="Add" disabled={disabled}
        choices={addChoices.map((choice) => choice.value === "stay" && lastDay ? { ...choice, disabled: true, hint: "Not on the last day" } : choice)}
        onChoose={(value) => props.onAdd(value)} />
    </div>
    : !q && tab === "stay" && shown.length > 0 ? <div className="mt-end"><span className="mt-end-node" aria-hidden="true" /></div>
    : tab === "stay" && lastDay ? <div className="mt-end mt-end-quiet">
      <span className="mt-end-node" aria-hidden="true" /><p className="lb-quiet">Check-out day</p>
    </div>
    : !placed && tab !== "notes" ? <div className="mt-end mt-end-quiet">
      <span className="mt-end-node" aria-hidden="true" /><p className="lb-quiet">Choose where this day is first, in Day plan</p>
    </div>
    : <div className="mt-end" data-empty={shown.length === 0 || undefined}>
      <span className="mt-end-node" aria-hidden="true">{shown.length === 0 && tabIcon[tab] && <Icon name={tabIcon[tab]!} size="xs" />}</span>
      <div className="mt-adds">{adds}</div>
    </div>}
    {props.children}
  </article>;
}

