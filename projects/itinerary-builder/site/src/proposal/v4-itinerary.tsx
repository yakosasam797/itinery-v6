// V4 itinerary: a pinned day rail beside the day-by-day plan, with tabs that narrow the
// plan to one kind of arrangement (stays, transfers, activities, meals).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, CountBadge, Icon, IconButton, Menu, MoneyCell, SegmentedControl, StatusChip, TextLink, Tooltip, type IconName, type MenuItem } from "@paryatech/ui";
import { isCivilDate } from "../supply/dates";
import { dateAt, type PlannerDay } from "./direction-model";
import { InlineDayTitle } from "./inline-day-title";
import { lineAmount, rateState, type OperationalProposal } from "./l-model";
import type { Service } from "./model";
import { orderedServices } from "./service-order";
import { rateCardTestHref, v4RateCardUpdated, v4RateFor, v4RateIssue } from "./v4-rate-quotes";
import { forkService, mergeTierGroup } from "./v4b/tiers-model";
import { participantLabel } from "./v4b/v4b-participants";
import { StaffOptionControls, useStaffOptions } from "./v4b/v4b-tier-switcher";
import { isVariantG } from "./variant";
import { GStayStatusChip } from "./v4g-ui/stay-status";
import "./v4-itinerary.css";

type CategoryId = "all" | "stay" | "transfer" | "activity" | "meal" | "other";
interface Category {
  id: CategoryId;
  label: string;
  icon: IconName;
  /** Service type added from this tab. */
  add?: string;
  /** "Add a stay" / "No stays on this day". */
  one?: string;
  many?: string;
}

const categories: Category[] = [
  { id: "all", label: "Day plan", icon: "calendar" },
  { id: "stay", label: "Stays", icon: "bed", add: "Stay", one: "stay", many: "stays" },
  { id: "transfer", label: "Transfers", icon: "car", add: "Transfer", one: "transfer", many: "transfers" },
  { id: "activity", label: "Activities", icon: "compass", add: "Experience", one: "activity", many: "activities" },
  { id: "meal", label: "Meals", icon: "utensils", add: "Meal", one: "meal", many: "meals" },
  { id: "other", label: "Other", icon: "ticket", add: "Extra", one: "other service", many: "other services" },
];

export const typeIcons: Record<string, IconName> = {
  Stay: "bed", Transfer: "car", Flight: "plane", Train: "train", Ferry: "ship",
  Experience: "compass", Meal: "utensils", Visa: "passport", Extra: "ticket",
};
const typeLabels: Record<string, string> = { Experience: "Activity" };

export function categoryOf(type: string): Exclude<CategoryId, "all"> {
  if (type === "Stay") return "stay";
  if (["Transfer", "Flight", "Train", "Ferry"].includes(type)) return "transfer";
  if (type === "Experience") return "activity";
  if (type === "Meal") return "meal";
  return "other";
}

/** One tile per service type, in the order the day first uses it. */
function tiles(services: Service[]) {
  const order: string[] = [];
  const count: Record<string, number> = {};
  services.forEach((s) => {
    if (!count[s.type]) order.push(s.type);
    count[s.type] = (count[s.type] || 0) + 1;
  });
  return order.map((type) => ({ type, n: count[type] }));
}

const dates = createFormatters();
export function dayDateLabel(iso: string, separator = " ") {
  return isCivilDate(iso)
    ? dates.longDate(iso).slice(0, 3) + separator + dates.dayMonth(iso)
    : "Date not set";
}

export function stayDetails(p: OperationalProposal, service: Service) {
  const request = v4RateFor(p, service)?.pin?.request;
  if (request?.kind === "stay") return { nights: request.nights, rooms: request.rooms };
  const selection = p.l?.selections[service.id];
  return {
    nights: selection ? Math.max(1, selection.endDay - selection.startDay) : 1,
    rooms: p.rooms ?? (p.l?.rooms.length || p.operations?.rooms.length || 1),
  };
}

export function continuingStays(p: OperationalProposal) {
  const days = p.days.map(() => [] as { service: Service; night: number; nights: number }[]);
  p.days.forEach(({ services }, checkIn) => {
    for (const service of services) {
      if (service.type !== "Stay" || service.optional) continue;
      const { nights } = stayDetails(p, service);
      for (let offset = 1; offset < nights && checkIn + offset < days.length; offset++)
        days[checkIn + offset].push({ service, night: offset + 1, nights });
    }
  });
  return days;
}

