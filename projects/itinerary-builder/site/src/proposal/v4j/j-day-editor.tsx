// V4 · J day editor, inline in the builder's centre column. Every field is a part of the customer day the four
// templates render: title → heading, place → "where the day ends" beside the date, intro → the paragraph under the
// title, plan lines → the timed list, photos → the day gallery (main first), Tonight → the stay line and "Where
// you'll stay", Getting around → that day's moves. Edits save on their own (debounced) and the customer view follows.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Button, Combobox, Icon, IconButton, Menu, Modal, Tag, TextArea, TextField, TextLink, TimeField, type MenuItem,
  type IconName,
} from "@paryatech/ui";
import { dateAt, type DayPlanItem, type PlannerDay } from "../direction-model";
import { rateState } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { MediaInventory } from "../media-inventory";
import { uid, type Service } from "../model";
import { orderedServices } from "../service-order";
import { dayDateLabel, stayDetails, typeIcons } from "../v4-itinerary";
import { dayDraftFrom, dayFromDraft, maxDayPhotos, parsePlanText, planId, type DayDraft } from "../v4h/day-plan";
import { endPlace, isTransport, nightsLabel, staysByNight, transportLegs, transportOn } from "./j-model";

export interface JDayEditorProps {
  p: OperationalProposal;
  /** The proposal as the selected option sees it. */
  view: OperationalProposal;
  day: PlannerDay;
  index: number;
  /** The selected option's name when there are several ("in Comfort"). */
  optionName?: string;
  /** Vendor activities staff can add as sightseeing. */
  activities: Service[];
  disabled: boolean;
  /** The day as it is being typed, for the live customer view (and the services the editor started with). */
  onDraft: (day: PlannerDay | null, known: ReadonlySet<string>) => void;
  /** Saves the day (debounced while typing, and when the editor closes). */
  onCommit: (day: PlannerDay, known: ReadonlySet<string>) => void;
  onSelectDay: (dayId: string) => void;
  onCopy: () => void;
  onMove: (position: number) => void;
  onRemove: () => void;
  onAddHotel: () => void;
  onAddTransport: () => void;
  onAddActivity: () => void;
  onEditService: (service: Service) => void;
  onRemoveService: (service: Service) => void;
  /** Extra items for a service's ⋯ menu: option forks, contact the hotel. */
  serviceMenu: (service: Service) => MenuItem[];
  /** Controls beside a stay (hotel status and contact), outside its row. */
  stayControls?: (service: Service) => ReactNode;
  /** A quiet line on an item that differs between options. */
  optionMarker?: (service: Service) => ReactNode;
}


/**
 * The add bar stays one row: when its labelled buttons don't fit, Hotel, Transport and Activity become icon buttons
 * (named, with tooltips) and only "Plan line" keeps its label. It returns to labels once there is room again.
 */
function useCompactBar() {
  const bar = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const needed = useRef(0);
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const fit = () => {
      if (!compact) {
        const children = [...element.children] as HTMLElement[];
        const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
        needed.current = children.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) + gap * Math.max(0, children.length - 1);
        if (needed.current > element.clientWidth + 0.5) setCompact(true);
      } else if (needed.current && needed.current <= element.clientWidth) setCompact(false);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    fit();
    return () => observer.disconnect();
  }, [compact]);
  return { bar, compact };
}

