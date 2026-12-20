// V4 · J proposal builder, shaped like the customer page. Sections follow the template's order and names
// (Trip, Days, Stays, Transport, Activities, Price & payments, Inclusions & terms); each edits exactly the part of
// the page it is named after, and says what is still missing. "Customer view" shows the real customer page beside
// the editor (a full-screen view on narrow windows), scrolled to whatever is being edited.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, Icon, IconButton, Menu, Tooltip, type IconName, type MenuItem } from "@paryatech/ui";
import type { CustomerPreviewLayout } from "../customer-preview-layouts";
import type { CoverDraft } from "../customer/cover-content";
import { newDay, type PlannerDay } from "../direction-model";
import { commitLDay } from "../l-itinerary-model";
import type { OperationalProposal } from "../l-types";
import { isVariantK } from "../variant";
import type { Service } from "../model";
import { familiesOf } from "../v4b/families-model";
import { AddHotelModal, AddOptionModal, ManageOptionsModal, OptionMarker, StayHotelControls, optionMenuItems, sameInAllOptions, useHotelDirectory } from "./index";
import { JDayEditor } from "./j-day-editor";
import { JLiveView, clampWidth, initialLiveWidth, type LiveDevice } from "./j-live-view";
import {
  applyDraft, dayMarks, isJSection, jSections, nightGroups, nightsLabel, routeStops, sectionIssues, staysByNight,
  transportLegs, transportOn, type JSection,
} from "./j-model";
import { JRail, RailAdd, type RailItem } from "./j-rail";
import { ActivitiesSection, PriceSection, StaysSection, TermsSection, TransportSection, TripSection, type TermsDraft } from "./j-sections";
import { useJOption, type JBuilderHooks } from "./option-state";
import { SectionTabs } from "./section-tabs.gap";
import "./j-builder.css";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
const icons: Record<JSection, IconName> = {
  trip: "map", days: "calendar", stays: "bed", transport: "car", activities: "compass", price: "wallet", terms: "file-check",
};
const store = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* preference only */ } },
};
const viewKey = "parya.v4j.customer-view";

function useWide(query = "(min-width: 1200px)") {
  const [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const sync = () => setWide(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);
  return wide;
}

/** The control that opened a dialog: the focused element, or a menu's trigger when a menu item was chosen. */
function openerOf(element: Element | null): HTMLElement | null {
  if (!(element instanceof HTMLElement) || element === document.body) return null;
  const menu = element.closest<HTMLElement>("[role='menu']");
  if (!menu) return element;
  const labelledBy = menu.getAttribute("aria-labelledby");
  return (menu.id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(menu.id)}"]`) : null)
    ?? (labelledBy ? document.getElementById(labelledBy) : null);
}

function urlParam(name: string) { return new URLSearchParams(location.search).get(name); }
function setUrlParam(name: string, value: string | null) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(history.state, "", url);
}

type Stop = ReturnType<typeof routeStops>[number];
const stopText = (stop: Stop, nights = true) => <><span>{stop.place}</span>{nights && stop.nights > 0 && <span className="jb-nights">{stop.nights}N</span>}</>;

/**
 * The trip's route beside the record tabs. When it doesn't fit it never drops the end city: it steps down from
 * every stop, to the first and last stops with "+N stops" between, to the first and last places only. The
 * tooltip and accessible name always carry the full route.
 */
