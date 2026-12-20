// V4 · L proposal builder (designer feedback 2026-11-27, second round). Organised by day, segregated by kind:
// the day list sits on the left of every category tab (Itinerary, Stay, Flights, Transport, Activities, Meals,
// Notes); the selected day is highlighted and every tab edits that day. "+ Add" opens a row of kinds, a kind opens
// the in-page side panel (search the library, or add by hand with the template's fields). K's structures stay:
// the live customer view beside the editor, options (Standard, Premium, Add option) and the Share menu. Trip-wide
// parts (cover, price, terms) sit after the category tabs, without the day list.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, Icon, IconButton, Menu, Tooltip, type IconName, type MenuItem } from "@paryatech/ui";
import type { CoverDraft } from "../customer/cover-content";
import type { PlannerDay } from "../direction-model";
import { commitLDay } from "../l-itinerary-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { familiesOf } from "../v4b/families-model";
import { AddHotelModal, AddOptionModal, ManageOptionsModal, OptionMarker, StayHotelControls, optionMenuItems, sameInAllOptions, useHotelDirectory } from "../v4j";
import type { JBuilderProps } from "../v4j/j-builder";
import { RouteLine } from "../v4j/j-builder";
import { JLiveView, clampWidth, initialLiveWidth, type LiveDevice } from "../v4j/j-live-view";
import { jSections, staysByNight } from "../v4j/j-model";
import { JRail, RailAdd, type RailItem } from "../v4j/j-rail";
import { PriceSection, TripSection } from "../v4j/j-sections";
import { LTermsSection } from "./l-terms";
import { useJOption } from "../v4j/option-state";
import { SectionTabs } from "../v4j/section-tabs.gap";
import { AddPanel, type PanelKind } from "./l-add-panel";
import { RegionPanel } from "./l-region-panel";
import { FlightPanel, flightService, type FlightChoice } from "./l-flight-panel";
import { dateAt } from "../direction-model";
import { dayDateLabel } from "../v4-itinerary";
import { uid } from "../model";
import { lHotels } from "./library";
import { StayPanel, type StayChoice } from "./l-stay-panel";
import { stayHotel } from "./stays";
import { addJHotel } from "../v4j/add-hotel";
import { addEntry, addFlightToDay, blankLDay, dayCounts, lRouteStops, isLSection, lTabs, lTripParts, replaceDay, setBooking, tabOfService, type LEntry, type LSection, type LTab } from "./l-day-model";
import { ItineraryDay, KindDay, NotesDay, StayDay } from "./l-day-tabs";
import { returnTarget } from "./l-focus";
import type { LBooking } from "./l-proposal";
import { applyLParty, lPartyFromProposal, lPartyWords, planRooms, roomSuggestionWords } from "./l-travellers-model";
import "../v4j/j-builder.css";
import "./l-builder.css";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
const tabIcons: Record<LSection, IconName> = {
  itinerary: "map-pin", stay: "bed", flights: "plane", transport: "car", activities: "compass", meals: "utensils", notes: "notes",
  trip: "image", price: "wallet", terms: "file-check",
};
const kindTab: Record<PanelKind, LTab> = { place: "itinerary", stay: "stay", flight: "transport", transport: "transport", activity: "activities", meal: "meals" };
/** Panels: a kind to add, or the day's region (round 3). */
type LPanel = PanelKind | "region";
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
function urlParam(name: string) { return new URLSearchParams(location.search).get(name); }
function setUrlParam(name: string, value: string | null) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(history.state, "", url);
}