export function JDayEditor(props: JDayEditorProps) {
  const { p, view, day, index, disabled, onDraft, onCommit } = props;
  const [draft, setDraft] = useState<DayDraft>(() => dayDraftFrom(day));
  const [photoPicker, setPhotoPicker] = useState(false);
  const { bar, compact } = useCompactBar();
  const draftRef = useRef(draft);
  const dayRef = useRef(day);
  const known = useRef<Set<string>>(new Set(day.services.map(({ id }) => id)));
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  dayRef.current = day;

  const flush = () => {
    clearTimeout(timer.current);
    if (!pending.current) return;
    pending.current = false;
    onCommit(dayFromDraft(dayRef.current, draftRef.current), known.current);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => { flushRef.current(); onDraft(null, known.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A change saved elsewhere (a stay added, a service removed) refreshes the draft when nothing is waiting to save.
  useEffect(() => {
    if (pending.current) return;
    const next = dayDraftFrom(day);
    known.current = new Set(day.services.map(({ id }) => id));
    draftRef.current = next;
    setDraft(next);
  }, [day]);

  const change = (patch: Partial<DayDraft>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    pending.current = true;
    onDraft(dayFromDraft(dayRef.current, next), known.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), 700);
  };

  const service = (id?: string) => id ? draft.services.find((s) => s.id === id) : undefined;
  const editLine = (line: DayPlanItem, patch: Partial<Pick<DayPlanItem, "time" | "title" | "description">>) => {
    const linked = service(line.serviceId);
    if (linked) change({ services: draft.services.map((s) => s.id === linked.id ? { ...s, ...patch } : s) });
    else change({ plan: draft.plan.map((item) => item.id === line.id ? { ...item, ...patch } : item) });
  };
  const moveLine = (from: number, to: number) => {
    if (to < 0 || to >= draft.plan.length) return;
    const plan = [...draft.plan];
    const [line] = plan.splice(from, 1);
    plan.splice(to, 0, line);
    change({ plan });
    requestAnimationFrame(() => document.getElementById(`jb-line-${line.id}`)?.querySelector<HTMLElement>(`[aria-label^="Move line"]:not(:disabled)`)?.focus());
  };
  const removeLine = (line: DayPlanItem) => change({
    plan: draft.plan.filter(({ id }) => id !== line.id),
    services: line.serviceId ? draft.services.filter(({ id }) => id !== line.serviceId) : draft.services,
  });
  const addLine = () => {
    const line = { id: planId(), time: "", title: "", description: "" };
    change({ plan: [...draft.plan, line] });
    requestAnimationFrame(() => document.getElementById(`jb-line-title-${line.id}`)?.focus());
  };
  const addSightseeing = (inventoryId: string) => {
    const source = props.activities.find(({ id }) => id === inventoryId);
    if (!source) return;
    const added: Service = { ...structuredClone(source), id: uid() };
    change({ services: [...draft.services, added], plan: [...draft.plan, { id: planId(), time: "", title: "", description: "", serviceId: added.id }] });
  };
  const movePhoto = (from: number, to: number) => {
    if (to < 0 || to >= draft.photos.length) return;
    const photos = [...draft.photos];
    const [photo] = photos.splice(from, 1);
    photos.splice(to, 0, photo);
    change({ photos });
  };
  const keepOriginal = () => {
    const original = day.description ?? "";
    const parsed = parsePlanText(original);
    const parsedIds = new Set(draft.plan.slice(0, parsed.items.length).map(({ id }) => id));
    change({ intro: original, plan: draft.plan.filter(({ id, serviceId }) => serviceId || !parsedIds.has(id)), migrated: false });
  };

  const date = dateAt(p.start, index);
  const lastDay = index === p.days.length - 1;
  const nights = useMemo(() => staysByNight(view), [view]);
  const tonight = lastDay ? [] : nights[index] ?? [];
  const leg = useMemo(() => transportLegs(p).find(({ dayIndex }) => dayIndex === index), [p, index]);
  const moves = orderedServices(transportOn(view, index), day.serviceOrder);
  const sightseeing = props.activities.map((activity) => ({ value: activity.id, label: activity.title,
    description: [activity.vendorName, activity.time].filter(Boolean).join(" · ") }));
  const place = draft.location.trim();
  const checkInDay = (stay: Service) => p.days.find(({ services }) => services.some(({ id }) => id === stay.id));
  const editService = (s: Service) => { flush(); props.onEditService(s); };
  const rowMenu = (s: Service): MenuItem[] => [
    { id: "edit", label: "Edit details", icon: "pencil", disabled, onSelect: () => editService(s) },
    ...props.serviceMenu(s),
    { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: () => props.onRemoveService(s) },
  ];

  return <article className="jb-day" aria-labelledby="jb-day-heading" data-day-id={day.id}>
    {/* One meta line names the day; the Title field below is its heading (no numeral, no repeated title). */}
    <header className="jb-day-masthead">
      <h2 id="jb-day-heading" className="jb-day-date">Day {index + 1} · {dayDateLabel(date ?? "", " ")}{place && <> · {endPlace(place)}</>}</h2>
      <div className="jb-day-tools">
        <IconButton icon="chevron-up" size="sm" variant="ghost" label="Previous day" disabled={index === 0}
          onClick={() => props.onSelectDay(p.days[index - 1].id)} />
        <IconButton icon="chevron-down" size="sm" variant="ghost" label="Next day" disabled={lastDay}
          onClick={() => props.onSelectDay(p.days[index + 1].id)} />
        <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`Actions for day ${index + 1}`} disabled={disabled} />}
          items={[
            { id: "copy", label: "Copy day", icon: "copy", disabled: p.days.length >= 60, onSelect: () => { flush(); props.onCopy(); } },
            { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: index === 0, onSelect: () => { flush(); props.onMove(index - 1); } },
            { id: "later", label: "Move later", icon: "arrow-down", disabled: lastDay, onSelect: () => { flush(); props.onMove(index + 1); } },
            { id: "remove", label: "Remove day", icon: "trash", destructive: true, disabled: p.days.length < 2, onSelect: () => { flush(); props.onRemove(); } },
          ]} />
      </div>
    </header>

    <section className="jb-group" aria-label="The day">
      <div className="jb-fields-2">
        <TextField label="Title" value={draft.title} placeholder={place ? `e.g. A slow day in ${endPlace(place)}` : "e.g. Arrive and settle in"} disabled={disabled}
          hint="The day's heading on the customer page" onValueChange={(value) => change({ title: value })} />
        <TextField label="Place" leadingIcon="map-pin" value={draft.location} disabled={disabled}
          hint="Where the day ends · shown beside the date"
          error={!place ? `Enter where the day ends. The page keeps “${day.location || "Place not set"}” until you do.` : undefined}
          onValueChange={(value) => change({ location: value })} />
      </div>
      <TextArea label="Intro" rows={3} value={draft.intro} placeholder="One or two sentences that set the scene." disabled={disabled}
        hint="The paragraph under the title" onValueChange={(value) => change({ intro: value })} />
      {draft.migrated && <p className="jb-note" role="status">
        <Icon name="info" size="sm" />
        <span>This day's old text is split into an intro and timed plan lines. Check them before you share.</span>
        <TextLink onClick={keepOriginal}>Keep the original text</TextLink>
      </p>}
    </section>

    <section className="jb-group" aria-labelledby="jb-plan-title">
      <div className="jb-group-head">
        <h3 id="jb-plan-title">Plan</h3>
        <p>The timed list under the intro, in this order</p>
      </div>
      {draft.plan.length === 0 ? <div className="jb-empty">
        <Icon name="clock" size="md" />
        <div><strong>No plan lines yet</strong><p>Add what happens and when, or add sightseeing from your vendors.</p></div>
      </div> : <ol className="jb-lines" aria-label="Plan lines">
        {draft.plan.map((line, n) => {
          const linked = service(line.serviceId);
          const value = linked ?? line;
          const first = n === 0;
          const label = (text: string) => first ? text : <span className="jb-sr">{text}, line {n + 1}</span>;
          return <li key={line.id} id={`jb-line-${line.id}`} className="jb-line" data-first={first || undefined} data-linked={linked ? true : undefined}>
            <span className="jb-line-number" aria-hidden="true">{n + 1}</span>
            <div className="jb-line-fields">
              <TimeField label={label("Time")} optional={first} value={value.time} disabled={disabled} onValueChange={(time) => editLine(line, { time })} />
              <TextField id={`jb-line-title-${line.id}`} label={label("What happens")} value={value.title} disabled={disabled}
                placeholder={place ? `e.g. A walk around ${endPlace(place)}` : "e.g. Lunch by the lake"} onValueChange={(text) => editLine(line, { title: text })} />
              <TextField className="jb-line-description" label={label("Short line")} optional={first} value={value.description} disabled={disabled}
                placeholder="One line on what happens" onValueChange={(text) => editLine(line, { description: text })} />
              {linked && <p className="jb-line-source">
                <Tag size="sm" icon="compass">Activity{linked.vendorName ? ` · ${linked.vendorName}` : ""}</Tag>
                {rateState(p, linked) === "Unpriced" && <span className="jb-muted">Rate needed</span>}
              </p>}
            </div>
            <span className="jb-line-tools">
              <IconButton icon="arrow-up" size="xs" variant="ghost" label={`Move line ${n + 1} up`} disabled={disabled || n === 0} onClick={() => moveLine(n, n - 1)} />
              <IconButton icon="arrow-down" size="xs" variant="ghost" label={`Move line ${n + 1} down`} disabled={disabled || n === draft.plan.length - 1} onClick={() => moveLine(n, n + 1)} />
              <IconButton icon="trash" size="xs" variant="ghost" label={linked ? `Remove ${linked.title} from this day` : `Remove line ${n + 1}`} disabled={disabled} onClick={() => removeLine(line)} />
            </span>
          </li>;
        })}
      </ol>}
      {/* "Plan line" lives once, in the add bar at the foot of the day; here only vendor sightseeing is offered. */}
      <div className="jb-line-add">
        <div className="jb-sightseeing">
          <Combobox label={<span className="jb-sr">Add sightseeing</span>} leadingIcon="search" options={sightseeing} value="" disabled={disabled}
            placeholder={`Add sightseeing${place ? ` in ${endPlace(place)}` : ""}`} searchPlaceholder="Search your vendors' activities"
            emptyText="No activity matches. Add a plan line instead." onValueChange={addSightseeing} />
        </div>
      </div>
    </section>

    <section className="jb-group" aria-labelledby="jb-photos-title">
      <div className="jb-group-head">
        <h3 id="jb-photos-title">Photos</h3>
        <p>{draft.photos.length} of {maxDayPhotos} · the first is the day's main photo</p>
      </div>
      <ol className="jb-photos" aria-label="Day photos">
        {draft.photos.map((photo, n) => <li key={photo.src} data-main={n === 0 || undefined}>
          <img src={photo.kind === "photo" ? photo.src : photo.poster} alt={photo.caption || `Photo ${n + 1} of day ${index + 1}`} loading="lazy" />
          {n === 0 && <span className="jb-photo-main">Main</span>}
          <span className="jb-photo-tools">
            <IconButton icon="arrow-left" size="xs" variant="outline" label={`Move photo ${n + 1} earlier`} disabled={disabled || n === 0} onClick={() => movePhoto(n, n - 1)} />
            <IconButton icon="arrow-right" size="xs" variant="outline" label={`Move photo ${n + 1} later`} disabled={disabled || n === draft.photos.length - 1} onClick={() => movePhoto(n, n + 1)} />
            <IconButton icon="trash" size="xs" variant="outline" label={`Remove photo ${n + 1}`} disabled={disabled} onClick={() => change({ photos: draft.photos.filter((_, i) => i !== n) })} />
          </span>
        </li>)}
        {draft.photos.length < maxDayPhotos && <li className="jb-photo-add">
          <button type="button" disabled={disabled} onClick={() => setPhotoPicker(true)}>
            <Icon name="image" size="md" />
            <span>{draft.photos.length ? "Add a photo" : "Add the main photo"}</span>
          </button>
        </li>}
      </ol>
    </section>

    {!lastDay && <section className="jb-group" aria-labelledby="jb-tonight-title">
      <div className="jb-group-head">
        <h3 id="jb-tonight-title">Tonight</h3>
        <p>{nightsLabel(index + 1, index + 1)}{props.optionName ? ` · ${props.optionName}` : ""} · shown as the day's stay and in “Where you'll stay”</p>
      </div>
      {tonight.length ? <ul className="jb-items">
        {tonight.map(({ service: stay, night, nights: count }) => {
          const from = checkInDay(stay);
          const rooms = stayDetails(view, stay).rooms;
          return <li key={stay.id} className="jb-item" data-service-id={stay.id} tabIndex={-1} aria-label={stay.title}>
            <span className="jb-item-media">{stay.image ? <img src={stay.image} alt="" loading="lazy" /> : <Icon name="bed" size="md" />}</span>
            <span className="jb-item-text">
              <strong>{stay.title}</strong>
              <span>{[`Night ${night} of ${count}`, `${rooms} ${rooms === 1 ? "room" : "rooms"}`, night > 1 && from && `from Day ${p.days.indexOf(from) + 1}`].filter(Boolean).join(" · ")}</span>
              {props.optionMarker?.(stay)}
            </span>
            <span className="jb-item-actions">
              {props.stayControls?.(stay)}
              <Button size="sm" disabled={disabled} onClick={() => editService(stay)}>Change</Button>
              <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${stay.title}`} disabled={disabled} />} items={rowMenu(stay)} />
            </span>
          </li>;
        })}
      </ul> : <div className="jb-empty" data-tone="missing">
        <Icon name="bed" size="md" />
        <div><strong>No stay for {nightsLabel(index + 1, index + 1).toLowerCase()}</strong>
          <p>{place ? `Add where everyone sleeps in ${endPlace(place)}.` : "Add where everyone sleeps."}</p></div>
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={disabled} onClick={() => { flush(); props.onAddHotel(); }}>Add hotel</Button>
      </div>}
    </section>}

    <section className="jb-group" aria-labelledby="jb-moves-title">
      <div className="jb-group-head">
        <h3 id="jb-moves-title">Getting around</h3>
        <p>{leg ? `${leg.from} → ${leg.to}` : "No change of place today"}{props.optionName ? ` · ${props.optionName}` : ""}</p>
      </div>
      {moves.length ? <ul className="jb-items">
        {moves.map((move) => <li key={move.id} className="jb-item" data-service-id={move.id} tabIndex={-1} aria-label={move.title}>
          <span className="jb-item-media"><Icon name={typeIcons[move.type] ?? "car"} size="md" /></span>
          <span className="jb-item-text">
            <strong>{move.title}</strong>
            <span>{[move.time, move.vendorName, move.optional && "Optional"].filter(Boolean).join(" · ") || move.type}</span>
            {props.optionMarker?.(move)}
          </span>
          <span className="jb-item-actions">
            <Button size="sm" disabled={disabled} onClick={() => editService(move)}>Change</Button>
            <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${move.title}`} disabled={disabled} />} items={rowMenu(move)} />
          </span>
        </li>)}
      </ul> : leg ? <div className="jb-empty" data-tone="missing">
        <Icon name="car" size="md" />
        <div><strong>No transport from {leg.from} to {leg.to}</strong><p>Add the car, flight or train for this move.</p></div>
        <Button size="sm" variant="secondary" leadingIcon="plus" disabled={disabled} onClick={() => { flush(); props.onAddTransport(); }}>Add transport</Button>
      </div> : <p className="jb-quiet">Nothing booked. Add a transfer if the day needs one.</p>}
    </section>

    <div ref={bar} className="jb-quick" role="toolbar" aria-label={`Add to day ${index + 1}`} data-compact={compact || undefined}>
      <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled} onClick={addLine}>Plan line</Button>
      {([
        !lastDay && { icon: "bed", label: "Hotel", add: props.onAddHotel },
        { icon: "car", label: "Transport", add: props.onAddTransport },
        { icon: "compass", label: "Activity", add: props.onAddActivity },
      ] as (false | { icon: IconName; label: string; add: () => void })[]).map((item) => item && (compact
        ? <IconButton key={item.label} size="sm" variant="ghost" icon={item.icon} label={`Add ${item.label.toLowerCase()}`} disabled={disabled}
          onClick={() => { flush(); item.add(); }} />
        : <Button key={item.label} size="sm" variant="ghost" leadingIcon={item.icon} disabled={disabled} onClick={() => { flush(); item.add(); }}>{item.label}</Button>))}
    </div>

    {photoPicker && <Modal open title="Add a photo" description="Upload a photo or choose one from your media."
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        requestAnimationFrame(() => (document.querySelector<HTMLElement>(".jb-photo-add button")
          ?? document.querySelector<HTMLElement>(".jb-photos li:last-child button"))?.focus());
      }}
      onOpenChange={(open) => { if (!open) setPhotoPicker(false); }} footer={<Button onClick={() => setPhotoPicker(false)}>Close</Button>}>
      <MediaInventory label="Day photo" value="" onChange={(src) => {
        if (src && !draft.photos.some((photo) => photo.src === src)) change({ photos: [...draft.photos, { kind: "photo" as const, src }].slice(0, maxDayPhotos) });
        setPhotoPicker(false);
      }} />
    </Modal>}
  </article>;
}

/** Services on a day that belong to the day plan (activities, meals, extras), for counts elsewhere. */
export const planServices = (day: PlannerDay) => day.services.filter((service) => !isTransport(service) && service.type !== "Stay");
