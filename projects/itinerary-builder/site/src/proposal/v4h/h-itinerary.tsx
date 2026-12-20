// V4 · H Itinerary tab, laid out like the live Paryatech builder: a day strip, option switch and actions above
// numbered days; each day shows what the customer will read (intro, timed plan, photos, tonight's stay) and ends
// with "Add to Day N", "Add hotel" and "+ Block". After the days: Add day, Whole trip and Needs attention.
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, Icon, IconButton, Menu, SegmentedControl, StatusChip, TextLink, type MenuItem } from "@paryatech/ui";
import { dateAt, type PlannerDay } from "../direction-model";
import { details, lineAmount, rateState, type OperationalProposal } from "../l-model";
import type { Service } from "../model";
import { orderedServices } from "../service-order";
import { continuingStays, dayDateLabel, ServiceCard, stayDetails } from "../v4-itinerary";
import { forkService, mergeTierGroup, proposalForTier, tiersOf } from "../v4b/tiers-model";
import { participantLabel } from "../v4b/v4b-participants";
import { useStaffOptions } from "../v4b/v4b-tier-switcher";
import { isVariantJ } from "../variant";
import { AddHotelModal, OptionMarker, OptionsHeaderControls, StayHotelControls, optionMenuItems, sameInAllOptions, useHotelDirectory } from "../v4j";
import { dayPhotos, isPlanService, nightRanges, planEntries } from "./day-plan";
import "./h-itinerary.css";

export interface HItineraryProps {
  p: OperationalProposal;
  disabled: boolean;
  /** Opens the H day editor (full page). `block` adds an empty plan line and focuses it. */
  onEditDay: (day: PlannerDay, options?: { block?: boolean }) => void;
  onCopyDay: (day: PlannerDay) => void;
  onMoveDay: (day: PlannerDay, position: number) => void;
  onRemoveDay: (day: PlannerDay) => void;
  onAddDay: () => void;
  /** "Add a service" for a day, optionally narrowed to a type. */
  onAdd: (type: string, dayId: string) => void;
  /** G's "Find a stay" for a day. */
  onAddHotel: (dayId: string) => void;
  onEdit: (day: PlannerDay, service: Service) => void;
  onRefreshRate: (service: Service) => void;
  onImage: (day: PlannerDay, service: Service) => void;
  onRemove: (day: PlannerDay, service: Service) => void;
  onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
  onManageOptions: () => void;
  onEditTrip: () => void;
  onCosting: () => void;
  onTemplate: () => void;
  onCustomerView: () => void;
  onEditFork?: (proposal: OperationalProposal, day: PlannerDay, service: Service) => void;
}

const two = (n: number) => String(n).padStart(2, "0");

/** The night a stay covers after each day (index = day index), for one option's view. */
function tonightByDay(view: OperationalProposal) {
  const continuing = continuingStays(view);
  return view.days.map((day, index) => {
    if (index === view.days.length - 1) return null;
    const starting = day.services.find((service) => service.type === "Stay" && !service.optional);
    if (starting) {
      const { nights } = stayDetails(view, starting);
      return { service: starting, night: 1, nights };
    }
    return continuing[index][0] ?? null;
  });
}

export interface AttentionItem {
  id: string;
  label: string;
  action?: { label: string; run: () => void };
}