const staying = ({ night, nights }: { night: number; nights: number }) => "Staying · night " + night + " of " + nights;

export function V4Itinerary({
  p,
  disabled,
  onDay,
  onCopyDay,
  onMoveDay,
  onRemoveDay,
  onTitle,
  onAddDay,
  onAdd,
  onEdit,
  onRefreshRate,
  onImage,
  onRemove,
  onPatch,
  onManage,
  onEditFork,
}: {
  p: OperationalProposal;
  disabled: boolean;
  onDay: (day: PlannerDay, trigger: HTMLButtonElement) => void;
  onCopyDay: (day: PlannerDay) => void;
  onMoveDay: (day: PlannerDay, position: number) => void;
  onRemoveDay: (day: PlannerDay) => void;
  onTitle: (day: PlannerDay, title: string) => void;
  onAddDay: (trigger: HTMLButtonElement) => void;
  onAdd: (type: string, dayId: string) => void;
  onEdit: (day: PlannerDay, service: Service) => void;
  onRefreshRate: (service: Service) => void;
  onImage: (day: PlannerDay, service: Service) => void;
  onRemove: (day: PlannerDay, service: Service) => void;
  onPatch?: (patch: Partial<OperationalProposal>, event: string) => void;
  onManage?: () => void;
  onEditFork?: (proposal: OperationalProposal, day: PlannerDay, service: Service) => void;
}) {
  const { tier, view, options, isB, setSelected } = useStaffOptions(p);
  const [merge, setMerge] = useState<Service>();
  const [selectedPart, setTab] = useState<CategoryId>(() => {
    try {
      const saved = sessionStorage.getItem("parya.m.itinerary-tab");
      return categories.some((c) => c.id === saved) ? (saved as CategoryId) : "all";
    } catch {
      return "all";
    }
  });
  const [activeDay, setActiveDay] = useState(p.days[0]?.id);
  const plan = useRef<HTMLDivElement>(null);
  const partsScroll = useRef<HTMLDivElement>(null);
  const staysByDay = continuingStays(view);

  const counts = useMemo(() => {
    const result: Record<CategoryId, number> = { all: p.days.length, stay: 0, transfer: 0, activity: 0, meal: 0, other: 0 };
    view.days.forEach((d) => d.services.forEach((s) => (result[categoryOf(s.type)] += 1)));
    return result;
  }, [view.days]);

  const tab = counts[selectedPart] > 0 ? selectedPart : "all";
  const category = categories.find((c) => c.id === tab)!;

  useEffect(() => {
    const scroller = partsScroll.current;
    const strip = scroller?.parentElement;
    const control = scroller?.firstElementChild;
    if (!scroller || !strip || !control) return;
    const updateFade = () => {
      strip.toggleAttribute("data-scroll-end", scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1);
    };
    const revealPart = () => {
      const selected = control.querySelector(`[data-value="${tab}"]`);
      if (selected && scroller.clientWidth < scroller.scrollWidth) {
        const bounds = scroller.getBoundingClientRect();
        const item = selected.getBoundingClientRect();
        const padding = parseFloat(getComputedStyle(scroller).scrollPaddingRight) || 0;
        if (item.left < bounds.left) scroller.scrollLeft += item.left - bounds.left;
        else if (item.right > bounds.right - padding) scroller.scrollLeft += item.right - bounds.right + padding;
      }
      updateFade();
    };
    const resize = new ResizeObserver(revealPart);
    resize.observe(scroller);
    resize.observe(control);
    scroller.addEventListener("scroll", updateFade, { passive: true });
    revealPart();
    return () => {
      resize.disconnect();
      scroller.removeEventListener("scroll", updateFade);
    };
  }, [isB, tab]);

  const choose = (next: string) => {
    setTab(next as CategoryId);
    try {
      sessionStorage.setItem("parya.m.itinerary-tab", next);
    } catch {
      /* The tab still changes for this visit. */
    }
  };

  // Highlight the last day whose top has passed just below the pinned tabs.
  useEffect(() => {
    const root = plan.current;
    if (!root) return;
    let scroller: HTMLElement | null = root.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const target: HTMLElement | Window = scroller || window;
    let frame = 0;
    const measure = () => {
      frame = 0;
      // Below the pinned tabs and, on phones, the pinned day strip.
      const rail = root.parentElement?.querySelector(".v4-rail")?.getBoundingClientRect();
      const horizontal = rail && rail.width > rail.height * 2;
      const line = horizontal ? rail.bottom + 96 : (scroller ? scroller.getBoundingClientRect().top : 0) + 140;
      const sections = [...root.querySelectorAll<HTMLElement>("[data-day-id]")];
      let current = sections[0]?.dataset.dayId;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= line) current = section.dataset.dayId;
        else break;
      }
      // At the very bottom, the last day only wins once it fills most of the view.
      const atEnd = scroller && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      const last = sections.at(-1);
      if (atEnd && scroller && last) {
        const view = scroller.getBoundingClientRect();
        if (last.getBoundingClientRect().top < view.bottom - view.height * 0.4) current = last.dataset.dayId;
      }
      if (current) setActiveDay(current);
      if (horizontal && current)
        root.parentElement
          ?.querySelector<HTMLElement>(`.v4-rail [data-rail-day="${current}"]`)
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [p.days, tab]);

  const goToDay = (id: string, smooth = true) => {
    setActiveDay(id);
    const target = document.getElementById(`v4-day-${id}`);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduce || !smooth ? "auto" : "smooth", block: "start" });
    target?.focus({ preventScroll: true });
  };

  // A day-plan tile opens its part and lands on the same day.
  const pendingDay = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingDay.current;
    if (!id) return;
    pendingDay.current = null;
    requestAnimationFrame(() => goToDay(id, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const openPart = (part: CategoryId, dayId: string) => {
    pendingDay.current = dayId;
    if (part === tab) goToDay(dayId, false);
    else choose(part);
  };

  const tabs = categories
    .filter(({ id }) => id === "all" || counts[id] > 0)
    .map(({ id, label, icon }) => ({ value: id, label, icon, count: id === "all" ? undefined : counts[id] }));

  function tierActions(day: PlannerDay, service: Service): MenuItem[] {
    if (options.length < 2 || !onPatch || disabled) return [];
    const membership = service.tierIds ?? options.map(({ id }) => id);
    const actions: MenuItem[] = [];
    if (membership.length > 1 && onEditFork) actions.push({ id: "fork", label: `Make different for ${tier.name}`, icon: "duplicate", onSelect: () => {
      const result = forkService(p, service.id, tier.id);
      onPatch(result.proposal, `Made ${service.title} different for ${tier.name}`);
      const nextDay = result.proposal.days.find(({ id }) => id === day.id);
      if (nextDay) onEditFork(result.proposal, nextDay, result.service);
    } });
    if (service.tierIds) actions.push({ id: "merge", label: "Use this in every option", icon: "copy", onSelect: () => setMerge(service) });
    if (!service.tierGroup) {
      const place = (ids: string[]) => onPatch({ days: p.days.map((item) => item.id === day.id ? { ...item, services: item.services.map((row) => row.id === service.id
        ? { ...row, tierIds: ids.length === options.length ? undefined : ids } : row) } : item) }, "Changed service options");
      actions.push(...options.filter(({ id }) => !membership.includes(id)).map(({ id, name }) => ({ id: `include-${id}`, label: `Also include in ${name}`, onSelect: () => place([...membership, id]) })));
      if (membership.length > 1) actions.push({ id: "exclude", label: `Remove from ${tier.name}`, onSelect: () => place(membership.filter((id) => id !== tier.id)) });
    }
    return actions;
  }

  const mergedSiblings = merge?.tierGroup ? p.days.flatMap(({ services }) => services).filter(({ id, tierGroup }) => id !== merge.id && tierGroup === merge.tierGroup) : [];
  const recommended = options.find((option) => option.recommended);
  const parts = <SegmentedControl className="v4-parts" aria-label="Show itinerary part"
    size="toolbar" options={tabs} value={tab} onValueChange={choose} />;

  return (
    <section className="v4-itinerary" data-variant={isB ? "B" : undefined} aria-label="Day by day itinerary">
      <div className="v4-layout">
        <nav className="v4-rail" aria-label="Days">
          <ol>
            {p.days.map((d, index) => {
              const date = dateAt(p.start, index);
              const differences = recommended ? options.filter(({ id }) =>
                d.services.some(({ tierIds }) => tierIds && tierIds.includes(id) !== tierIds.includes(recommended.id)))
                .map(({ name }) => name) : [];
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    data-rail-day={d.id}
                    aria-current={activeDay === d.id ? "location" : undefined}
                    onClick={() => goToDay(d.id)}
                  >
                    <span className="v4-rail-node" aria-hidden="true" />
                    <span className="v4-rail-copy">
                      <strong>Day {index + 1}{differences.length > 0 && <Tooltip content={`Different in ${differences.join(", ")}`}>
                        <span className="v4b-rail-difference" role="img" aria-label={`Different in ${differences.join(", ")}`} />
                      </Tooltip>}</strong>
                      <small>
                        {dayDateLabel(date)}
                        {d.location ? `, ${d.location}` : ""}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <Button id="v4-add-day-wide" className="v4-add-day-wide" size="sm" variant="tertiary" leadingIcon="plus" disabled={disabled || p.days.length >= 60} onClick={(event) => onAddDay(event.currentTarget)}>
            Add day
          </Button>
          <IconButton id="v4-add-day-compact" className="v4-add-day-compact" size="sm" variant="ghost" icon="plus" label="Add day"
            disabled={disabled || p.days.length >= 60} onClick={(event) => onAddDay(event.currentTarget)} />
        </nav>

        <div className="v4-plan" ref={plan}>
          <div className="v4-parts-bar">
            {options.length > 1 && <StaffOptionControls proposal={p} options={options} selected={tier.id} onChange={setSelected} onPatch={onPatch} onManage={onManage} disabled={disabled} />}
            {isB ? <div className="v4b-parts-strip"><div className="v4b-parts-scroll" ref={partsScroll}>{parts}</div></div> : parts}
          </div>
          {p.days.map((d, index) => {
            const date = dateAt(p.start, index);
            const ongoing = staysByDay[index];
            const services = orderedServices(view.days[index].services, d.serviceOrder);
            const gFinder = isVariantG();
            const shown = tab === "all" ? services : services.filter((s) => categoryOf(s.type) === tab);
            const included = services.filter((s) => !s.optional);
            const missing = included.filter((s) => rateState(p, s) === "Unpriced");
            const known = included.filter((s) => rateState(p, s) !== "Unpriced");
            const subtotal = known.reduce((sum, s) => sum + lineAmount(p, s), 0);
            const firstMissing = missing[0];
            const previousLocation = p.days[index - 1]?.location;
            const defaultTitle = previousLocation && d.location && previousLocation !== d.location
              ? previousLocation + " → " + d.location : d.location;
            const firstFix = firstMissing && v4RateIssue(p, firstMissing).href;
            return (
              <article
                key={d.id}
                id={`v4-day-${d.id}`}
                data-day-id={d.id}
                className="v4-day"
                tabIndex={-1}
                aria-label={`Day ${index + 1}, ${dayDateLabel(date)}`}
              >
                <header className="v4-day-head">
                  <div className="v4-day-badge" aria-hidden="true">
                    <span>Day</span>
                    <strong>{index + 1}</strong>
                  </div>
                  <div className="v4-day-title" data-placeholder={!d.title && !defaultTitle || undefined}>
                    <p className="v4-day-date">
                      {dayDateLabel(date, ", ")}
                      <span>
                        <Icon name="map-pin" size="xs" />
                        {d.location || "Place not set"}
                      </span>
                    </p>
                    <InlineDayTitle
                      title={d.title || defaultTitle}
                      dayNumber={index + 1}
                      disabled={disabled}
                      onSave={(title) => onTitle(d, title)}
                    />
                  </div>
                  <div className="v4-day-side">
                    <span className="v4-day-subtotal">
                      {known.length ? <MoneyCell amount={subtotal} /> : <span aria-label="No priced services">—</span>}
                      {firstMissing && <Tooltip content={missing.length + (missing.length === 1 ? " service needs a rate" : " services need rates")}>
                        <TextLink className="v4-subtotal-missing" aria-label={missing.length + (missing.length === 1 ? " rate needed. Fix " : " rates needed. Fix ") + firstMissing.title}
                          href={firstFix} onClick={firstFix ? undefined : () => onEdit(d, firstMissing)}>
                          <CountBadge count={missing.length} tone="danger" />
                        </TextLink>
                      </Tooltip>}
                    </span>
                    <IconButton id={`v4-edit-day-${d.id}`} icon="pencil" label={`Edit day ${index + 1}`} variant="ghost" size="sm" disabled={disabled} onClick={(event) => onDay(view.days[index], event.currentTarget)} />
                    <Menu trigger={<IconButton icon="more-vertical" label={`Actions for day ${index + 1}`} variant="ghost" size="sm" disabled={disabled} />}
                      items={[
                        { id: "copy", label: "Copy day", icon: "copy", disabled: p.days.length >= 60, onSelect: () => onCopyDay(d) },
                        { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: index === 0, onSelect: () => onMoveDay(d, index - 1) },
                        { id: "later", label: "Move later", icon: "arrow-down", disabled: index === p.days.length - 1, onSelect: () => onMoveDay(d, index + 1) },
                        { type: "separator", id: "remove-separator" },
                        { id: "remove", label: "Remove day", icon: "trash", destructive: true, onSelect: () => onRemoveDay(d) },
                      ]} />
                  </div>
                </header>

                {tab === "all" && d.description ? <p className="v4-day-story">{d.description}</p> : null}

                {tab === "all" ? (
                  <ul className="v4-tiles" aria-label={`Planned on day ${index + 1}`}>
                    {tiles(services).map(({ type, n }) => {
                      const part = categoryOf(type);
                      const label = typeLabels[type] || type;
                      return (
                        <li key={type}>
                          <button
                            type="button"
                            className="v4-tile"
                            data-category={part}
                            aria-label={`${n} ${label.toLowerCase()}${n === 1 ? "" : "s"} on day ${index + 1}. Show in ${categories.find((c) => c.id === part)!.label}`}
                            onClick={() => openPart(part, d.id)}
                          >
                            <span className="v4-tile-icon" aria-hidden="true">
                              <Icon name={typeIcons[type] || "ticket"} />
                              {n > 1 ? <span className="v4-tile-count">{n}</span> : null}
                            </span>
                            <span className="v4-tile-label">{label}</span>
                          </button>
                        </li>
                      );
                    })}
                    {ongoing.map((stay) => (
                      <li key={stay.service.id}>
                        <button type="button" className="v4-tile v4-tile-staying" data-category="stay"
                          aria-label={stay.service.title + " · " + staying(stay)} onClick={() => openPart("stay", d.id)}>
                          <span className="v4-tile-icon" aria-hidden="true">
                            <Icon name="bed" />
                          </span>
                          <span className="v4-tile-label">Stay <span className="v4-stay-night">{stay.night}/{stay.nights}</span></span>
                        </button>
                      </li>
                    ))}
                    <li>
                      <IconButton icon="plus" label={`Add to day ${index + 1}`} variant="outline" size="sm"
                        disabled={disabled} onClick={() => onAdd("All types", d.id)} />
                    </li>
                    {gFinder && index < p.days.length - 1 && !ongoing.length && !services.some(({ type }) => type === "Stay") && <li>
                      <Button size="sm" variant="tertiary" leadingIcon="bed" disabled={disabled} onClick={() => onAdd("Stay", d.id)}>Find a stay</Button>
                    </li>}
                    {services.length || ongoing.length ? null : <li className="v4-tiles-empty">Nothing planned yet</li>}
                  </ul>
                ) : null}

                {tab !== "all" || (isB && shown.length > 0) ? (
                  <ul className="v4-cards" aria-label={`${category.label} on day ${index + 1}`}>
                    {shown.map((s) => (
                      <ServiceCard
                        key={s.id}
                        p={p}
                        service={s}
                        disabled={disabled}
                        onEdit={() => onEdit(d, s)}
                        onRefreshRate={() => onRefreshRate(s)}
                        onImage={() => onImage(d, s)}
                        onRemove={() => onRemove(d, s)}
                        tierLabel={options.length > 1 && s.tierIds?.length === 1 ? `${tier.name} only` : undefined}
                        participants={isB ? participantLabel(p, s) : undefined}
                        extraActions={tierActions(d, s)}
                      />
                    ))}
                    {tab === "stay" && ongoing.map((stay) => (
                      <li key={stay.service.id} className="v4-stay-continuation">
                        <Icon name="bed" size="sm" />
                        <strong>{stay.service.title}</strong>
                        <span>{staying(stay)}</span>
                      </li>
                    ))}
                    {tab !== "all" && (tab !== "stay" || !ongoing.length || shown.length > 0) && <li>
                      <Button className="v4-card-add" variant="tertiary" leadingIcon="plus" disabled={disabled}
                        onClick={() => onAdd(category.add || "All types", d.id)}>Add {category.one}</Button>
                    </li>}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
      {merge && <ConfirmDialog open title={`Use ${merge.title} in every option?`} confirmLabel="Use in every option" tone="primary"
        description={mergedSiblings.length ? `${mergedSiblings.map(({ title }) => title).join(", ")} will be removed from the other options.` : "This service will appear in every option."}
        onOpenChange={(open) => { if (!open) setMerge(undefined); }} onConfirm={() => onPatch?.(mergeTierGroup(p, merge.id), `Used ${merge.title} in every option`)} />}
    </section>
  );
}

/** A compact row for an arrangement in a focused itinerary part. */
export function ServiceCard({
  p, service: s, disabled, onEdit, onRefreshRate, onImage, onRemove, tierLabel, participants, extraActions, detail, trailing, hideHotelStatus,
}: {
  p: OperationalProposal;
  service: Service;
  disabled: boolean;
  onEdit: () => void;
  onRefreshRate: () => void;
  onImage: () => void;
  onRemove: () => void;
  tierLabel?: string;
  participants?: string;
  extraActions: MenuItem[];
  /** V4 · J: a quiet line under the title (e.g. each option's version). Not interactive. */
  detail?: ReactNode;
  /** V4 · J: controls beside the row's menu (hotel status, Contact). */
  trailing?: ReactNode;
  /** V4 · J shows its own hotel status in `trailing`. */
  hideHotelStatus?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const unpriced = rateState(p, s) === "Unpriced";
  const rate = v4RateFor(p, s);
  const updated = rate && v4RateCardUpdated(p, rate);
  const stay = s.type === "Stay" ? stayDetails(p, s) : undefined;
  // V4 · G: a stay chosen in "Find a stay" shows the hotel's status; Edit opens its stay page.
  const gRecord = isVariantG() && !hideHotelStatus ? p.gStays?.[s.id] : undefined;
  const issue = v4RateIssue(p, s);
  const source = rate?.mode === "manual" ? "Manual price" : rate?.pin
    ? `Rate card ${rate.pin.cardLabel.match(/\d{4}[–-]\d{2}$/)?.[0] ?? ""}`.trim() : undefined;
  const meta = [s.vendorName || "No vendor linked", source, s.optional && "Optional"].filter(Boolean).join(" · ");
  return <li className="v4-service-row">
    <button type="button" className="v4-service-edit" disabled={disabled} onClick={onEdit} aria-label={`Edit ${s.title}`}>
      {s.image && failed !== s.image
        ? <img src={s.image} alt="" loading="lazy" onError={() => setFailed(s.image)} />
        : <span className="v4-service-thumb"><Icon name={typeIcons[s.type] || "ticket"} size="lg" /></span>}
      <span className="v4-service-identity"><strong>{s.title}</strong><small title={meta}>{meta}</small>
        {(tierLabel || participants || gRecord) && <span className="v4b-bar">
          {tierLabel && <StatusChip tone="neutral" size="sm" dot={false}>{tierLabel}</StatusChip>}
          {participants && <StatusChip tone="neutral" size="sm" dot={false}>{participants}</StatusChip>}
          {gRecord && <GStayStatusChip record={gRecord} />}
        </span>}
        {detail}
      </span>
      <span className="v4-service-timing">{stay ? `${stay.nights} ${stay.nights === 1 ? "night" : "nights"} · ${stay.rooms} ${stay.rooms === 1 ? "room" : "rooms"}` : s.time}</span>
      {!unpriced && <MoneyCell amount={lineAmount(p, s)} />}
    </button>
    {unpriced && (issue.href ? <TextLink className="v4-row-rate" href={issue.href} aria-label={issue.label}>Rate needed</TextLink>
      : <span className="v4-muted">Rate needed</span>)}
    {trailing}
    <Menu trigger={<IconButton label={`Actions for ${s.title}`} icon="more-vertical" variant="ghost" size="sm" />}
      items={[
        { id: "edit", label: "Edit", icon: "pencil", disabled, onSelect: onEdit },
        { id: "photo", label: "Change photo", icon: "image", disabled, onSelect: onImage },
        ...(rate?.pin ? [{ id: "rate", label: "Open rate card", icon: "receipt" as const, onSelect: () => location.assign(rateCardTestHref(p, s, rate.pin!.cardId)) }] : []),
        ...(unpriced && issue.href ? [{ id: "fix", label: issue.label, onSelect: () => location.assign(issue.href!) }] : []),
        ...(updated ? [{ id: "refresh", label: "Refresh price", icon: "refresh" as const, disabled, onSelect: onRefreshRate }] : []),
        ...extraActions,
        { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: onRemove },
      ]} />
  </li>;
}