export function LBuilder(props: JBuilderProps) {
  const { p, disabled, layout, onPatch } = props;
  const { tier, tiers, view, options, select } = useJOption(p);
  const directory = useHotelDirectory();
  const hotels = useMemo(() => [...lHotels, ...directory], [directory]);
  const multiple = tiers.length > 1;
  const [section, setSection] = useState<LSection>(() => { const value = urlParam("tab"); return value === "flights" ? "transport" : isLSection(value) ? value : "itinerary"; });
  const [dayId, setDayId] = useState(() => { const value = urlParam("day"); return p.days.some(({ id }) => id === value) ? value! : p.days[0]?.id; });
  const [panel, setPanel] = useState<LPanel | null>(() => { const value = urlParam("add"); return value && (value in kindTab || value === "region") ? value as LPanel : null; });
  const [hotel, setHotel] = useState<{ dayId: string; replaceId?: string; hotelKey?: string }>();
  const [cover, setCover] = useState<CoverDraft>();
  const [merge, setMerge] = useState<Service>();
  const [optionDialog, setOptionDialog] = useState<"add" | "manage">();
  const [subTarget, setSubTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const wide = useWide();
  const roomy = useWide("(min-width: 1360px)");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [routeSlot, setRouteSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setSlot(document.getElementById("jb-record-slot")); setRouteSlot(document.getElementById("lb-route-slot")); }, []);
  const [open, setOpen] = useState(() => store.get(viewKey) === "open");
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [width, setWidth] = useState(() => clampWidth(Number(store.get(`${viewKey}-width`)) || initialLiveWidth()));
  const [device, setDevice] = useState<LiveDevice>(() => store.get(`${viewKey}-device`) === "desktop" ? "desktop" : "phone");
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fitLiveRef = useRef(() => {});
  const focusAfter = useRef<string | null>(null);

  const index = Math.max(0, p.days.findIndex(({ id }) => id === dayId));
  const day = p.days[index];
  const dayTab = section !== "trip" && section !== "price" && section !== "terms";
  useEffect(() => { if (!p.days.some(({ id }) => id === dayId)) setDayId(p.days[Math.min(index, p.days.length - 1)]?.id); }, [p.days, dayId, index]);
  useEffect(() => { setUrlParam("tab", section); setSubTarget(null); }, [section]);
  useEffect(() => { if (dayId) setUrlParam("day", dayId); }, [dayId]);
  useEffect(() => { setUrlParam("add", panel); }, [panel]);
  // Fix pass 3: a deep link that opens a panel (&add=flight) puts focus in its first field, as opening it in place
  // does. The record page focuses its title in its own effect, which runs after ours, so wait one frame.
  useEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(".lb-panel input")?.focus());
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { store.set(`${viewKey}-width`, String(width)); }, [width]);
  useEffect(() => { store.set(`${viewKey}-device`, device); }, [device]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 4000); return () => clearTimeout(timer); }, [notice]);
  // Focus the item a panel or modal just added once it is on screen.
  useEffect(() => {
    const selector = focusAfter.current;
    if (!selector) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(selector);
      if (target) { focusAfter.current = null; target.focus({ preventScroll: true }); target.scrollIntoView({ block: "nearest" }); }
    });
    return () => cancelAnimationFrame(frame);
  });

  // Sticky header offsets and the right column's height (same as K's builder).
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
    let raf = 0;
    const fitLive = () => {
      raf = 0;
      const live = element.querySelector<HTMLElement>(".jb-live[data-mode='panel']");
      if (!live) return;
      // From where the column starts to the bottom of the visible scroll area (not the window). Near the end of the
      // scroll, the page padding under the builder is taken off too, so sticky never slides the column's title away.
      const body = element.querySelector<HTMLElement>(".jb-body");
      const frame = scroller?.getBoundingClientRect();
      const frameTop = frame?.top ?? 0;
      const remaining = scroller ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight : 0;
      const trailing = body && scroller ? Math.max(0, scroller.scrollHeight - (body.getBoundingClientRect().bottom - frameTop + scroller.scrollTop)) : 0;
      const top = Math.max(live.getBoundingClientRect().top, frameTop + stickyHeight());
      const bottom = Math.min(innerHeight, frame?.bottom ?? innerHeight) - Math.max(0, trailing - remaining);
      element.style.setProperty("--jb-live-h", `${Math.max(320, Math.floor(bottom - top))}px`);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(fitLive); };
    fitLiveRef.current = onScroll;
    const observer = new ResizeObserver(() => { measure(); onScroll(); });
    if (head) observer.observe(head);
    if (scroller) observer.observe(scroller);
    observer.observe(element);
    measure();
    fitLive();
    (scroller ?? window).addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { observer.disconnect(); cancelAnimationFrame(raf); (scroller ?? window).removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  const liveOpen = wide ? open : overlayOpen;
  const rightOpen = wide && (panel !== null || liveOpen);
  useLayoutEffect(() => fitLiveRef.current(), [liveOpen, section, panel]);
  const toggleView = () => {
    if (wide) { const next = !open; setOpen(next); store.set(viewKey, next ? "open" : "closed"); if (next) setPanel(null); }
    else setOverlayOpen(true);
  };
  const closeView = () => {
    if (wide) { setOpen(false); store.set(viewKey, "closed"); }
    else setOverlayOpen(false);
    requestAnimationFrame(() => toggle.current?.focus());
  };

  const party = useMemo(() => lPartyFromProposal(p), [p]);
  const dayOf = (service: Service) => p.days.find(({ services }) => services.some(({ id }) => id === service.id)) ?? day;
  const serviceMenu = (service: Service): MenuItem[] => {
    const owner = dayOf(service);
    const extra = props.serviceActions?.(service, owner.id, tier) ?? [];
    const forks = optionMenuItems(p, service, {
      disabled, onPatch, onMerge: setMerge,
      onForked: (next, copy, forTier) => {
        select(forTier.id);
        if (copy.type === "Stay") { setHotel({ dayId: owner.id, replaceId: copy.id }); return; }
        const nextDay = next.days.find(({ id }) => id === owner.id);
        if (nextDay) props.onEditFork(next, nextDay, copy);
      },
    });
    return [...forks, ...extra, { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: () => props.onRemove(owner, service) }];
  };
  const stayControls = (service: Service) => <StayHotelControls proposal={p} service={service} hotels={hotels} onPatch={onPatch} disabled={disabled} />;
  const optionMarker = (service: Service) => multiple ? <OptionMarker proposal={p} service={service} /> : null;

  const liveSource = p;

  // Hotels: rooms not decided yet are priced with the suggestion from the headcount (and saved with the stay).
  const hotelProposal = useMemo(() => party.roomsPlanned ? p : applyLParty(p, planRooms(party)), [p, party]);
  const roomsLine = lPartyWords(party);

  // Focus return: remember the control that opened a panel; closing the panel (Escape, Close, Back to the editor or
  // after Add) gives focus back to it, or to the day's "Add" when it is gone (the add row collapsed, or a narrow window
  // swapped the editor for the panel). `then` names one more fallback, e.g. the stay just added.
  const opener = useRef<HTMLElement | null>(null);
  // How to find the opener again when the editor re-mounts (narrow windows): a named trigger or its accessible name.
  const openerAgain = useRef<string | null>(null);
  const restoreFocus = useCallback((then?: string) => {
    const find = () => {
      const scope = root.current;
      const target = returnTarget(opener.current, [
        openerAgain.current ? scope?.querySelector<HTMLElement>(openerAgain.current) : null,
        scope?.querySelector<HTMLElement>(".lb-add > button:not(:disabled)"),
        scope?.querySelector<HTMLElement>("[data-add-trigger]:not(:disabled)"),
        then ? scope?.querySelector<HTMLElement>(then) : null,
      ]);
      if (!target) return false;
      opener.current = null;
      openerAgain.current = null;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
      return true;
    };
    // Two frames: the panel unmounts and the editor (re)mounts before we look.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!find()) setTimeout(find, 120); }));
  }, []);
  const openPanel = useCallback((kind: LPanel) => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!active?.closest(".lb-panel")) {
      opener.current = active && active !== document.body ? active : null;
      const label = active?.getAttribute("aria-label");
      openerAgain.current = active?.hasAttribute("data-region-trigger") ? "[data-region-trigger]"
        : label && !active?.closest(".lb-add-open") ? `[aria-label="${CSS.escape(label)}"]` : null;
    }
    setPanel(kind);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(".lb-panel input")?.focus());
  }, []);
  const closePanel = () => {
    setPanel(null);
    restoreFocus();
  };
  const addToDay = (entry: LEntry) => {
    if (!day) return;
    const { day: next, lineId, serviceId } = addEntry(day, entry);
    onPatch(replaceDay(p, next), `Added ${entry.name} to Day ${index + 1}`);
    const tab = kindTab[entry.kind];
    setPanel(null);
    setSection(tab);
    restoreFocus(serviceId ? `[data-service-id="${CSS.escape(serviceId)}"]` : `#lb-line-${CSS.escape(lineId)} [data-edit="title"]`);
    setNotice(tab === "itinerary" ? `${entry.name} added to Day ${index + 1}` : `${entry.name} added to Day ${index + 1} in ${lTabs.find(({ id }) => id === tab)!.label}`);
  };
  const saveHotel = (next: OperationalProposal, message: string, serviceId: string, booking?: LBooking) => {
    const withRooms = party.roomsPlanned ? next : { ...next, lRoomsPlanned: true };
    onPatch(booking ? setBooking(withRooms, serviceId, booking) : withRooms, message);
    setHotel(undefined);
    setSection("stay");
    focusAfter.current = `[data-service-id="${CSS.escape(serviceId)}"]`;
  };

  // Add a place to stay (round 2): a simple stay, priced on request, with the hotel's photo and Booked? yes / no.
  const addStay = (choice: StayChoice) => {
    const { proposal, serviceId } = addJHotel(hotelProposal, {
      hotel: stayHotel(choice.stay), dayId: choice.dayId, nights: choice.nights, roomTypeName: choice.roomTypeName, mealPlan: choice.mealPlan,
      optionIds: [], quotedTotal: null, note: choice.note,
    });
    const image = choice.stay.image;
    const withPhoto: OperationalProposal = image ? { ...proposal, days: proposal.days.map((d) => ({ ...d, services: d.services.map((s) => s.id === serviceId
      ? { ...s, photo: image, image } : s) })) } : proposal;
    setPanel(null);
    setDayId(choice.dayId);
    saveHotel(withPhoto, `Added ${choice.stay.name}`, serviceId, choice.booking);
    focusAfter.current = null;
    restoreFocus(`[data-service-id="${CSS.escape(serviceId)}"]`);
    setNotice(`${choice.stay.name} added to Stay · ${choice.nights} ${choice.nights === 1 ? "night" : "nights"}`);
  };

  // Round 3: a flight is typed (From, To, date, time) and carries Booked? like a stay. It lives in Transport.
  const addFlight = (choice: FlightChoice) => {
    const target = p.days.find(({ id }) => id === choice.dayId) ?? day;
    if (!target) return;
    const service = flightService(choice, uid());
    const next = replaceDay(p, addFlightToDay(target, service));
    onPatch(setBooking(next, service.id, choice.booking), `Added flight ${service.title}`);
    setPanel(null);
    setDayId(target.id);
    setSection("transport");
    restoreFocus(`[data-service-id="${CSS.escape(service.id)}"]`);
    setNotice(`Flight ${service.title} added`);
  };

  const commitDay = (edited: PlannerDay, event: string) => {
    const stored = p.days.find(({ id }) => id === edited.id);
    if (!stored) return;
    onPatch(replaceDay(p, edited), event);
  };
  const addDay = () => {
    const fresh = blankLDay();
    onPatch(commitLDay(p, fresh, null, p.days.length), `Added Day ${p.days.length + 1}`);
    setDayId(fresh.id);
  };
  const dayMenu: MenuItem[] = day ? [
    { id: "copy", label: "Copy day", icon: "copy", disabled: p.days.length >= 60, onSelect: () => props.onCopyDay(day) },
    { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: index === 0, onSelect: () => props.onMoveDay(day, index - 1) },
    { id: "later", label: "Move later", icon: "arrow-down", disabled: index === p.days.length - 1, onSelect: () => props.onMoveDay(day, index + 1) },
    { id: "remove", label: "Remove day", icon: "trash", destructive: true, disabled: p.days.length < 2, onSelect: () => props.onRemoveDay(day) },
  ] : [];

  const nights = useMemo(() => staysByNight(view), [view]);
  // The left day list (round 3): the customer page's own day buttons — "Day 1", "Day 2"… as outlined pills, the
  // selected day filled — so the builder and the trip guide read as one product. No other text.
  const rail = dayTab ? <nav className="lb-days" aria-label="Days">
    <ol className="lb-days-list">
      {p.days.map((d, n) => {
        const current = d.id === dayId;
        const date = dateAt(p.start, n);
        return <li key={d.id}>
          <button type="button" className="lb-days-item" id={`lb-day-${d.id}`} aria-current={current ? "true" : undefined}
            aria-label={`Day ${n + 1}${date ? `, ${dayDateLabel(date, " ")}` : ""}${d.location ? `, ${d.location}` : ""}`}
            onClick={() => setDayId(d.id)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
              const nextDay = step && p.days[n + step];
              if (!nextDay) return;
              event.preventDefault();
              setDayId(nextDay.id);
              requestAnimationFrame(() => document.getElementById(`lb-day-${nextDay.id}`)?.focus());
            }}>
            Day {n + 1}
          </button>
        </li>;
      })}
    </ol>
    <button type="button" className="lb-days-item lb-days-add" disabled={disabled || p.days.length >= 60} onClick={addDay}>
      <Icon name="plus" size="sm" />Add day
    </button>
  </nav> : null;

  const sectionProps = {
    p, view, disabled, onPatch, multiple, optionName: multiple ? tier.name : undefined,
    onEdit: props.onEdit, onRemove: props.onRemove, onAdd: props.onAdd, onAddHotel: (id: string) => { setDayId(id); setSection("stay"); openPanel("stay"); },
    serviceMenu, stayControls, optionMarker, onOpenDay: (id: string) => { setDayId(id); setSection("itinerary"); },
    onTarget: setSubTarget,
  };
  const dayProps = day && {
    p, view, day, index, disabled, onDay: commitDay, onPatch, onOpenPanel: openPanel, onSelectDay: setDayId,
    onTab: (tab: LTab) => setSection(tab), dayMenu, optionName: multiple ? tier.name : undefined,
  };
  const editService = (service: Service) => p.gStays?.[service.id] || p.jHotels?.[service.id]
    ? setHotel({ dayId: dayOf(service).id, replaceId: service.id, hotelKey: p.jHotels?.[service.id]?.hotelKey })
    : props.onEdit(dayOf(service), service);
  const content = !dayTab ? (section === "price"
      ? <PriceSection {...sectionProps} tier={tier} options={options} onSelectOption={select} onCosting={props.onCosting} />
      : section === "terms" ? <LTermsSection p={p} disabled={disabled} onPatch={onPatch} />
      : <TripSection {...sectionProps} layout={layout} onLayout={props.onLayout} onCoverDraft={setCover} onEditTravellers={props.onEditTravellers} families={familiesOf(p).length} />)
    : !dayProps ? <p className="lb-quiet">This proposal has no days yet.</p>
    : section === "itinerary" ? <ItineraryDay key={day.id} {...dayProps} />
    : section === "stay" ? <StayDay key={day.id} {...dayProps} serviceMenu={serviceMenu} onEdit={editService} stayControls={stayControls}
      roomsLine={roomsLine} onPlanRooms={party.roomsPlanned ? undefined : props.onEditTravellers} />
    : section === "notes" ? <NotesDay key={day.id} {...dayProps} />
    : <KindDay key={day.id + section} {...dayProps} tab={section} serviceMenu={serviceMenu} onEdit={editService} />;

  const dayMoves = (view.days.find(({ id }) => id === day?.id) ?? day)?.services.some((service) => tabOfService(service) === "transport") ?? false;
  // The customer view follows the selected day (or the stay / the trip part being edited).
  const target = (() => {
    if (subTarget) return subTarget;
    if (!dayTab) return jSections.find(({ id }) => id === (section === "trip" ? "trip" : section))!.target;
    // Stay: the stay that covers the selected night; with no stay that night, the day itself (its "Tonight" line).
    if (section === "stay") { const stay = nights[index]?.[0]?.service; return stay ? `#stay-${CSS.escape(stay.id)}` : `#day-${index + 1}`; }
    // Transport (fix pass 3): like Stay, the view moves to Getting around when the day has a flight or transfer.
    if (section === "transport") return dayMoves ? "#transport" : `#day-${index + 1}`;
    return `#day-${index + 1}`;
  })();
  const targetLabel = !dayTab ? (section === "price" ? "Your trip price" : section === "terms" ? "What's included" : "The cover")
    : section === "stay" && nights[index]?.[0] ? "Where you'll stay" : section === "transport" && dayMoves ? "Getting around" : `Day ${index + 1}`;

  // Round 3: tab names only (no counts, no "4 open"); the day list and the day itself say what's there.
  const tabs = lTabs.map(({ id, label }) => ({ value: id as LSection, label, icon: tabIcons[id] }));
  const tripTabs = lTripParts.map(({ id, label }) => ({ value: id as LSection, label, icon: tabIcons[id] }));

  const shareItems: MenuItem[] = [
    { id: "link", label: "Copy customer link", icon: "link", disabled: !props.share.link, description: props.share.link ? props.share.linkLabel : "Create a customer version first",
      onSelect: () => void navigator.clipboard?.writeText(props.share.link!) },
    { id: "version", label: "Create customer version", icon: "file-check", disabled: disabled || Boolean(props.share.blocked),
      description: props.share.blocked ?? "Freeze this draft so it can be shared", onSelect: props.share.onCreateVersion },
    { id: "draft", label: "Copy draft preview link", icon: "copy", description: "For your team; opens this draft", onSelect: () => void navigator.clipboard?.writeText(props.share.draftLink) },
    { id: "versions", label: "Customer versions", icon: "history", navigates: true, onSelect: props.share.onVersions },
  ];
  const stops = lRouteStops(p);
  const routeText = stops.map((stop) => `${stop.place}${stop.nights > 0 ? ` ${stop.nights}N` : ""}`).join(" → ");
  // Round 3: on wide screens the route sits at the end of the record tabs (its own slot) and the header keeps the title,
  // assignee, Customer view and Share; elsewhere it stays in the bar.
  // Fewer words: no route hint before the route exists; the days say where the trip goes.
  const route = stops.length ? <RouteLine stops={stops} label={routeText} /> : null;
  const recordBar = <div className="jb-record-bar">
    {!routeSlot && route && <div className="jb-trip">{route}</div>}
    <div className="jb-actions">
      {/* Fix pass 2: below 1360px the header keeps the title whole; Customer view shrinks to its icon. */}
      {wide && !roomy
        ? <IconButton ref={toggle} size="sm" variant="outline" icon={open && !panel ? "eye-off" : "eye"} label="Customer view"
          aria-pressed={open && !panel} onClick={() => { if (panel && open) { setPanel(null); return; } toggleView(); }} />
        : wide
        ? <Button ref={toggle} size="sm" variant={open && !panel ? "brand" : "secondary"} leadingIcon={open && !panel ? "eye-off" : "eye"}
          aria-pressed={open && !panel} onClick={() => { if (panel && open) { setPanel(null); return; } toggleView(); }}>Customer view</Button>
        : <IconButton ref={toggle} size="sm" variant="outline" icon="eye" label="Customer view" aria-expanded={overlayOpen} onClick={toggleView} />}
      <Menu trigger={<Button size="sm" variant="primary" leadingIcon="share" trailingIcon="chevron-down">Share</Button>} items={shareItems} width="md" />
    </div>
  </div>;

  const sidePanel = !panel || !day ? null
    : panel === "region" ? <RegionPanel key={"region" + day.id} day={day} dayIndex={index} date={dateAt(p.start, index)} mode={wide ? "panel" : "inline"}
      onClose={closePanel} onPick={(next, label) => { commitDay(next, `Set Day ${index + 1} to ${label}`); setPanel(null); restoreFocus("[data-region-trigger]"); setNotice(`Day ${index + 1} is in ${label}`); }} />
    : panel === "flight" ? <FlightPanel key={"flight" + day.id} proposal={p} dayId={day.id} near={day.location} mode={wide ? "panel" : "inline"}
      onClose={closePanel} onAdd={addFlight} />
    : panel === "stay" ? <StayPanel key={"stay" + day.id} proposal={p} dayId={day.id} near={day.location} mode={wide ? "panel" : "inline"}
      roomsLine={party.roomsPlanned ? lPartyWords(party) : roomSuggestionWords(party)}
      onClose={closePanel} onAdd={addStay} />
    : <AddPanel key={panel + day.id} kind={panel} proposal={p} dayIndex={index} near={day.location} hotels={hotels}
      mode={wide ? "panel" : "inline"} onAdd={addToDay} onClose={closePanel}
      onPickHotel={(picked) => { setPanel(null); setHotel({ dayId: day.id, hotelKey: picked.key }); }} />;

  return <section ref={root} className="jb lb" data-live={rightOpen ? "open" : undefined} data-rail={rail ? true : undefined}
    aria-label="Proposal builder" style={{ "--jb-live": `${panel && wide ? Math.max(width, 400) : width}px` } as React.CSSProperties}>
    {slot ? createPortal(recordBar, slot) : null}
    {routeSlot && route ? createPortal(<div className="jb-trip lb-route">{route}</div>, routeSlot) : null}
    <div className="jb-head">
      {!slot && <div className="jb-band">{recordBar}</div>}
      <div className="jb-navrow lb-navrow">
        <div className="lb-tabs">
          <SectionTabs label="Itinerary parts" idPrefix="jb-section" items={[...tabs, ...tripTabs]} value={section}
            onValueChange={(value) => { setSection(value); if (panel && (panel === "region" || kindTab[panel] !== value)) setPanel(null); }} />
        </div>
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
              onClick={() => { if (props.onAddOption) props.onAddOption(); else setOptionDialog("add"); }}>Add option</Button>
            {multiple && <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label="Option actions" disabled={disabled} />}
              items={[{ id: "manage", label: "Manage options", icon: "sliders", description: "Rename, reorder, set our pick or remove", onSelect: () => setOptionDialog("manage") }]} />}
          </span>
        </div>
      </div>
    </div>

    <div className="jb-body">
      {rail && <div className="jb-rail-slot">{rail}</div>}
      <div className="jb-main" role="tabpanel" id="jb-section-panel" aria-labelledby={`jb-section-${section}`}>
        {!wide && sidePanel ? sidePanel : content}
      </div>
      {wide && sidePanel ? sidePanel
        : liveOpen && <JLiveView source={liveSource} layout={layout} tierId={tier.id} optionName={multiple ? tier.name : undefined}
          target={target} targetLabel={targetLabel} cover={cover} device={device} onDevice={setDevice} fullPreviewHref={props.fullPreviewHref}
          onClose={closeView} mode={wide ? "panel" : "overlay"} width={width} onResize={setWidth} />}
    </div>
    <p className="lb-notice" role="status" aria-live="polite" data-shown={notice ? true : undefined}>{notice}</p>

    {hotel && <AddHotelModal key={hotel.dayId + (hotel.replaceId ?? "") + (hotel.hotelKey ?? "")} proposal={hotel.replaceId ? p : hotelProposal}
      dayId={hotel.dayId} replaceId={hotel.replaceId} initialHotelKey={hotel.hotelKey} hotels={hotels}
      selectedOptionId={tier.id} onClose={() => setHotel(undefined)} onMatchByRooms={(id) => { setHotel(undefined); props.onFindStay(id); }}
      onEditRooms={() => { setHotel(undefined); props.onEditTravellers(); }}
      askBooked={{ initial: hotel.replaceId ? p.lBookings?.[hotel.replaceId] : undefined,
        roomsNote: party.roomsPlanned ? undefined : roomSuggestionWords(party) }}
      onSave={(next, message, serviceId, booking) => saveHotel(next, message, serviceId, booking)} />}
    {optionDialog === "add" && <AddOptionModal proposal={p} defaultFrom={tier.id} onClose={() => setOptionDialog(undefined)}
      onChange={(next, event, tierId) => { onPatch(next, event); select(tierId); }} />}
    {optionDialog === "manage" && <ManageOptionsModal proposal={p} onClose={() => setOptionDialog(undefined)} onChange={onPatch}
      onAdd={() => setOptionDialog("add")} />}
    {merge && <ConfirmDialog open title={`Use ${merge.title} in every option?`} confirmLabel="Use in every option" tone="primary"
      description="The other options' versions of this item are removed."
      onOpenChange={(value) => { if (!value) setMerge(undefined); }}
      onConfirm={() => onPatch(sameInAllOptions(p, merge.id), `Used ${merge.title} in every option`)} />}
  </section>;
}