export function HItinerary(props: HItineraryProps) {
  const { p, disabled, onEditDay, onCopyDay, onMoveDay, onRemoveDay, onAddDay, onAdd, onAddHotel, onEdit, onPatch } = props;
  const { tier, options, setSelected } = useStaffOptions(p);
  const tiers = useMemo(() => tiersOf(p), [p]);
  const [allOptions, setAllOptions] = useState(false);
  const showAll = allOptions && options.length > 1;
  const view = useMemo(() => showAll ? p : proposalForTier(p, tier.id), [p, showAll, tier.id]);
  const tonight = useMemo(() => tonightByDay(view), [view]);
  const [activeDay, setActiveDay] = useState(p.days[0]?.id);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [merge, setMerge] = useState<Service>();
  // V4 · J: the simple Add hotel modal, options made obvious, and hotel status and contact on every stay.
  const j = isVariantJ();
  const hotels = useHotelDirectory();
  const [jHotel, setJHotel] = useState<{ dayId: string; replaceId?: string; optionId?: string }>();
  const addHotel = j ? (dayId: string) => setJHotel({ dayId }) : onAddHotel;
  const plan = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLOListElement>(null);

  // The day strip follows the last day whose top has passed just below the sticky toolbar.
  useEffect(() => {
    const root = plan.current;
    if (!root) return;
    let scroller: HTMLElement | null = root.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const target: HTMLElement | Window = scroller ?? window;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const toolbar = root.parentElement?.querySelector(".h-toolbar")?.getBoundingClientRect();
      const line = (toolbar?.bottom ?? 0) + 48;
      let current: string | undefined;
      for (const day of root.querySelectorAll<HTMLElement>("[data-day-id]")) {
        if (!current || day.getBoundingClientRect().top <= line) current = day.dataset.dayId;
        else break;
      }
      if (current) setActiveDay(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => { target.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [p.days]);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-strip-day="${activeDay}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeDay]);

  const goToDay = (id: string) => {
    setActiveDay(id);
    const target = document.getElementById(`h-day-${id}`);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    target?.focus({ preventScroll: true });
  };

  const move = (day: PlannerDay, to: number) => {
    if (to < 0 || to >= p.days.length) return;
    onMoveDay(day, to);
    requestAnimationFrame(() => document.getElementById(`h-drag-${day.id}`)?.focus());
  };
  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>, day: PlannerDay, index: number) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    move(day, index + (event.key === "ArrowUp" ? -1 : 1));
  };
  const onDrop = (event: DragEvent<HTMLElement>, index: number) => {
    event.preventDefault();
    const day = p.days.find(({ id }) => id === dragging);
    setDragging(null);
    setDropAt(null);
    if (day) move(day, index);
  };

  const attention = needsAttention(p, tiers, { ...props, onAddHotel: addHotel });

  function tierActions(day: PlannerDay, service: Service): MenuItem[] {
    if (j) return optionMenuItems(p, service, {
      disabled, onPatch, onMerge: setMerge,
      onForked: (next, copy, forTier) => {
        if (copy.type === "Stay") { setAllOptions(false); setSelected(forTier.id); setJHotel({ dayId: day.id, replaceId: copy.id }); return; }
        const nextDay = next.days.find(({ id }) => id === day.id);
        if (nextDay) props.onEditFork?.(next, nextDay, copy);
      },
    });
    if (options.length < 2 || disabled) return [];
    const membership = service.tierIds ?? options.map(({ id }) => id);
    const actions: MenuItem[] = [];
    if (membership.length > 1 && props.onEditFork && !showAll) actions.push({ id: "fork", label: `Make different for ${tier.name}`, icon: "duplicate", onSelect: () => {
      const result = forkService(p, service.id, tier.id);
      onPatch(result.proposal, `Made ${service.title} different for ${tier.name}`);
      const nextDay = result.proposal.days.find(({ id }) => id === day.id);
      if (nextDay) props.onEditFork?.(result.proposal, nextDay, result.service);
    } });
    if (service.tierIds) actions.push({ id: "merge", label: "Use this in every option", icon: "copy", onSelect: () => setMerge(service) });
    return actions;
  }

  const optionTabs = [{ value: "all", label: "All options" },
    ...options.map(({ id, name }) => ({ value: id, label: name }))];
  const lastDay = p.days.length;
  const mergedSiblings = merge?.tierGroup ? p.days.flatMap(({ services }) => services).filter(({ id, tierGroup }) => id !== merge.id && tierGroup === merge.tierGroup) : [];

  return <section className="h-itinerary" aria-label="Day by day itinerary">
    <div className="h-toolbar">
      <nav className="h-strip" aria-label="Days">
        <ol ref={strip}>
          {p.days.map((day, index) => <li key={day.id}>
            <button type="button" data-strip-day={day.id} aria-current={activeDay === day.id ? "location" : undefined}
              aria-label={`Day ${index + 1}${day.location ? `, ${day.location}` : ""}`} onClick={() => goToDay(day.id)}>
              <span className="h-strip-number">{index + 1}</span>
              <span className="h-strip-place">{day.location || "Place not set"}</span>
            </button>
          </li>)}
        </ol>
        {p.days.length > 3 && <Menu trigger={<Button size="sm" variant="ghost" trailingIcon="chevron-down">More days</Button>}
          items={p.days.map((day, index) => ({ id: day.id, label: `Day ${index + 1} · ${day.location || "Place not set"}`,
            description: day.title || undefined, onSelect: () => goToDay(day.id) }))} />}
      </nav>
      <div className="h-toolbar-actions">
        {options.length > 1 && <SegmentedControl aria-label="Show option" size="sm" options={optionTabs}
          value={showAll ? "all" : tier.id}
          onValueChange={(value) => {
            if (value === "all") setAllOptions(true);
            else { setAllOptions(false); setSelected(value); }
          }} />}
        {j ? <OptionsHeaderControls proposal={p} disabled={disabled} onChange={onPatch}
          onAdded={(tierId) => { setAllOptions(false); setSelected(tierId); }} />
          : <Button size="sm" variant="ghost" leadingIcon="sliders" disabled={disabled} onClick={props.onManageOptions}>
            Manage options ({tiers.length})
          </Button>}
        <Menu trigger={<Button size="sm" variant="ghost" leadingIcon="more-horizontal">Itinerary actions</Button>}
          items={[
            { id: "trip", label: "Edit route and trip details…", icon: "route", disabled, onSelect: props.onEditTrip },
            { id: "add-day", label: "Add a day", icon: "plus", disabled: disabled || p.days.length >= 60, onSelect: onAddDay },
            { id: "costing", label: "Open costing", icon: "receipt", onSelect: props.onCosting },
            { id: "template", label: "Choose customer template…", icon: "file-text", onSelect: props.onTemplate },
          ]} />
        <Button size="sm" variant="secondary" leadingIcon="eye" onClick={props.onCustomerView}>Customer view</Button>
      </div>
    </div>

    <div className="h-days" ref={plan}>
      {p.days.map((day, index) => {
        const shown = view.days[index] ?? day;
        const date = dateAt(p.start, index);
        const services = orderedServices(shown.services, day.serviceOrder);
        const entries = planEntries(day.plan, services.filter(isPlanService));
        const photos = dayPhotos(day);
        const stay = tonight[index];
        const gStay = stay && p.gStays?.[stay.service.id];
        const written = day.description?.trim() || entries.length || photos.length;
        const optionOnly = (service: Service) => options.length > 1 && service.tierIds?.length === 1
          ? `${options.find(({ id }) => id === service.tierIds![0])?.name ?? tier.name} only` : undefined;
        return <article key={day.id} id={`h-day-${day.id}`} data-day-id={day.id} tabIndex={-1} className="h-day"
          aria-label={`Day ${index + 1}, ${dayDateLabel(date)}`} data-dragging={dragging === day.id || undefined}
          data-drop={dropAt === index && dragging !== day.id ? (p.days.findIndex(({ id }) => id === dragging) < index ? "after" : "before") : undefined}
          onDragOver={(event) => { if (dragging) { event.preventDefault(); setDropAt(index); } }}
          onDrop={(event) => onDrop(event, index)}>
          <header className="h-day-head">
            <span className="h-day-numeral" aria-hidden="true">{two(index + 1)}</span>
            <div className="h-day-heading">
              <p className="h-day-meta"><strong>Day {index + 1}</strong><span>{dayDateLabel(date, ", ")}</span>
                {day.location && <span>{day.location}</span>}</p>
              <h3><button type="button" className="h-day-title" disabled={disabled} onClick={() => onEditDay(day)}
                aria-label={`Edit day ${index + 1}: ${day.title || "Untitled day"}`}>
                {day.title || <span className="h-placeholder">Add a title for this day</span>}
              </button></h3>
            </div>
            <div className="h-day-tools">
              {p.days.length > 1 && <IconButton id={`h-drag-${day.id}`} icon="grip" variant="ghost" size="sm" disabled={disabled}
                label={`Move day ${index + 1}. Drag, or use the up and down arrow keys`} draggable={!disabled}
                onDragStart={(event) => { setDragging(day.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", day.id); }}
                onDragEnd={() => { setDragging(null); setDropAt(null); }}
                onKeyDown={(event) => onHandleKey(event, day, index)} />}
              <Menu trigger={<IconButton icon="more-horizontal" label={`Actions for day ${index + 1}`} variant="ghost" size="sm" disabled={disabled} />}
                items={[
                  { id: "edit", label: "Edit day", icon: "pencil", onSelect: () => onEditDay(day) },
                  { id: "copy", label: "Copy day", icon: "copy", disabled: p.days.length >= 60, onSelect: () => onCopyDay(day) },
                  { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: index === 0, onSelect: () => move(day, index - 1) },
                  { id: "later", label: "Move later", icon: "arrow-down", disabled: index === p.days.length - 1, onSelect: () => move(day, index + 1) },
                  { id: "remove", label: "Remove day", icon: "trash", destructive: true, onSelect: () => onRemoveDay(day) },
                ]} />
            </div>
          </header>

          <div className="h-day-body">
            {day.description?.trim() && <p className="h-day-intro">{day.description}</p>}
            {entries.length > 0 && <ol className="h-plan" aria-label={`Day ${index + 1} plan`}>
              {entries.map((entry) => <li key={entry.id}>
                <span className="h-plan-time">{entry.time || "—"}</span>
                <div><strong>{entry.title}</strong>{entry.description && <p>{entry.description}</p>}</div>
              </li>)}
            </ol>}
            {photos.length > 0 && <ul className="h-photos" aria-label={`Day ${index + 1} photos`}>
              {photos.slice(0, 4).map((photo, n) => <li key={photo.src}>
                <img src={photo.kind === "photo" ? photo.src : photo.poster} alt={n === 0 ? `Main photo for day ${index + 1}` : ""} loading="lazy" />
                {n === 3 && photos.length > 4 && <span className="h-photos-more">+{photos.length - 4}</span>}
              </li>)}
            </ul>}
            {!written && <p className="h-muted">Nothing the customer can read yet. Add an intro, plan lines and photos.</p>}
            {index < lastDay - 1 && <p className="h-tonight">
              <Icon name="bed" size="sm" />
              {stay ? <>
                <span>Tonight</span>
                <TextLink onClick={() => onEdit(p.days.find(({ services: s }) => s.some(({ id }) => id === stay.service.id)) ?? day, stay.service)}>{stay.service.title}</TextLink>
                {stay.nights > 1 && <span className="h-muted">Night {stay.night} of {stay.nights}</span>}
                {gStay && <StatusChip tone="neutral" size="sm" dot={false}>{gStay.offer.hotel.city}</StatusChip>}
              </> : <span className="h-muted">No stay tonight</span>}
            </p>}
            {services.length > 0 && <div className="h-services" data-j={j || undefined}>
              <p className="h-services-label">Booked for this day</p>
              <ul className="v4-cards">
                {services.map((service) => <ServiceCard key={service.id} p={p} service={service} disabled={disabled}
                  onEdit={() => onEdit(day, service)} onRefreshRate={() => props.onRefreshRate(service)}
                  onImage={() => props.onImage(day, service)} onRemove={() => props.onRemove(day, service)}
                  tierLabel={j ? undefined : optionOnly(service)} participants={participantLabel(p, service)}
                  extraActions={tierActions(day, service)}
                  {...(j && {
                    detail: <OptionMarker proposal={p} service={service} />,
                    trailing: <StayHotelControls proposal={p} service={service} hotels={hotels} onPatch={onPatch} disabled={disabled} />,
                    hideHotelStatus: true,
                  })} />)}
              </ul>
            </div>}
          </div>

          <footer className="h-day-actions">
            <Button size="sm" variant="secondary" leadingIcon="search" disabled={disabled} onClick={() => onAdd("All types", day.id)}>Add to Day {index + 1}</Button>
            {index < lastDay - 1 && <Button size="sm" variant="ghost" leadingIcon="bed" disabled={disabled} onClick={() => addHotel(day.id)}>Add hotel</Button>}
            <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled} onClick={() => onEditDay(day, { block: true })}>Block</Button>
          </footer>
        </article>;
      })}
      <Button className="h-add-day" variant="secondary" leadingIcon="plus" disabled={disabled || p.days.length >= 60} onClick={onAddDay}>
        Add Day {p.days.length + 1}
      </Button>
    </div>

    <WholeTrip p={p} disabled={disabled} onAdd={onAdd} onEdit={onEdit} onCosting={props.onCosting} />

    <section className="h-attention" aria-labelledby="h-attention-title">
      <h3 id="h-attention-title">Needs attention {attention.length > 0 && <span className="h-count">{attention.length}</span>}</h3>
      {attention.length === 0 ? <p className="h-muted"><Icon name="check" size="sm" /> Every option has a stay each night, priced services and a story for every day.</p>
        : <ul>{attention.map((item) => <li key={item.id}>
          <span className="h-attention-icon"><Icon name="alert-triangle" size="sm" /></span>
          <span>{item.label}</span>
          {item.action && !disabled && <TextLink onClick={item.action.run}>{item.action.label}</TextLink>}
        </li>)}</ul>}
    </section>
    {merge && <ConfirmDialog open title={`Use ${merge.title} in every option?`} confirmLabel="Use in every option" tone="primary"
      description={mergedSiblings.length ? `${mergedSiblings.map(({ title }) => title).join(", ")} will be removed from the other options.` : "This service will appear in every option."}
      onOpenChange={(open) => { if (!open) setMerge(undefined); }} onConfirm={() => onPatch(j ? sameInAllOptions(p, merge.id) : mergeTierGroup(p, merge.id), `Used ${merge.title} in every option`)} />}
    {jHotel && <AddHotelModal key={jHotel.dayId + (jHotel.replaceId ?? "")} proposal={p} dayId={jHotel.dayId} replaceId={jHotel.replaceId}
      selectedOptionId={showAll ? undefined : tier.id} onClose={() => setJHotel(undefined)}
      onMatchByRooms={(dayId) => onAddHotel(dayId)}
      onSave={(next, message) => { onPatch(next, message); setJHotel(undefined); }} />}
  </section>;
}

/** Trip-wide services: visas and flights (the only trip-level services the model has) and the trip's pricing. */
function WholeTrip({ p, disabled, onAdd, onEdit, onCosting }: Pick<HItineraryProps, "p" | "disabled" | "onAdd" | "onEdit" | "onCosting">) {
  const tripWide = p.days.flatMap((day, index) => day.services.filter(({ type }) => type === "Visa" || type === "Flight")
    .map((service) => ({ day, index, service })));
  const first = p.days[0];
  const tax = p.pricing?.taxPercent;
  return <section className="h-whole" aria-labelledby="h-whole-title">
    <h3 id="h-whole-title">Whole trip</h3>
    <ul className="h-whole-rows">
      {tripWide.map(({ day, index, service }) => <li key={service.id}>
        <Icon name={service.type === "Visa" ? "passport" : "plane"} size="sm" />
        <button type="button" className="h-link-row" disabled={disabled} onClick={() => onEdit(day, service)}>
          <strong>{service.title}</strong><span className="h-muted">{service.type} · Day {index + 1}</span>
        </button>
        {rateState(p, service) === "Unpriced" ? <span className="h-muted">Rate needed</span> : <span className="h-money">{formatMoney(lineAmount(p, service))}</span>}
      </li>)}
      <li>
        <Icon name="receipt" size="sm" />
        <span className="h-link-row"><strong>Markup and tax</strong>
          <span className="h-muted">{p.pricing ? `${p.pricing.marginPercent}% markup · ${tax ?? 0}% tax` : "Set in Costing"}</span></span>
        <TextLink onClick={onCosting}>Open costing</TextLink>
      </li>
    </ul>
    {first && <div className="h-whole-actions">
      <Button size="sm" variant="ghost" leadingIcon="passport" disabled={disabled} onClick={() => onAdd("Visa", first.id)}>Add visa</Button>
      <Button size="sm" variant="ghost" leadingIcon="plane" disabled={disabled} onClick={() => onAdd("Flight", first.id)}>Add flight</Button>
    </div>}
  </section>;
}

const format = createFormatters();
const formatMoney = (value: number) => format.money(value, { minimumFractionDigits: 0 });

/**
 * The live builder's "Needs attention", from our readiness rules: for each option, the nights without a stay and
 * an option with nothing to price; then services that still need a rate and days the customer can't read yet.
 */
export function needsAttention(p: OperationalProposal, tiers: ReturnType<typeof tiersOf>,
  actions: Pick<HItineraryProps, "onAddHotel" | "onAdd" | "onCosting" | "onEditDay">): AttentionItem[] {
  const items: AttentionItem[] = [];
  const hotels = details(p).coverage.hotels;
  for (const tier of tiers) {
    const prefix = tiers.length > 1 ? `${tier.name}: ` : "";
    const view = proposalForTier(p, tier.id);
    const included = view.days.flatMap(({ services }) => services).filter(({ optional }) => !optional);
    if (!included.length) {
      items.push({ id: `${tier.id}-empty`, label: prefix ? `${prefix}add a service to price this option` : "Add a service to price this trip",
        action: p.days[0] ? { label: "Add a service", run: () => actions.onAdd("All types", p.days[0].id) } : undefined });
    }
    if (hotels && view.days.length > 1) {
      const tonight = tonightByDay(view);
      const open = tonight.slice(0, -1).flatMap((stay, index) => stay ? [] : [index + 1]);
      for (const range of nightRanges(open)) {
        const day = p.days[range.from - 1];
        items.push({ id: `${tier.id}-stay-${range.from}`, label: prefix + range.label,
          action: { label: "Add stay", run: () => actions.onAddHotel(day.id) } });
      }
    }
  }
  const unpriced = p.days.flatMap(({ services }) => services).filter((service) => !service.optional && rateState(p, service) === "Unpriced");
  if (unpriced.length) items.push({ id: "rates", label: `${unpriced.length} ${unpriced.length === 1 ? "service needs" : "services need"} a rate`,
    action: { label: "Open costing", run: actions.onCosting } });
  p.days.forEach((day, index) => {
    const missing = [!day.location.trim() && "a place", !day.title.trim() && "a title",
      !day.description?.trim() && !day.plan?.length && "an intro or plan"].filter(Boolean);
    if (missing.length) items.push({ id: `day-${day.id}`, label: `Day ${index + 1} needs ${new Intl.ListFormat("en").format(missing as string[])}`,
      action: { label: "Edit day", run: () => actions.onEditDay(day) } });
  });
  return items;
}