export function RouteLine({ stops, label }: { stops: Stop[]; label: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  const [level, setLevel] = useState(0);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const box = line.current?.parentElement;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setRoom(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => { setLevel(0); }, [room, label]);
  useLayoutEffect(() => {
    const element = line.current;
    if (element && level < 2 && element.scrollWidth > element.clientWidth + 1) setLevel(level + 1);
  }, [level, room, label]);
  if (!stops.length) return <p className="jb-route"><Icon name="route" size="sm" /><span className="jb-muted">Add places in Days to plan the route</span></p>;
  const first = stops[0];
  const last = stops.at(-1)!;
  const middle = stops.length - 2;
  const shown = level === 0 || stops.length < 3
    ? stops.map((stop, n) => <span key={stop.place + n} className="jb-stop">{n > 0 && <span className="jb-arrow">→</span>}{stopText(stop, level === 0)}</span>)
    : <>
      <span className="jb-stop">{stopText(first, level === 1)}</span>
      {level === 1 && <span className="jb-stop"><span className="jb-arrow">→</span><span className="jb-muted">+{middle} {middle === 1 ? "stop" : "stops"}</span></span>}
      <span className="jb-stop"><span className="jb-arrow">→</span>{stopText(last, level === 1)}</span>
    </>;
  return <Tooltip content={label}>
    <p ref={line} className="jb-route" aria-label={`Route: ${label}`} tabIndex={0} data-level={level}>
      <Icon name="route" size="sm" /><span aria-hidden="true">{shown}</span>
    </p>
  </Tooltip>;
}

export interface JShare {
  /** The latest customer link, when a version is shared. */
  link?: string;
  linkLabel?: string;
  /** Why a customer version can't be made yet. */
  blocked?: string;
  onCreateVersion: () => void;
  onVersions: () => void;
  draftLink: string;
}

export interface JBuilderProps extends Partial<JBuilderHooks> {
  onOpenCostingService?: (serviceId: string) => void;
  onOpenPlacePanel?: () => void;
  onBeforeOptionChange?: (change: () => void) => void;
  renderCosting?: (headerActions: import("react").ReactNode) => import("react").ReactNode;
  commercialSupply?: import("../../supply").SupplyData;
  p: OperationalProposal;
  disabled: boolean;
  layout: CustomerPreviewLayout;
  /** Vendor activities staff can add as sightseeing. */
  activities: Service[];
  onPatch: (patch: Partial<OperationalProposal>, event: string, adjustFacts?: boolean) => void;
  /** "Add a service" for a day, narrowed to a type. */
  onAdd: (type: string, dayId: string) => void;
  /** G's Find a stay for a day (match by rooms). */
  onFindStay: (dayId: string) => void;
  onEdit: (day: PlannerDay, service: Service) => void;
  onEditFork: (proposal: OperationalProposal, day: PlannerDay, service: Service) => void;
  onRemove: (day: PlannerDay, service: Service) => void;
  onCopyDay: (day: PlannerDay) => void;
  onMoveDay: (day: PlannerDay, position: number) => void;
  onRemoveDay: (day: PlannerDay) => void;
  onEditTravellers: () => void;
  routeFirst?: boolean;
  onCosting: () => void;
  onLayout: (layout: CustomerPreviewLayout) => void;
  share: JShare;
  fullPreviewHref: string;
  /** V4 · M only: the record section, so the builder's one tab row can hold Overview, Costing and Activity. */
  record?: { section: import("../l-model").OperationTab; onSection: (section: import("../l-model").OperationTab) => void };
  /** V4 · M only: Undo / Redo, shown at the top-left of the content on the tabs where editing happens. */
  history?: import("react").ReactNode;
  /** Record links to the full Itinerary should reset a previously selected service filter. */
  itineraryRequest?: number;
  editJourneyServiceId?: string;
  onEditJourneyServiceOpened?: () => void;
  addStayDayId?: string;
  onAddStayOpened?: () => void;
  settings?: {
    render: (openTerms: () => void, cover: import("react").ReactNode) => import("react").ReactNode;
  };
}

export function JBuilder(props: JBuilderProps) {
  const { p, disabled, layout, onPatch } = props;
  const { tier, tiers, view, options, select } = useJOption(p);
  const hotels = useHotelDirectory();
  const multiple = tiers.length > 1;
  const [section, setSection] = useState<JSection>(() => { const value = urlParam("part"); return isJSection(value) ? value : "days"; });
  const [dayId, setDayId] = useState(() => { const value = urlParam("day"); return p.days.some(({ id }) => id === value) ? value! : p.days[0]?.id; });
  const [stayGroup, setStayGroup] = useState<string>();
  const [legId, setLegId] = useState<string>();
  const [focusDay, setFocusDay] = useState<string>();
  const [subTarget, setSubTarget] = useState<{ section: JSection; selector: string } | null>(null);
  const [overlay, setOverlay] = useState<{ dayId: string; day: PlannerDay; known: ReadonlySet<string> } | null>(null);
  const [terms, setTerms] = useState<TermsDraft | null>(null);
  const [cover, setCover] = useState<CoverDraft>();
  const [hotel, setHotel] = useState<{ dayId: string; replaceId?: string }>();
  const [merge, setMerge] = useState<Service>();
  const [optionDialog, setOptionDialog] = useState<"add" | "manage">();
  const wide = useWide();
  // The record page's slot beside its tabs (V4RecordPage builder mode); without it the bar sits above the section tabs.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setSlot(document.getElementById("jb-record-slot")); }, []);
  const [open, setOpen] = useState(() => store.get(viewKey) === "open");
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [width, setWidth] = useState(() => clampWidth(Number(store.get(`${viewKey}-width`)) || initialLiveWidth()));
  const [device, setDevice] = useState<LiveDevice>(() => store.get(`${viewKey}-device`) === "desktop" ? "desktop" : "phone");
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fitLiveRef = useRef(() => {});
  // Focus returns to whatever opened a modal (a menu's trigger when it came from a menu), or to the item a modal just
  // added; never to the page body.
  const opener = useRef<HTMLElement | null>(null);
  const focusAfter = useRef<string | null>(null);
  const remember = () => { opener.current = openerOf(document.activeElement); };
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    const selector = focusAfter.current;
    const from = opener.current;
    focusAfter.current = null;
    requestAnimationFrame(() => {
      const target = (selector && document.querySelector<HTMLElement>(selector))
        || (from?.isConnected ? from : null)
        || root.current?.querySelector<HTMLElement>("#jb-section-panel");
      if (target?.id === "jb-section-panel" && !target.hasAttribute("tabindex")) target.tabIndex = -1;
      target?.focus();
      if (target?.matches("[data-service-id]")) target.scrollIntoView({ block: "nearest" });
    });
  };

  const index = Math.max(0, p.days.findIndex(({ id }) => id === dayId));
  const day = p.days[index];
  useEffect(() => { if (!p.days.some(({ id }) => id === dayId)) setDayId(p.days[Math.min(index, p.days.length - 1)]?.id); }, [p.days, dayId, index]);
  useEffect(() => { setUrlParam("part", section); }, [section]);
  useEffect(() => { if (dayId) setUrlParam("day", dayId); }, [dayId]);
  useEffect(() => { store.set(`${viewKey}-width`, String(width)); }, [width]);
  useEffect(() => { store.set(`${viewKey}-device`, device); }, [device]);

  // The rail and the customer view stay in view below the sticky builder header.
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    let scroller: HTMLElement | null = element.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const head = element.querySelector<HTMLElement>(".jb-head");
    const stickyHeight = () => head && getComputedStyle(head).display === "contents"
      ? element.querySelector<HTMLElement>(".jb-tabs")?.offsetHeight ?? 0 : head?.offsetHeight ?? 0;
    const measure = () => {
      element.style.setProperty("--jb-head", `${stickyHeight()}px`);
      element.style.setProperty("--jb-top", `${Math.max(0, scroller?.getBoundingClientRect().top ?? 0)}px`);
    };
    // The customer view fills the window below wherever it starts, and grows as the page scrolls up.
    let frame = 0;
    const fitLive = () => {
      frame = 0;
      const live = element.querySelector<HTMLElement>(".jb-live[data-mode='panel']");
      if (!live) return;
      const top = Math.max(live.getBoundingClientRect().top, (scroller?.getBoundingClientRect().top ?? 0) + stickyHeight());
      element.style.setProperty("--jb-live-h", `${Math.max(320, Math.floor(innerHeight - top))}px`);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(fitLive); };
    fitLiveRef.current = onScroll;
    const observer = new ResizeObserver(() => { measure(); onScroll(); });
    if (head) observer.observe(head);
    if (scroller) observer.observe(scroller);
    observer.observe(element);
    measure();
    fitLive();
    (scroller ?? window).addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); (scroller ?? window).removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  const liveOpen = wide ? open : overlayOpen;
  useLayoutEffect(() => fitLiveRef.current(), [liveOpen, section]);
  const toggleView = () => {
    if (wide) { const next = !open; setOpen(next); store.set(viewKey, next ? "open" : "closed"); }
    else setOverlayOpen(true);
  };
  const closeView = () => {
    if (wide) { setOpen(false); store.set(viewKey, "closed"); }
    else setOverlayOpen(false);
    requestAnimationFrame(() => toggle.current?.focus());
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const addHotel = useCallback((id: string) => { remember(); if (props.onAddHotel) props.onAddHotel(id); else setHotel({ dayId: id }); }, [props.onAddHotel]);
  const addOption = props.onAddOption;
  const dayOf = (service: Service) => p.days.find(({ services }) => services.some(({ id }) => id === service.id)) ?? day;
  const serviceMenu = (service: Service): MenuItem[] => {
    const owner = dayOf(service);
    const extra = props.serviceActions?.(service, owner.id, tier) ?? [];
    const forks = optionMenuItems(p, service, {
      disabled, onPatch, onMerge: (s) => { remember(); setMerge(s); },
      onForked: (next, copy, forTier) => {
        remember();
        select(forTier.id);
        if (copy.type === "Stay") { setHotel({ dayId: owner.id, replaceId: copy.id }); return; }
        const nextDay = next.days.find(({ id }) => id === owner.id);
        if (nextDay) props.onEditFork(next, nextDay, copy);
      },
    });
    return [...forks, ...extra];
  };
  const stayControls = (service: Service) => <StayHotelControls proposal={p} service={service} hotels={hotels} onPatch={onPatch} disabled={disabled} />;
  const optionMarker = (service: Service) => multiple ? <OptionMarker proposal={p} service={service} /> : null;

  // The live customer view reads the proposal with what is being typed laid over it.
  const liveSource = useMemo(() => {
    let next = p;
    if (overlay && p.days.some(({ id }) => id === overlay.dayId))
      next = { ...next, days: next.days.map((d) => d.id === overlay.dayId ? applyDraft(d, overlay.day, overlay.known) : d) };
    if (terms) next = { ...next, ...terms };
    return next;
  }, [p, overlay, terms]);

  const marks = useMemo(() => dayMarks(p, view), [p, view]);
  const issues = sectionIssues(p, view, { title: cover?.title ?? p.coverEditor?.title ?? p.title, intro: cover?.intro ?? p.coverEditor?.intro ?? p.intro },
    options.find(({ id }) => id === tier.id)?.total != null);
  const groups = useMemo(() => nightGroups(p), [p]);
  const nights = useMemo(() => staysByNight(view), [view]);
  const legs = useMemo(() => transportLegs(p), [p]);
  const families = familiesOf(p).length;
  const stops = routeStops(p);

  const target = (() => {
    if (subTarget?.section === section) return subTarget.selector;
    if (section === "days") return `#day-${index + 1}`;
    if (section === "stays") {
      const group = groups.find(({ id }) => id === stayGroup) ?? groups[0];
      const stay = group && nights[group.from - 1]?.[0]?.service;
      return stay ? `#stay-${CSS.escape(stay.id)}` : "#stays";
    }
    if (section === "activities" && focusDay) return `#day-${p.days.findIndex(({ id }) => id === focusDay) + 1}`;
    return jSections.find(({ id }) => id === section)!.target;
  })();
  const subLabels: Record<string, string> = { "#payments": "How you'll pay", ".cx-places": "The route", ".cx-facts": "The trip facts" };
  const targetLabel = subTarget?.section === section && subLabels[subTarget.selector] ? subLabels[subTarget.selector]
    : section === "days" ? `Day ${index + 1}` : section === "stays" ? "Where you'll stay" : section === "transport" ? "Getting around"
    : section === "terms" ? "What's included" : section === "price" ? "Your trip price" : section === "trip" ? "The cover" : "The day plan";

  const commitDay = (edited: PlannerDay, known: ReadonlySet<string>) => {
    const stored = p.days.find(({ id }) => id === edited.id);
    if (!stored) return;
    const position = p.days.indexOf(stored);
    onPatch(commitLDay(p, applyDraft(stored, edited, known), stored.id, position), `Edited Day ${position + 1}`);
  };
  const addDay = () => {
    const fresh = { ...newDay(p.days.at(-1)?.location || p.destination), title: "" };
    onPatch(commitLDay(p, fresh, null, p.days.length), `Added Day ${p.days.length + 1}`);
    setDayId(fresh.id);
    setSection("days");
  };
  const openDay = (id: string) => { setDayId(id); setSection("days"); };

  const tabs = jSections.map(({ id, label }) => ({ value: id, label, icon: icons[id], issue: issues[id]?.label, issueShort: issues[id]?.short }));
  const rail = section === "days" ? <JRail label="Days" idPrefix="jb-day" selected={dayId} onSelect={setDayId}
      items={p.days.map((d, n): RailItem => {
        // One text status per row, naming what is missing ("No hotel", "No transfer"); nothing when the day is ready.
        const missing = [marks[n].stay === "missing" && "hotel", marks[n].transport === "missing" && "transfer", marks[n].plan !== "done" && "plan"]
          .filter((word): word is string => Boolean(word));
        const text = missing.length ? `No ${missing.length > 1 ? `${missing.slice(0, -1).join(", ")} or ${missing.at(-1)}` : missing[0]}` : "";
        return { id: d.id, lead: String(n + 1).padStart(2, "0"), title: d.location || "Place not set", detail: d.title || "Untitled day",
          ...(text && { status: { tone: "missing" as const, text } }) };
      })}
      footer={<RailAdd label={`Add Day ${p.days.length + 1}`} disabled={disabled || p.days.length >= 60} onClick={addDay} />} />
    : section === "stays" ? <JRail label="Nights" idPrefix="jb-night" selected={stayGroup ?? groups[0]?.id} onSelect={setStayGroup}
      items={groups.map((group): RailItem => {
        const covered = nights.slice(group.from - 1, group.to);
        const open = covered.filter((stays) => !stays.length).length;
        const names = [...new Set(covered.flat().map(({ service }) => service.title))];
        return { id: group.id, lead: <Icon name="bed" size="sm" />, title: group.place, detail: nightsLabel(group.from, group.to),
          status: open ? { tone: "missing", text: open === covered.length ? "No stay yet" : `${open} ${open === 1 ? "night" : "nights"} open` }
            : { tone: "done", text: names.length > 1 ? `${names.length} hotels` : names[0] ?? "" } };
      })} />
    : section === "transport" ? <JRail label="Moves" idPrefix="jb-leg" selected={legId ?? legs[0]?.id} onSelect={setLegId}
      items={legs.map((leg): RailItem => {
        const booked = transportOn(view, leg.dayIndex);
        return { id: leg.id, lead: String(leg.dayIndex + 1).padStart(2, "0"), title: `${leg.from} → ${leg.to}`, detail: `Day ${leg.dayIndex + 1}`,
          status: booked.length ? { tone: "done", text: booked[0].title } : { tone: "missing", text: "No transport yet" } };
      })} />
    : null;

  const shared = {
    p, view, disabled, onPatch, multiple, optionName: multiple ? tier.name : undefined,
    onEdit: props.onEdit, onRemove: props.onRemove, onAdd: props.onAdd, onAddHotel: addHotel, serviceMenu, stayControls, optionMarker, onOpenDay: openDay,
    onTarget: (selector: string | null) => setSubTarget(selector ? { section, selector } : null),
  };
  const content = section === "days" ? (day ? <JDayEditor key={day.id} p={p} view={view} day={day} index={index}
      optionName={multiple ? tier.name : undefined} activities={props.activities} disabled={disabled}
      onDraft={(edited, known) => setOverlay(edited ? { dayId: edited.id, day: edited, known } : null)} onCommit={commitDay}
      onSelectDay={setDayId} onCopy={() => props.onCopyDay(day)} onMove={(position) => props.onMoveDay(day, position)}
      onRemove={() => props.onRemoveDay(day)} onAddHotel={() => addHotel(day.id)} onAddTransport={() => props.onAdd("Transfer", day.id)}
      onAddActivity={() => props.onAdd("Experience", day.id)} onEditService={(s) => props.onEdit(dayOf(s), s)}
      onRemoveService={(s) => props.onRemove(dayOf(s), s)} serviceMenu={serviceMenu} stayControls={stayControls} optionMarker={optionMarker} />
      : <p className="jb-quiet">This proposal has no days yet.</p>)
    : section === "stays" ? <StaysSection {...shared} groups={groups} nights={nights} focus={stayGroup ?? groups[0]?.id} />
    : section === "transport" ? <TransportSection {...shared} legs={legs} focus={legId ?? legs[0]?.id} />
    : section === "activities" ? <ActivitiesSection {...shared} onFocusDay={setFocusDay} />
    : section === "price" ? <PriceSection {...shared} tier={tier} options={options} onSelectOption={select} onCosting={props.onCosting} />
    : section === "terms" ? <TermsSection {...shared} onDraft={setTerms} />
    : <TripSection {...shared} layout={layout} onLayout={props.onLayout} onCoverDraft={setCover} onEditTravellers={props.onEditTravellers}
      families={families} />;

  const shareItems: MenuItem[] = [
    { id: "link", label: "Copy customer link", icon: "link", disabled: !props.share.link, description: props.share.link ? props.share.linkLabel : "Create a customer version first",
      onSelect: () => void navigator.clipboard?.writeText(props.share.link!) },
    { id: "version", label: "Create customer version", icon: "file-check", disabled: disabled || Boolean(props.share.blocked),
      description: props.share.blocked ?? "Freeze this draft so it can be shared", onSelect: props.share.onCreateVersion },
    { id: "draft", label: "Copy draft preview link", icon: "copy", description: "For your team; opens this draft", onSelect: () => void navigator.clipboard?.writeText(props.share.draftLink) },
    { id: "versions", label: "Customer versions", icon: "history", navigates: true, onSelect: props.share.onVersions },
  ];

  const routeText = stops.map((stop) => `${stop.place}${stop.nights > 0 ? ` ${stop.nights}N` : ""}`).join(" → ");
  const route = <RouteLine stops={stops} label={routeText} />;
  const recordBar = <div className="jb-record-bar">
    <div className="jb-trip">{route}</div>
    <div className="jb-actions">
      {/* Under 1200px the view opens full screen and the route needs the room: the button is an icon with its name. */}
      {wide
        ? <Button ref={toggle} size="sm" variant={wide && open ? "brand" : "secondary"} leadingIcon={wide && open ? "eye-off" : "eye"}
          aria-pressed={wide ? open : undefined} aria-expanded={wide ? undefined : overlayOpen} onClick={toggleView}>Customer view</Button>
        : <IconButton ref={toggle} size="sm" variant="outline" icon="eye" label="Customer view" aria-expanded={overlayOpen} onClick={toggleView} />}
      <Menu trigger={<Button size="sm" variant="primary" leadingIcon="share" trailingIcon="chevron-down">Share</Button>} items={shareItems} width="md" />
    </div>
  </div>;

  return <section ref={root} className="jb" data-live={wide && liveOpen ? "open" : undefined} data-rail={rail ? true : undefined}
    aria-label="Proposal builder" style={{ "--jb-live": `${width}px` } as React.CSSProperties}>
    {slot ? createPortal(recordBar, slot) : null}
    <div className="jb-head">
      {!slot && <div className="jb-band">{recordBar}</div>}
      <div className="jb-navrow">
        <SectionTabs label="Proposal sections" idPrefix="jb-section" items={tabs} value={section} onValueChange={setSection} />
        <div className="jb-options" role="group" aria-label="Options">
          {tiers.map((option) => {
            const price = options.find(({ id }) => id === option.id);
            const selected = option.id === tier.id;
            const pick = price?.recommended && multiple ? " · our pick" : "";
            return <Tooltip key={option.id} content={`${option.name}${pick} · ${price?.total ? money(price.total) : "price coming"}`}>
              <button type="button" className="jb-option" aria-pressed={selected} onClick={() => select(option.id)}>
                <span className="jb-option-dot" aria-hidden="true" />
                <span>{option.name}</span>
                {pick && <span className="jb-sr">{pick}</span>}
              </button>
            </Tooltip>;
          })}
          <span className="jb-options-more">
            <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled || tiers.length >= 4}
              onClick={() => { remember(); if (addOption) addOption(); else setOptionDialog("add"); }}>Add option</Button>
            {multiple && <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label="Option actions" disabled={disabled} />}
              items={[{ id: "manage", label: "Manage options", icon: "sliders", description: "Rename, reorder, set our pick or remove", onSelect: () => { remember(); setOptionDialog("manage"); } }]} />}
          </span>
        </div>
      </div>
    </div>

    <div className="jb-body">
      {rail && <div className="jb-rail-slot">{rail}</div>}
      <div className="jb-main" role="tabpanel" id="jb-section-panel" aria-labelledby={`jb-section-${section}`}>
        {content}
      </div>
      {liveOpen && <JLiveView source={liveSource} layout={layout} tierId={tier.id} optionName={multiple ? tier.name : undefined}
        target={target} targetLabel={targetLabel} cover={cover} device={device} onDevice={setDevice} fullPreviewHref={props.fullPreviewHref}
        onClose={closeView} mode={wide ? "panel" : "overlay"} width={width} onResize={setWidth} />}
    </div>

    {hotel && <AddHotelModal key={hotel.dayId + (hotel.replaceId ?? "")} proposal={p} dayId={hotel.dayId} replaceId={hotel.replaceId}
      selectedOptionId={tier.id} onClose={() => setHotel(undefined)} onMatchByRooms={(id) => { setHotel(undefined); props.onFindStay(id); }}
      // V4 · K: Edit rooms opens Edit travellers and rooms (K's room cards), never Find a stay's per-guest fields.
      onEditRooms={isVariantK() ? () => { setHotel(undefined); props.onEditTravellers(); } : undefined}
      onCloseAutoFocus={restoreFocus}
      onSave={(next, message, serviceId) => { focusAfter.current = `[data-service-id="${CSS.escape(serviceId)}"]`; onPatch(next, message); setHotel(undefined); }} />}
    {optionDialog === "add" && <AddOptionModal proposal={p} defaultFrom={tier.id} onClose={() => setOptionDialog(undefined)}
      onCloseAutoFocus={restoreFocus} onChange={(next, event, tierId) => { onPatch(next, event); select(tierId); }} />}
    {optionDialog === "manage" && <ManageOptionsModal proposal={p} onClose={() => setOptionDialog(undefined)} onChange={onPatch}
      onCloseAutoFocus={restoreFocus}
      onAdd={() => setOptionDialog("add")} />}
    {merge && <ConfirmDialog open title={`Use ${merge.title} in every option?`} confirmLabel="Use in every option" tone="primary"
      onCloseAutoFocus={restoreFocus}
      description="The other options' versions of this item are removed."
      onOpenChange={(value) => { if (!value) setMerge(undefined); }}
      onConfirm={() => onPatch(sameInAllOptions(p, merge.id), `Used ${merge.title} in every option`)} />}
  </section>;
}

