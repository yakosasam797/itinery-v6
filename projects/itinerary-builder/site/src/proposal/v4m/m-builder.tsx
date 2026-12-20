// V4 · M proposal builder (designer feedback 2026-11-27, L round 5). One centered, continuous itinerary: every day in
// order, each a big teal numeral, its title and description, a wide region photo and one timeline holding every item
// (places, activities, stays, meals, flights, transport, notes). No left day column. The category tabs on top filter
// the same day-grouped timeline to one kind; Cover, Price and Inclusions & terms stay whole-trip tabs. The right
// column is optional: the customer view (following the day in view) or the in-page search panel; when both are
// closed the itinerary stays centered. Header, options, Share, Booked yes / no, region-first days and rooms are L's.
import { findItineraryStay } from "../v4q/catalogue";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, EmptyState, Icon, IconButton, Menu, Panel, Popover, TabBar, Tag, TextLink, Tooltip, type IconName, type MenuItem } from "@paryatech/ui";
import type { CoverDraft } from "../customer/cover-content";
import { dateAt, type PlannerDay } from "../direction-model";
import { commitLDay } from "../l-itinerary-model";
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { familiesOf } from "../v4b/families-model";
import { AddHotelModal, AddOptionModal, ManageOptionsModal, OptionMarker, optionMenuItems, sameInAllOptions, useHotelDirectory } from "../v4j";
import { appendRouteDay, routeDayContext, stayWindow } from "../route-first/model";
import { isWorksheetLayout, journeyWorkspaceLayout } from "../route-first/handoff";
import { JourneyDayEditor } from "../route-first/journey/day-editor";
import { Supplements } from "../route-first/sections";
import { RouteSetup } from "../route-first/route-setup";
import { JourneyNavigation } from "../route-first/journey/navigation";
import { JourneyDayList, type DayListAction } from "../route-first/journey/day-list.gap";
import { JourneyTransport } from "../route-first/journey/services";
import { afterWorksheetMenuCloses, JourneyAccommodation, JourneyTransportWorksheet, WorksheetHeaderActions } from "../route-first/journey/arrangements";
import { ArrangementOptions } from "../route-first/journey/arrangement-options.gap";
import { editAccommodationCell } from "../route-first/journey/inline-arrangement-model";
import { accommodationWorksheet, worksheetTransportCost, type AccommodationWindow } from "../route-first/journey/arrangement-model";
import { routeFor } from "../proposal-route-model";
import { dayDateLabel } from "../v4-itinerary";
import "../route-first/sections.css";
import "../route-first/journey/planner.css";
import "../route-first/journey/itinerary-rail.css";
import { addJHotel } from "../v4j/add-hotel";
import { makeDifferentIn, removeOptionService } from "../v4j/options";
import { isOptionArrangement } from "../v4b/tiers-model";
import { isVariantAG, isVariantAH, isVariantAL, isVariantAM, isVariantO, isVariantP, isVariantQ, isVariantR, isVariantS } from "../variant";
import { roomPlanOf } from "../v4e/rooms-model";
import { applyStayRoomPlan } from "../v4p/stay-rooms";
import { clearCommercialQuote, commercialRateCandidate, commercialServiceSignature, commercialSummary, isIllustrativeQuote, setCommercialManual, setCommercialRate, withJourneyVisitQuote, type CommercialManualQuote } from "../v4o/commercial";
import type { JBuilderProps } from "../v4j/j-builder";
import { JLiveView, clampWidth, initialLiveWidth, type LiveDevice } from "../v4j/j-live-view";
import { jSections, staysByNight, type NightStay } from "../v4j/j-model";
import { PriceSection, TripSection } from "../v4j/j-sections";
import { useJOption } from "../v4j/option-state";
import { SectionTabs } from "../v4j/section-tabs.gap";
import { KindPill, ScrollableSegments } from "./m-kind-pill";
import { AddPanel, type PanelKind } from "../v4l/l-add-panel";
import { addEntry, addFlightToDay, blankLDay, dayOfService, isLSection, lRouteStops, replaceDay, setBooking, type LEntry, type LSection } from "../v4l/l-day-model";
import { FlightPanel, flightService, type FlightChoice } from "../v4l/l-flight-panel";
import { type LStay } from "../v4l/stays";
import { returnTarget } from "../v4l/l-focus";
import type { LBooking } from "../v4l/l-proposal";
import { RegionPanel } from "../v4l/l-region-panel";
import { regionByName } from "../v4l/regions";
import { MStayPanel as StayPanel, type StayChoice, type StayPricingChoice, type StaySaveIntent } from "./m-stay-panel";
import { LTermsSection } from "../v4l/l-terms";
import { NTerms } from "../v4n/n-terms";
import { applyLParty, lPartyFromProposal, lPartyWords, planRooms, roomSuggestionWords } from "../v4l/l-travellers-model";
import { lHotels } from "../v4l/library";
import { stayHotel } from "../v4l/stays";
import { mealPlanNames, type MealPlanCode } from "../v4g";
import { editLabel, editableInPanel, entryOf, flightChoiceOf, replaceEntry, replaceFlight, type EditTarget } from "./m-edit-model";
import { detailOf, type DetailRequest } from "./m-detail-model";
import { DetailPanel } from "./m-detail-panel";
import type { MFilterTab, MKind } from "./m-timeline-model";
import { customerLeadCaptions, heroLine } from "./m-captions";
import { MDay, heroPhoto, type MAddKind } from "./m-day";
import { dayTimeline, kindOfService } from "./m-timeline-model";
import { isMRecordSection, mRecordHostId, mTabOf, type MTab } from "./m-record";
import { ItineraryViewSwitch, type ItineraryView } from "../v6/itinerary-view-switch.gap";
import "../v4j/j-builder.css";
import "../v4l/l-builder.css";
import "./m-builder.css";
import "../v6/builder-view.css";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
/** M's sections: L's plus the Places filter under Services. */
type MSection = LSection | "places" | "supplements" | "services";
const tabIcons: Record<MSection, IconName> = {
  itinerary: "route", places: "map-pin", stay: "bed", flights: "plane", transport: "car", activities: "compass", meals: "utensils", notes: "notes",
  trip: "image", price: "wallet", terms: "file-check", supplements: "ticket", services: "list",
};
/** Designer 2026-11-28 (revised): few main tabs, every one visible; the kinds live one row down, under Services. */
const mainTabs: { value: MTab; label: string; icon: IconName }[] = [
  { value: "overview", label: "Overview", icon: "layout-grid" },
  { value: "itinerary", label: "Itinerary", icon: "route" },
  { value: "services", label: "Services", icon: "list" },
  { value: "price", label: "Costing", icon: "wallet" },
  { value: "terms", label: "Inclusions & terms", icon: "file-check" },
  { value: "activity", label: "Activity", icon: "history" },
  { value: "trip", label: "Settings", icon: "settings" },
];
const previewTabs: typeof mainTabs = [
  ...mainTabs.slice(0, -2),
  { value: "preview", label: "Preview", icon: "eye" },
  mainTabs[mainTabs.length - 2],
];
const routeFirstTabs: typeof mainTabs = [
  ...mainTabs.slice(0, 2),
  { value: "stay", label: "Hotel", icon: "bed" },
  { value: "transport", label: "Transport", icon: "car" },
  { value: "supplements", label: "Supplements", icon: "ticket" },
  ...previewTabs.slice(3),
];
const unifiedItineraryTabs: typeof mainTabs = [
  ...mainTabs.slice(0, 2),
  { value: "terms", label: "Proposal content", icon: "file-check" },
  mainTabs[3],
  ...previewTabs.slice(-2),
];
const serviceTabs: { value: MSection; label: string; icon: IconName }[] = [
  { value: "stay", label: "Stays", icon: "bed" }, { value: "places", label: "Places", icon: "map-pin" }, { value: "activities", label: "Activities", icon: "compass" },
  { value: "meals", label: "Meals", icon: "utensils" }, { value: "transport", label: "Transport", icon: "car" }, { value: "notes", label: "Notes", icon: "notes" },
];
const serviceSections = new Set<string>(serviceTabs.map(({ value }) => value));
const commercialServiceTabs: typeof serviceTabs = [
  ...serviceTabs.slice(0, 1), { value: "flights", label: "Flights", icon: "plane" }, ...serviceTabs.slice(1),
];
const panelKinds = ["place", "stay", "flight", "transport", "activity", "meal"] as const;
const journeyTabs: readonly string[] = routeFirstTabs.map(({ value }) => value);
const journeyItem = (service: Service) => service.type === "Place" || service.type === "Experience";
const journeyVisit = (kind: string, includeMeals: boolean) => kind === "place" || kind === "activity" || (includeMeals && kind === "meal");
const worksheetModalKind = (kind: MPanel | null, unified: boolean) => kind !== null && kind !== "region" && (kind !== "stay" || unified);
const quoteFor = (quote?: CommercialManualQuote) => isIllustrativeQuote(quote) ? undefined : quote;
/** Panels: a kind to add, or the day's region. */
type MPanel = PanelKind | "region";
const store = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* preference only */ } },
};
const legacyLiveViewKey = "parya.v4j.customer-view";
const builderViewKey = "parya.v6.itinerary-view";
// Older V6 links each named one worksheet. They now open the shared Services tab.
const modernServicesLinks = new Set(["services", "stay", "transport", "flights", "supplements"]);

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
/** A stay's saved meal plan ("Breakfast", or a code) back to its code, for Edit stay. */
const mealCodeOf = (value: string | undefined): MealPlanCode => {
  const codes = Object.keys(mealPlanNames) as MealPlanCode[];
  return codes.find((code) => code === value || mealPlanNames[code].replace(/ \(.*\)$/, "") === value) ?? "CPAI";
};
const dayElement = (id: string) => document.getElementById(`mt-day-${id}`);

function staysForStop(nights: NightStay[][], start: number, count: number) {
  const stays = new Map<string, NightStay>();
  for (const stay of nights.slice(start, start + count).flat()) {
    if (!stays.has(stay.service.id)) stays.set(stay.service.id, stay);
  }
  return [...stays.values()];
}

export function MBuilder(props: JBuilderProps) {
  const { p, disabled, layout, onPatch } = props;
  const v6 = isVariantAM();
  const [builderView, setBuilderView] = useState<ItineraryView>(() => v6 && (urlParam("builderView") ?? store.get(builderViewKey)) === "modern" ? "modern" : "simple");
  const modern = v6 && builderView === "modern";
  const viewKey = v6 ? "parya.v6.customer-view" : legacyLiveViewKey;
  const routeFirst = Boolean(props.routeFirst);
  const routeWorkspace = routeFirst && isVariantAL();
  const unified = routeFirst && isVariantAG();
  const journeyLayout = unified ? "editable-worksheet" : routeFirst ? journeyWorkspaceLayout(urlParam("journeyLayout")) : undefined;
  const journeyRail = Boolean(journeyLayout);
  const journeyWorksheet = isWorksheetLayout(journeyLayout);
  const editableWorksheet = journeyLayout === "editable-worksheet";
  const journeyCompact = journeyLayout === "compact" || journeyWorksheet;
  const journeyDayLayout = journeyCompact ? "compact" : journeyLayout;
  const routeNeeded = routeFirst && (Boolean(p.routeSetup) || p.days.length === 0);
  const stayPlan = routeFirst && p.days.length && !p.requestedRoute && !p.route ? { ...p, route: routeFor(p) } : p;
  const [routeEditing, setRouteEditing] = useState(false);
  const [transportFocus, setTransportFocus] = useState<string>();
  const [transportEditor, setTransportEditor] = useState<{ dayId: string; serviceId?: string; addFlight?: boolean }>();
  const [supplementEditor, setSupplementEditor] = useState<string>();
  const [addStayWindow, setAddStayWindow] = useState<AccommodationWindow>();
  const [arrangementRemoval, setArrangementRemoval] = useState<{ dayId: string; service: Service }>();
  const { tier, tiers, view, options, select } = useJOption(p);
  const focusWorksheetOption = useRef<{ id: string; scope?: string } | undefined>(undefined);
  const selectOption = (id: string, restoreWorksheetFocus: boolean | string = false) => {
    if (id === tier.id) return;
    const change = () => {
      if (restoreWorksheetFocus) focusWorksheetOption.current = {
        id, scope: typeof restoreWorksheetFocus === "string" ? restoreWorksheetFocus : undefined,
      };
      select(id);
    };
    if (props.onBeforeOptionChange) props.onBeforeOptionChange(change);
    else change();
  };
  const commercial = isVariantO();
  const detailed = isVariantP();
  const rajasthan = isVariantQ();
  const s = isVariantS();
  const pricingByService = useMemo(() => commercial
    ? new Map(commercialSummary(p, tier.id).services.map((row) => [row.service.id, row]))
    : undefined, [commercial, p, tier.id]);
  const shownView = view;
  const directory = useHotelDirectory();
  const hotels = useMemo(() => [...lHotels, ...directory], [directory]);
  const multiple = tiers.length > 1;
  const [selectedSection, setSection] = useState<MSection>(() => {
    const value = urlParam("tab");
    if (modern && value && modernServicesLinks.has(value)) return "services";
    if (unified) return value === "terms" || value === "exclusions" ? "terms" : "itinerary";
    if (value === "flights") return rajasthan && !routeFirst ? "flights" : "transport";
    if (routeFirst) return value && journeyTabs.includes(value) && (isLSection(value) || value === "supplements") ? value : "itinerary";
    return value === "places" || isLSection(value) ? value : "itinerary";
  });
  const section = v6 && !modern && selectedSection !== "terms" ? "itinerary" : selectedSection;
  // The day a panel works on (the day whose "+ Add" or region was used), and the day in view (for the customer view).
  const [dayId, setDayId] = useState(() => { const value = urlParam("day"); return p.days.some(({ id }) => id === value) ? value! : p.days[0]?.id; });
  const [viewDayId, setViewDayId] = useState(dayId);
  const [expandedDayId, setExpandedDayId] = useState(() => editableWorksheet && urlParam("day") ? dayId : undefined);
  const [pendingDaySelection, setPendingDaySelection] = useState<{ id: string; action: DayListAction }>();
  const [addRouteDayOpen, setAddRouteDayOpen] = useState(false);
  const addedRouteDayForFocus = useRef<string | undefined>(undefined);
  const [addRouteDayError, setAddRouteDayError] = useState("");
  const activeJourneyDay = p.days.some(({ id }) => id === viewDayId) ? viewDayId : p.days[0]?.id;
  const [panel, setPanel] = useState<MPanel | null>(() => {
    const value = urlParam("add");
    if (value === "region" && (!rajasthan || section === "itinerary")) return value;
    if (!(panelKinds as readonly string[]).includes(value ?? "")) return null;
    const kind = value as PanelKind;
    if (routeFirst) return kindFits(kind, section, false) && (
      section === "itinerary" ? journeyVisit(kind, editableWorksheet) || unified && kind === "flight"
        : section === "stay" || section === "transport"
    ) ? kind : null;
    return !rajasthan || kindFits(kind, section, !routeFirst) ? kind : null;
  });
  const [hotel, setHotel] = useState<{ dayId: string; replaceId?: string; hotelKey?: string }>();
  const [cover, setCover] = useState<CoverDraft>();
  const [merge, setMerge] = useState<Service>();
  const [optionDialog, setOptionDialog] = useState<"add" | "manage" | "resume-manage">();
  const optionManagerOpen = useRef(false);
  const optionManagerOpener = useRef<{ button: HTMLButtonElement; scope: string } | undefined>(undefined);
  const [subTarget, setSubTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [weatherDay, setWeatherDay] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  // Designer 2026-11-28: the item being edited from its ⋯ ("Edit place"…), shown in the same right-column panel.
  const [edit, setEdit] = useState<{ kind: MKind; target: EditTarget; dayId: string } | null>(null);
  // Designer 2026-11-28: an added item clicked on its row, shown read-only in the same panel (pencil to edit).
  const [detail, setDetail] = useState<DetailRequest | null>(null);
  const wide = useWide(journeyCompact && !modern ? "(min-width: 1000px)" : undefined);
  const routeWide = useWide("(min-width: 1000px)");
  const roomy = useWide("(min-width: 1360px)");
  const narrowToolbar = useWide("(max-width: 450px)");
  const [open, setOpen] = useState(() => store.get(viewKey) === "open");
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [width, setWidth] = useState(() => clampWidth(Number(store.get(`${viewKey}-width`)) || initialLiveWidth()));
  const [device, setDevice] = useState<LiveDevice>(() => store.get(`${viewKey}-device`) === "desktop" ? "desktop" : "phone");
  const root = useRef<HTMLElement>(null);
  const routeButton = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fitLiveRef = useRef(() => {});
  const scrollerRef = useRef<HTMLElement | null>(null);
  const focusAfter = useRef<string | null>(null);
  const focusReturn = useRef(0);
  useLayoutEffect(() => {
    const target = focusWorksheetOption.current;
    if (target?.id !== tier.id) return;
    focusWorksheetOption.current = undefined;
    const group = target.scope ? `[data-arrangement-options="${target.scope}"]` : ".journey-worksheet-controls";
    const selected = root.current?.querySelector<HTMLElement>(`${group} [role="radio"][aria-checked="true"]`);
    selected?.focus({ preventScroll: true });
  }, [tier.id]);

  const index = Math.max(0, p.days.findIndex(({ id }) => id === dayId));
  const day = p.days[index];
  const dayLocation = day && (day.location || (journeyRail || p.routeDayAuthoring === "manual" ? routeDayContext(p, day.id) : undefined) || "");
  const viewIndex = Math.max(0, p.days.findIndex(({ id }) => id === viewDayId));
  // Designer 2026-11-28: one tab row. The record's Overview, Costing and Activity show here, under the same tabs.
  const record = props.record;
  const r = Boolean(record && isVariantR());
  const recordTab = record && isMRecordSection(record.section) ? mTabOf(record.section) : null;
  const activeTab: MTab = recordTab ?? section;
  const unifiedItinerary = unified && activeTab === "itinerary";
  const modernItinerary = modern && activeTab === "itinerary";
  const modernServices = modern && activeTab === "services";
  const stackedWorksheets = modernServices || unifiedItinerary && !modern;
  const stayWorksheetActive = section === "stay" || (unifiedItinerary || modernServices) && panel === "stay";
  const arrangementPanel = journeyWorksheet && (modernServices || stayWorksheetActive || section === "transport" || unifiedItinerary && panel === "flight");
  const wideItemPanel = wide && !arrangementPanel;
  const itemInModal = editableWorksheet && worksheetModalKind(panel, unified);
  const dayTab = section !== "trip" && section !== "price" && section !== "terms" && section !== "supplements";
  const settings = recordTab === "trip" ? props.settings : undefined;
  const settingsActive = r && recordTab === "trip";
  const itineraryTools = !props.settings || activeTab === "itinerary" || modernServices
    || (rajasthan && !recordTab && (serviceSections.has(section) || section === "flights"));
  const costingOptions = rajasthan && recordTab === "price" && !routeWorkspace;
  const sectionOptions = modern ? modernItinerary : routeFirst ? !routeWorkspace && (unifiedItinerary || activeTab === "stay" || activeTab === "transport"
    || editableWorksheet && activeTab === "supplements") : itineraryTools;
  const renderWorksheetCosting = editableWorksheet && recordTab === "price" ? props.renderCosting : undefined;
  const inlineWorksheetActions = editableWorksheet && !modern && (sectionOptions || Boolean(renderWorksheetCosting));
  const unifiedOptions = unified && inlineWorksheetActions && !routeWorkspace;
  const itemPanelAllowed = (!props.settings || (!recordTab && dayTab)) && !routeNeeded && !routeEditing;
  const lastItineraryRequest = useRef(props.itineraryRequest);
  useLayoutEffect(() => {
    if (lastItineraryRequest.current === props.itineraryRequest) return;
    lastItineraryRequest.current = props.itineraryRequest;
    setSection("itinerary");
    setPanel(null);
    setDetail(null);
    setEdit(null);
    scrollerRef.current?.scrollTo({ top: 0 });
  }, [props.itineraryRequest]);
  useEffect(() => { if (!p.days.some(({ id }) => id === dayId)) setDayId(p.days[Math.min(index, p.days.length - 1)]?.id); }, [p.days, dayId, index]);
  useEffect(() => { setUrlParam("tab", section); setSubTarget(null); }, [section]);
  useEffect(() => {
    if (editableWorksheet || viewDayId) setUrlParam("day", (editableWorksheet && !modern ? expandedDayId : viewDayId) ?? null);
  }, [editableWorksheet, expandedDayId, modern, viewDayId]);
  useEffect(() => { setUrlParam("add", panel); }, [panel]);
  useEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(".lb-panel input")?.focus());
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { store.set(`${viewKey}-width`, String(width)); }, [viewKey, width]);
  useEffect(() => { store.set(`${viewKey}-device`, device); }, [viewKey, device]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 4000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    const selector = focusAfter.current;
    if (!selector) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(selector);
      if (target) { focusAfter.current = null; target.focus({ preventScroll: true }); target.scrollIntoView({ block: "nearest" }); }
    });
    return () => cancelAnimationFrame(frame);
  });

  // Sticky header offsets, the right column's height, and which day is in view (the customer view follows it).
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    let scroller: HTMLElement | null = element.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    scrollerRef.current = scroller;
    const head = element.querySelector<HTMLElement>(".jb-head");
    const stickyHeight = () => head && getComputedStyle(head).display === "contents"
      ? element.querySelector<HTMLElement>(".jb-tabs")?.offsetHeight ?? 0 : head?.offsetHeight ?? 0;
    const measure = () => {
      element.style.setProperty("--jb-head", `${stickyHeight()}px`);
      element.style.setProperty("--jb-top", `${Math.max(0, scroller?.getBoundingClientRect().top ?? 0)}px`);
      if (editableWorksheet && scroller) {
        element.style.setProperty("--journey-viewport-block", `${scroller.clientHeight}px`);
      }
    };
    let raf = 0;
    const fitLive = () => {
      raf = 0;
      const frame = scroller?.getBoundingClientRect();
      const frameTop = frame?.top ?? 0;
      // The day in view: the last day whose top has passed a line a little under the sticky header.
      const line = frameTop + stickyHeight() + 120;
      let current: string | undefined;
      element.querySelectorAll<HTMLElement>(".mt-day").forEach((node) => { if (!current || node.getBoundingClientRect().top <= line) current = node.id.slice("mt-day-".length); });
      const atEnd = scroller && scroller.scrollTop > 0 ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 4 : false;
      if (atEnd) { const days = element.querySelectorAll<HTMLElement>(".mt-day"); const last = days[days.length - 1]; if (last) current = last.id.slice("mt-day-".length); }
      const found: string | undefined = current;
      if (found && (!journeyRail || modern)) setViewDayId((was) => was === found ? was : found);
      const live = element.querySelector<HTMLElement>(".jb-live[data-mode='panel']");
      if (!live) return;
      const body = element.querySelector<HTMLElement>(".jb-body");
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
  }, [editableWorksheet, journeyRail, modern]);

  /** Bring a day's top under the sticky header. */
  const scrollToDay = useCallback((id: string, behavior: ScrollBehavior = "smooth") => {
    const node = document.getElementById(`journey-day-row-${id}`) ?? dayElement(id);
    const scroller = scrollerRef.current;
    if (!node) return;
    if (!scroller) { node.scrollIntoView({ block: "start", behavior }); return; }
    const head = root.current?.querySelector<HTMLElement>(".jb-head")?.offsetHeight ?? 0;
    const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - head - 16;
    scroller.scrollTo({ top: Math.max(0, top), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : behavior });
  }, []);
  // A deep link with &day= opens on that day.
  useEffect(() => {
    const target = urlParam("day");
    if (!target || target === p.days[0]?.id) return;
    const frame = requestAnimationFrame(() => scrollToDay(target, "auto"));
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Switching tabs keeps the same day in view.
  const keepDay = useRef<string | undefined>(undefined);
  const changeSection = (value: MSection) => {
    keepDay.current = viewDayId;
    setSection(value);
    if (rajasthan && value !== section) {
      if (modern) {
        setTransportEditor(undefined);
        setSupplementEditor(undefined);
      }
      setPanel(null);
      setEdit(null);
      setDetail(null);
      setNoteDraft(null);
    } else if (panel && (panel === "region" || !kindFits(panel, value, rajasthan && !routeFirst))) setPanel(null);
  };
  const openRouteSetup = () => {
    focusReturn.current += 1;
    if (recordTab) record?.onSection("Itinerary");
    changeSection("itinerary");
    setPanel(null);
    setDetail(null);
    setEdit(null);
    setRouteEditing(true);
    keepDay.current = undefined;
    if (editableWorksheet && !routeNeeded && !routeWorkspace) return;
    scrollerRef.current?.scrollTo({ top: 0 });
    requestAnimationFrame(() => {
      const heading = root.current?.querySelector<HTMLElement>(journeyRail && !routeNeeded && !routeWorkspace
        ? ".lb-panel:has(#journey-route-editor) .lb-panel-title h2"
        : ".route-first-editor h2");
      heading?.focus({ preventScroll: true });
    });
  };
  const closeRouteSetup = () => {
    setRouteEditing(false);
    if (editableWorksheet && !routeNeeded && !routeWorkspace) return;
    if (journeyRail) scrollerRef.current?.scrollTo({ top: 0 });
    requestAnimationFrame(() => {
      const dayHeading = journeyRail ? ".journey-rail-day-header .mt-day-line" : ".journey-day-header h2";
      const control = routeNeeded && !routeWorkspace ? root.current?.querySelector<HTMLElement>(dayHeading) : routeButton.current;
      control?.focus({ preventScroll: true });
    });
  };
  useLayoutEffect(() => {
    const id = keepDay.current;
    keepDay.current = undefined;
    if (!editableWorksheet && (journeyRail || routeFirst && section !== "itinerary")) scrollerRef.current?.scrollTo({ top: 0 });
    else if ((!editableWorksheet || modernItinerary) && id && dayTab && id !== p.days[0]?.id) scrollToDay(id, "auto");
    fitLiveRef.current();
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  const canShowLive = (!routeFirst || modernItinerary && !routeNeeded && !routeEditing) && itineraryTools;
  const liveOpen = canShowLive && (wide ? open : overlayOpen);
  const editExistingRoute = journeyRail && !routeNeeded && !recordTab && section === "itinerary" && routeEditing;
  const editRouteInWorkspace = routeWorkspace && editExistingRoute;
  const editRouteInModal = !routeWorkspace && editableWorksheet && editExistingRoute;
  const editRouteInPanel = !routeWorkspace && !editableWorksheet && editExistingRoute;
  const anyPanel = editRouteInPanel || itemPanelAllowed && (panel !== null && !itemInModal || detail !== null);
  const rightOpen = (editRouteInPanel ? routeWide : wideItemPanel) && ((!recordTab && anyPanel) || liveOpen || (!props.settings && anyPanel));
  useLayoutEffect(() => fitLiveRef.current(), [liveOpen, panel, detail, editRouteInPanel]);
  const toggleView = () => {
    if (wide) { const next = !open; setOpen(next); store.set(viewKey, next ? "open" : "closed"); if (next) { setPanel(null); setDetail(null); } }
    else if (rajasthan) {
      const preview = new URL(props.fullPreviewHref);
      preview.hash = target;
      window.open(preview.href, "_blank", "noopener,noreferrer");
    }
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
    if (routeFirst && (journeyItem(service) || editableWorksheet && service.type === "Meal")) return [
      { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: () => props.onRemove(owner, service) },
    ];
    const extra = props.serviceActions?.(service, owner.id, tier) ?? [];
    const forks = optionMenuItems(p, service, {
      disabled, onPatch, onMerge: setMerge,
      onForked: (next, copy, forTier) => {
        select(forTier.id);
        if (commercial) {
          const copiedDay = next.days.find(({ id }) => id === owner.id);
          const item = copiedDay && dayTimeline({ day: copiedDay, tonight: [] }).find(({ service }) => service?.id === copy.id);
          if (copiedDay && (item || copy.type === "Stay")) {
            startEdit(copiedDay)(copy.type === "Stay" ? "stay" : item!.kind, { serviceId: copy.id, lineId: item?.lineId });
            return;
          }
        }
        if (copy.type === "Stay") { setHotel({ dayId: owner.id, replaceId: copy.id }); return; }
        const nextDay = next.days.find(({ id }) => id === owner.id);
        if (nextDay) props.onEditFork(next, nextDay, copy);
      },
    });
    const costing: MenuItem[] = pricingByService?.has(service.id) && props.onOpenCostingService
      ? [{ id: "costing", label: "Open in Costing", icon: "wallet", onSelect: () => props.onOpenCostingService?.(service.id) }] : [];
    return [...forks, ...extra, ...costing, { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: () => props.onRemove(owner, service) }];
  };
  const optionMarker = (service: Service) => multiple && !routeFirst ? <OptionMarker proposal={p} service={service} /> : null;
  const hotelProposal = useMemo(() => party.roomsPlanned ? p : applyLParty(p, planRooms(party)), [p, party]);
  const infantIds = s ? p.l?.travellers.filter(({ category }) => category === "Infant").map(({ id }) => id) : undefined;
  const roomsLine = lPartyWords(party, infantIds);

  // Focus return (as L): closing a panel gives focus back to its opener, else to that day's "Add".
  const opener = useRef<HTMLElement | null>(null);
  const restoreFocus = useCallback((then?: string, forDay?: string, fallback?: string) => {
    const request = ++focusReturn.current;
    const previousOpener = opener.current;
    opener.current = null;
    const find = () => {
      const scope = root.current;
      const dayScope = forDay ? dayElement(forDay) : null;
      const addKind = previousOpener?.dataset.addTrigger;
      const target = returnTarget(previousOpener, [
        then ? scope?.querySelector<HTMLElement>(then) : null,
        fallback ? scope?.querySelector<HTMLElement>(fallback) : null,
        addKind ? dayScope?.querySelector<HTMLElement>(`[data-add-trigger="${CSS.escape(addKind)}"]:not(:disabled)`) : null,
        dayScope?.querySelector<HTMLElement>(".lb-add > button:not(:disabled)"),
        dayScope?.querySelector<HTMLElement>("[data-add-trigger]:not(:disabled)"),
      ]);
      if (!target) return false;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
      return true;
    };
    // The panel unmounts over the next frames and can take focus down with it, so check again shortly after and land
    // on the day's "Add" if focus fell back to the page (fix pass 1: Esc sometimes left focus on the body).
    const lost = () => !document.activeElement || document.activeElement === document.body;
    const settle = (tries: number) => {
      if (request !== focusReturn.current) return;
      const found = find();
      if (tries > 0) setTimeout(() => { if (!found || lost()) settle(tries - 1); }, found ? 160 : 120);
    };
    requestAnimationFrame(() => requestAnimationFrame(() => settle(3)));
  }, []);
  const openPanel = useCallback((kind: MPanel, forDay: string, focusBack = false, keepSelectedDay = false) => {
    focusReturn.current += 1;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // The add row collapses after a choice, so its "Add" is the opener to come back to.
    if (!active?.closest(".lb-panel")) opener.current = active?.closest(".lb-add-open") ? null : active && active !== document.body ? active : null;
    setDayId(forDay);
    if (journeyRail && !keepSelectedDay) setViewDayId(forDay);
    if (editableWorksheet && (kind === "region" || journeyVisit(kind, true))) setExpandedDayId(forDay);
    setDetail(null);
    setPanel(kind);
    if (editableWorksheet && worksheetModalKind(kind, unified)) return;
    requestAnimationFrame(() => {
      const initialControl = focusBack ? '.lb-panel-head [aria-label="Back"]' : ".lb-panel input";
      document.querySelector<HTMLElement>(initialControl)?.focus({ preventScroll: focusBack });
    });
  }, [editableWorksheet, journeyRail, unified]);
  const { addStayDayId, onAddStayOpened } = props;
  useEffect(() => {
    if (!addStayDayId || record?.section !== "Itinerary") return;
    if (routeFirst) setSection(modern ? "services" : unified ? "itinerary" : "stay");
    else if (section !== "itinerary") return;
    setViewDayId(addStayDayId);
    openPanel("stay", addStayDayId);
    if (wide && !unified) requestAnimationFrame(() => scrollToDay(addStayDayId, "auto"));
    onAddStayOpened?.();
  }, [addStayDayId, modern, onAddStayOpened, openPanel, record?.section, routeFirst, scrollToDay, section, unified, wide]);
  /** The ⋯ of an edited row, on its day (a stay shows on each of its nights). */
  const visibleDayId = (id: string) => journeyRail && !modern ? activeJourneyDay ?? id : id;
  const timelineRowMore = (forDay: string, target: EditTarget) =>
    `#mt-day-${CSS.escape(visibleDayId(forDay))} ${target.serviceId
      ? `[data-service-id="${CSS.escape(target.serviceId)}"]` : `#lb-line-${CSS.escape(target.lineId ?? "")}`} .mt-more button`;
  const worksheetRowMore = (serviceId: string) =>
    `.journey-worksheet [role="row"]:has([data-service-id="${CSS.escape(serviceId)}"]) [aria-haspopup="menu"]`;
  const rowMore = (forDay: string, target: EditTarget) => (unifiedItinerary || modernServices) && target.serviceId
    ? [
      `.journey-worksheet [data-hotel-cell][data-service-id="${CSS.escape(target.serviceId)}"]`,
      worksheetRowMore(target.serviceId),
      timelineRowMore(forDay, target),
    ].join(", ")
    : arrangementPanel && target.serviceId
    ? editableWorksheet && stayWorksheetActive
      ? `.journey-worksheet [data-hotel-cell][data-service-id="${CSS.escape(target.serviceId)}"]`
      : worksheetRowMore(target.serviceId)
    : journeyRail && section === "transport" && target.serviceId
    ? `[data-transport-id="${CSS.escape(target.serviceId)}"] [aria-haspopup="menu"]`
    : timelineRowMore(forDay, target);
  const closePanel = () => {
    const from = dayId;
    const back = edit ? rowMore(edit.dayId, edit.target)
      : editableWorksheet && panel === "region" ? modern
        ? `#mt-day-${CSS.escape(from)} [data-region-trigger]`
        : `#journey-day-row-${CSS.escape(from)} [data-day-editor-trigger]`
      : arrangementPanel ? stayWorksheetActive && !unified && addStayWindow?.dayId !== undefined
        ? `#journey-add-${CSS.escape(addStayWindow.dayId)}` : stayWorksheetActive ? "#journey-accommodation-add"
          : routeWorkspace && editableWorksheet ? "#journey-transport-add" : "#journey-transport-add-flight"
      : undefined;
    setPanel(null);
    setEdit(null);
    setAddStayWindow(undefined);
    restoreFocus(back, visibleDayId(from), stayWorksheetActive ? "#journey-accommodation-add" : undefined);
  };
  const itemDay = (day: PlannerDay, target: EditTarget) =>
    routeFirst && target.serviceId ? dayOfService(p, target.serviceId) ?? day : day;
  const startEdit = (d: PlannerDay) => (kind: MKind, target: EditTarget) => {
    if (kind === "note" || kind === "team-note") return;
    if (modern && kind === "transport") {
      changeSection("services");
      setTransportEditor({ dayId: d.id, serviceId: target.serviceId });
      return;
    }
    if (modern && target.serviceId && d.services.some(({ id, type }) => id === target.serviceId && type === "Extra")) {
      changeSection("services");
      setSupplementEditor(target.serviceId);
      return;
    }
    if (editableWorksheet && (section === "stay" || unifiedItinerary || modernServices) && kind === "stay") {
      opener.current = null;
      setEdit({ kind, target, dayId: d.id });
      setPanel("stay");
      setDetail(null);
      setDayId(d.id);
      return;
    }
    const focusBack = rajasthan && kind === "stay";
    const focusStayBack = () => root.current?.querySelector<HTMLElement>('.lb-panel-head [aria-label="Back"]')?.focus({ preventScroll: true });
    if (focusBack && document.activeElement?.closest('[role="menu"]')) {
      const trigger = rowMore(d.id, target);
      // Menu dismissal can restore focus after the stay panel has already opened.
      const afterMenu = (event: FocusEvent) => {
        const control = event.target;
        if (!(control instanceof HTMLElement) || !control.matches(trigger)) return;
        document.removeEventListener("focusin", afterMenu);
        clearTimeout(expires);
        requestAnimationFrame(() => {
          if (document.activeElement === control) focusStayBack();
        });
      };
      const expires = window.setTimeout(() => document.removeEventListener("focusin", afterMenu), 1000);
      document.addEventListener("focusin", afterMenu);
    }
    setEdit({ kind, target, dayId: d.id });
    openPanel(kind === "place" || kind === "activity" || kind === "meal" || kind === "transport" || kind === "flight" || kind === "stay" ? kind : "place", d.id, focusBack, true);
    opener.current = null;
    if (editableWorksheet) return;
    // The row menu hands focus back to its ⋯ as it closes; then move it into the panel's first field.
    // (The menu's own focus return can land after its exit animation, so check a few times while focus is outside.)
    for (const wait of [80, 220, 420]) window.setTimeout(() => {
      const panelNode = document.querySelector<HTMLElement>(".lb-panel");
      if (!panelNode || panelNode.contains(document.activeElement)) return;
      if (focusBack) {
        focusStayBack();
      } else {
        panelNode.querySelector<HTMLElement>(".pt-control__input")?.focus();
      }
    }, wait);
  };
  const editExistingStay = (serviceId: string) => {
    const stayDay = p.days.find(({ services }) => services.some(({ id }) => id === serviceId));
    if (stayDay) startEdit(stayDay)("stay", { serviceId });
  };
  useLayoutEffect(() => {
    const serviceId = props.editJourneyServiceId;
    if (!routeFirst || !serviceId || record?.section !== "Itinerary") return;
    const owner = dayOfService(p, serviceId);
    const service = owner?.services.find(({ id }) => id === serviceId);
    if (!owner || !service) {
      props.onEditJourneyServiceOpened?.();
      return;
    }
    const kind = service.type === "Stay" ? "stay" : service.type === "Place" ? "place" : service.type === "Experience" ? "activity"
      : modern && service.type === "Meal" ? "meal" : null;
    setSection(modern
      ? kind && kind !== "stay" ? "itinerary" : "services"
      : unified || kind && kind !== "stay" ? "itinerary" : kind === "stay" ? "stay" : "transport");
    setRouteEditing(false);
    if (journeyRail) setViewDayId(owner.id);
    if (modern) {
      setExpandedDayId(owner.id);
      if (kind && kind !== "stay") requestAnimationFrame(() => scrollToDay(owner.id, "auto"));
      if (!kind) focusAfter.current = service.type === "Extra"
        ? `.journey-worksheet [role="row"]:has([data-extra-id="${CSS.escape(serviceId)}"]) [aria-haspopup="menu"]`
        : worksheetRowMore(serviceId);
    }
    if (kind) startEdit(owner)(kind, { serviceId });
    else setTransportFocus(serviceId);
    props.onEditJourneyServiceOpened?.();
  });
  /** The row's name (every kind has one), to give focus back to when the detail view closes. */
  const rowName = (forDay: string, target: EditTarget) => `#mt-day-${CSS.escape(visibleDayId(forDay))} ${target.serviceId
    ? `[data-service-id="${CSS.escape(target.serviceId)}"]` : `#lb-line-${CSS.escape(target.lineId ?? "")}`} .mt-name`;
  const viewItem = (d: PlannerDay) => (kind: MKind, target: EditTarget, photo?: string) => {
    if (kind === "place" && journeyWorksheet && wideItemPanel && itemPanelAllowed && !recordTab) props.onOpenPlacePanel?.();
    setPanel(null);
    setEdit(null);
    setDayId(d.id);
    setDetail({ kind, target, dayId: d.id, photo });
  };
  const closeDetail = () => {
    const was = detail;
    setDetail(null);
    opener.current = null;
    if (was) restoreFocus(rowName(was.dayId, was.target), visibleDayId(was.dayId));
  };
  const editFromDetail = () => {
    const was = detail;
    const d = was && p.days.find(({ id }) => id === was.dayId);
    if (!was || !d) return;
    setDetail(null);
    startEdit(d)(was.kind, was.target);
  };
  const finishEdit = (forDay: string, target: EditTarget, message: string) => {
    setPanel(null);
    setEdit(null);
    opener.current = null;
    restoreFocus(rowMore(forDay, target), visibleDayId(forDay));
    setNotice(message);
  };
  const isolateForEdit = (target: EditTarget) => {
    if (!commercial || !multiple || !target.serviceId) return { proposal: p, target };
    const { proposal, service } = makeDifferentIn(p, target.serviceId, tier.id);
    return { proposal, target: { ...target, serviceId: service.id } };
  };
  const saveEdit = (entry: LEntry, quote?: CommercialManualQuote | null) => {
    if (!edit) return;
    const shared = routeFirst && journeyVisit(entry.kind, editableWorksheet);
    const { proposal, target } = shared ? { proposal: p, target: edit.target } : isolateForEdit(edit.target);
    const targetDay = proposal.days.find(({ id }) => id === edit.dayId);
    if (!targetDay) return;
    const { day: next, serviceId, lineId } = replaceEntry(targetDay, target, r ? { ...entry, price: undefined } : entry,
      shared ? { costablePlace: true } : undefined);
    const n = proposal.days.indexOf(targetDay) + 1;
    const changed = replaceDay(proposal, next);
    onPatch(serviceId && shared && quote !== undefined ? withJourneyVisitQuote(changed, serviceId, quote) : changed, `Edited ${entry.name} on Day ${n}`);
    finishEdit(targetDay.id, { serviceId, lineId }, `${entry.name} saved on Day ${n}`);
  };
  const saveFlightEdit = (choice: FlightChoice) => {
    if (!edit) return;
    const { proposal, target } = isolateForEdit(edit.target);
    const id = target.serviceId;
    if (!id) return;
    const next = replaceFlight(proposal, id, choice, flightService, !r);
    onPatch(next, `Edited flight ${choice.from} → ${choice.to}`);
    setDayId(choice.dayId);
    finishEdit(choice.dayId, { serviceId: id }, `Flight ${choice.from.trim()} → ${choice.to.trim()} saved`);
  };
  const addToDay = (entry: LEntry, quote?: CommercialManualQuote | null) => {
    if (!day) return;
    const shared = routeFirst && journeyVisit(entry.kind, editableWorksheet);
    const { day: next, lineId, serviceId } = addEntry(day, r ? { ...entry, price: undefined } : entry,
      shared ? { costablePlace: true } : undefined);
    const scoped = commercial && multiple && serviceId && !shared && !routeWorkspace
      ? { ...next, services: next.services.map((s) => s.id === serviceId ? { ...s, tierIds: [tier.id] } : s) }
      : next;
    const changed = replaceDay(p, scoped);
    onPatch(serviceId && shared && quote !== undefined ? withJourneyVisitQuote(changed, serviceId, quote) : changed, `Added ${entry.name} to Day ${index + 1}`);
    setPanel(null);
    opener.current = null;
    restoreFocus(serviceId ? `[data-service-id="${CSS.escape(serviceId)}"]` : `#lb-line-${CSS.escape(lineId)} [data-edit="title"]`, day.id);
    setNotice(`${entry.name} added to Day ${index + 1}`);
  };
  const addPlacesToDay = (entries: LEntry[]) => {
    if (!day || disabled || !entries.length) return;
    let next = day;
    let firstServiceId: string | undefined;
    for (const entry of entries) {
      const result = addEntry(next, { ...entry, price: undefined }, { costablePlace: true });
      firstServiceId ??= result.serviceId;
      next = result.day;
    }
    const message = `${entries.length} places added to Day ${index + 1}`;
    onPatch(replaceDay(p, next), message);
    setPanel(null);
    opener.current = null;
    if (firstServiceId) restoreFocus(`[data-service-id="${CSS.escape(firstServiceId)}"]`, day.id);
    setNotice(message);
  };
  const saveHotel = (next: OperationalProposal, message: string, serviceId: string, booking?: LBooking) => {
    const withRooms = party.roomsPlanned ? next : { ...next, lRoomsPlanned: true };
    onPatch((!r || routeFirst) && booking ? setBooking(withRooms, serviceId, booking) : withRooms, message);
    setHotel(undefined);
    focusAfter.current = `[data-service-id="${CSS.escape(serviceId)}"]`;
  };
  const prepareStay = (choice: StayChoice, replaceId?: string, source = replaceId ? p : hotelProposal) => {
    const hotel = stayHotel(choice.stay);
    const result = addJHotel(source, {
      hotel: r ? { ...hotel, card: undefined } : hotel, dayId: choice.dayId, nights: choice.nights, roomTypeName: choice.roomTypeName, mealPlan: choice.mealPlan,
      optionIds: commercial && multiple ? [tier.id] : [], quotedTotal: null, note: choice.note, replaceId,
      ...(rajasthan && { onRequest: true }),
    });
    const ops = result.proposal.operations;
    let proposal = result.proposal;
    const previousHotel = r && replaceId ? source.jHotels?.[replaceId] : undefined;
    if (previousHotel && previousHotel.hotelKey === hotel.key) {
      const { status, history } = previousHotel;
      proposal = { ...proposal, jHotels: {
        ...proposal.jHotels, [result.serviceId]: { ...proposal.jHotels![result.serviceId], status, history },
      } };
    }
    if (commercial && replaceId && ops?.rateQuotes?.[replaceId]
      && commercialServiceSignature(source, replaceId) !== commercialServiceSignature(proposal, replaceId)) {
      const { [replaceId]: _previous, ...rateQuotes } = ops.rateQuotes;
      proposal = { ...proposal, operations: { ...ops, rateQuotes } };
    }
    if (detailed && choice.roomPlan) proposal = applyStayRoomPlan(proposal, result.serviceId, choice.roomPlan, props.commercialSupply);
    const replacedStay = editableWorksheet && replaceId ? source.days.flatMap(({ services }) => services)
      .find(({ id }) => id === replaceId)?.customerStay : undefined;
    if (replacedStay) proposal = { ...proposal, days: proposal.days.map((day) => ({
      ...day, services: day.services.map((line) => line.id === result.serviceId && line.customerStay
        ? { ...line, customerStay: { ...line.customerStay, destination: replacedStay.destination,
          rooms: isVariantAH() && choice.roomPlan ? line.customerStay.rooms : replacedStay.rooms } } : line),
    })) };
    return { ...result, proposal };
  };
  const stayRateCandidate = (choice: StayChoice, replaceId?: string) => {
    const { proposal, serviceId } = prepareStay(choice, replaceId);
    return commercialRateCandidate(proposal, serviceId, props.commercialSupply);
  };
  const stayQuoteService = (choice: StayChoice, replaceId?: string) => {
    const { proposal, serviceId } = prepareStay(choice, replaceId);
    const service = dayOfService(proposal, serviceId)?.services.find(({ id }) => id === serviceId);
    if (!service) throw new Error("Choose a hotel and stay dates first.");
    return { proposal, service };
  };
  const addStay = (choice: StayChoice, replaceId?: string, pricing?: StayPricingChoice, intent?: StaySaveIntent) => {
    const existing = replaceId && intent?.quoteInputsUnchanged ? replaceId : undefined;
    const booked = existing ? p.lBookings?.[existing] : undefined;
    const bookingChanged = (!r || routeFirst) && (Boolean(booked?.booked) !== choice.booking.booked
      || (choice.booking.booked && (booked?.confirmation ?? "") !== (choice.booking.confirmation?.trim() ?? "")));
    const note = choice.note.trim();
    const oldNote = existing
      ? p.jHotels?.[existing]?.note ?? dayOfService(p, existing)?.services.find(({ id }) => id === existing)?.internalNote ?? ""
      : "";
    const noteChanged = note !== oldNote;
    const isolated = replaceId && (!existing || bookingChanged || noteChanged) ? isolateForEdit({ serviceId: replaceId }) : undefined;
    let { proposal, serviceId } = existing
      ? { proposal: isolated?.proposal ?? p, serviceId: isolated?.target.serviceId ?? existing }
      : prepareStay(choice, isolated?.target.serviceId, isolated?.proposal);
    if (!r && commercial && pricing?.rateCard) {
      const { quote, reason } = commercialRateCandidate(proposal, serviceId, props.commercialSupply);
      if (!quote) throw new Error(reason ?? "No applicable rate card available.");
      proposal = { ...proposal, ...setCommercialRate(proposal, tier.id, serviceId, quote) };
    }
    if (commercial && pricing?.manual)
      proposal = { ...proposal, ...setCommercialManual(proposal, tier.id, serviceId, pricing.manual) };
    if (routeFirst && pricing?.clearManual)
      proposal = { ...proposal, ...clearCommercialQuote(proposal, tier.id, serviceId) };
    const image = existing ? undefined : choice.stay.image;
    const withPhoto: OperationalProposal = image ? { ...proposal, days: proposal.days.map((d) => ({ ...d, services: d.services.map((s) => s.id === serviceId
      ? { ...s, photo: image, image } : s) })) } : proposal;
    setPanel(null);
    setDayId(choice.dayId);
    setAddStayWindow(undefined);
    if (existing) {
      if (noteChanged) {
        const record = proposal.jHotels?.[serviceId];
        const stayDay = dayOfService(proposal, serviceId);
        if (record) proposal = { ...proposal, jHotels: { ...proposal.jHotels, [serviceId]: { ...record, note } } };
        else if (stayDay) proposal = replaceDay(proposal, { ...stayDay,
          services: stayDay.services.map((service) => service.id === serviceId ? { ...service, internalNote: note } : service) });
      }
      if (bookingChanged) proposal = setBooking(proposal, serviceId, choice.booking);
      if (bookingChanged || noteChanged || pricing?.manual || pricing?.clearManual)
        onPatch(proposal, `Updated staff details for ${choice.stay.name}`);
    } else {
      saveHotel(withPhoto, `Added ${choice.stay.name}`, serviceId, choice.booking);
    }
    focusAfter.current = null;
    if (intent?.openCosting && props.onOpenCostingService) {
      setEdit(null);
      opener.current = null;
      props.onOpenCostingService(serviceId);
      return;
    }
    if (replaceId) { finishEdit(choice.dayId, { serviceId }, `${choice.stay.name} saved · ${choice.nights} ${choice.nights === 1 ? "night" : "nights"}`); return; }
    opener.current = null;
    restoreFocus(arrangementPanel ? rowMore(choice.dayId, { serviceId }) : `[data-service-id="${CSS.escape(serviceId)}"]`, choice.dayId);
    setNotice(`${choice.stay.name} added · ${choice.nights} ${choice.nights === 1 ? "night" : "nights"}`);
  };
  const addFlight = (choice: FlightChoice, supplierAmount?: number) => {
    const target = p.days.find(({ id }) => id === choice.dayId) ?? day;
    if (!target) return;
    const flight = flightService(choice, uid());
    const service = commercial && multiple && !routeWorkspace ? { ...flight, tierIds: [tier.id] } : flight;
    const planned = replaceDay(p, addFlightToDay(target, service));
    const next = supplierAmount === undefined ? planned : {
      ...planned, ...worksheetTransportCost(planned, tier.id, service.id, supplierAmount),
    };
    onPatch(r ? next : setBooking(next, service.id, choice.booking), `Added flight ${service.title}`);
    setPanel(null);
    setDayId(target.id);
    opener.current = null;
    restoreFocus(arrangementPanel ? rowMore(target.id, { serviceId: service.id }) : `[data-service-id="${CSS.escape(service.id)}"]`, target.id);
    setNotice(`Flight ${service.title} added to Day ${p.days.indexOf(target) + 1}`);
  };

  const commitDay = (edited: PlannerDay, event: string) => {
    if (!p.days.some(({ id }) => id === edited.id)) return;
    onPatch(replaceDay(p, edited), event);
  };
  const addDay = () => {
    const fresh = blankLDay();
    onPatch(commitLDay(p, fresh, null, p.days.length), `Added Day ${p.days.length + 1}`);
    setDayId(fresh.id);
    requestAnimationFrame(() => requestAnimationFrame(() => { scrollToDay(fresh.id); dayElement(fresh.id)?.querySelector<HTMLElement>("[data-region-trigger]")?.focus({ preventScroll: true }); }));
  };
  const dayMenuFor = (d: PlannerDay, n: number): MenuItem[] => routeFirst ? [
    { id: "route", label: "Edit route", icon: "route", onSelect: openRouteSetup },
  ] : [
    { id: "copy", label: "Copy day", icon: "copy", disabled: p.days.length >= 60, onSelect: () => props.onCopyDay(d) },
    { id: "earlier", label: "Move earlier", icon: "arrow-up", disabled: n === 0, onSelect: () => props.onMoveDay(d, n - 1) },
    { id: "later", label: "Move later", icon: "arrow-down", disabled: n === p.days.length - 1, onSelect: () => props.onMoveDay(d, n + 1) },
    { id: "remove", label: "Remove day", icon: "trash", destructive: true, disabled: p.days.length < 2, onSelect: () => props.onRemoveDay(d) },
  ];
  const editService = (service: Service) => {
    const owner = dayOf(service);
    if (modern) startEdit(owner)(kindOfService(service), { serviceId: service.id });
    else if (r && service.type === "Stay") startEdit(owner)("stay", { serviceId: service.id });
    else if (p.gStays?.[service.id] || p.jHotels?.[service.id])
      setHotel({ dayId: owner.id, replaceId: service.id, hotelKey: p.jHotels?.[service.id]?.hotelKey });
    else props.onEdit(owner, service);
  };

  const nights = useMemo(() => staysByNight(view), [view]);
  // What the customer page captions each day's lead photo, so the hero says the same (fix pass 1).
  const leadCaptions = useMemo(() => customerLeadCaptions(p, layout, tier.id), [p, layout, tier.id]);
  const onAdd = (d: PlannerDay) => (kind: MAddKind) => {
    if (modern) {
      if (kind === "flight" || kind === "transport") {
        changeSection("services");
        setTransportEditor({ dayId: d.id, addFlight: kind === "flight" });
        return;
      }
      if (kind === "stay") {
        const window = stayWindow(stayPlan, d.id);
        if (!window) return;
        setAddStayWindow(window);
        openPanel("stay", window.dayId);
        return;
      }
    }
    if (!modern && routeFirst && section === "itinerary" && !journeyVisit(kind, editableWorksheet)) return;
    if (kind === "note") { setNoteDraft(d.id); return; }
    openPanel(kind, d.id);
  };

  const sectionProps = {
    p, view, disabled, onPatch, multiple, optionName: multiple ? tier.name : undefined,
    onEdit: props.onEdit, onRemove: props.onRemove, onAdd: props.onAdd, onAddHotel: (id: string) => { changeSection("itinerary"); openPanel("stay", id); },
    serviceMenu, stayControls: () => null, optionMarker, onOpenDay: (id: string) => {
      changeSection("itinerary");
      if (journeyRail) setViewDayId(id);
      if (editableWorksheet) setExpandedDayId(id);
      requestAnimationFrame(() => scrollToDay(id));
    },
    onTarget: setSubTarget,
  };
  const tab = (section === "services" ? "itinerary" : section) as MFilterTab;
  const selectedDayOnly = journeyRail && tab === "itinerary" && !modern;
  const dayList = editableWorksheet && selectedDayOnly;
  const selectedHotelDay = journeyRail && !journeyWorksheet && tab === "stay";
  const dayScopedTransport = journeyRail && !journeyWorksheet && tab === "transport";
  const dayWorkspace = selectedDayOnly || selectedHotelDay || dayScopedTransport;
  const showDayToolbar = journeyCompact && dayWorkspace && !dayList && !recordTab && !routeNeeded;
  const plannerDays = journeyRail && !dayList ? p.days.map((day) => ({
    id: day.id, location: day.location.trim() || routeDayContext(p, day.id) || "",
  })) : p.days;
  const selectJourneyDay = (id: string, action: DayListAction = "expand") => {
    focusReturn.current += 1;
    if (journeyRail && (id !== activeJourneyDay || action !== "expand")) {
      setPanel(null);
      setEdit(null);
      setDetail(null);
      setWeatherDay(null);
      setTransportFocus(undefined);
    }
    setViewDayId(id);
    if (dayList) {
      setExpandedDayId(action === "collapse" ? undefined : id);
      if (action === "edit") openPanel("region", id);
      else requestAnimationFrame(() => document.getElementById(`journey-day-row-${id}`)?.scrollIntoView({ block: "nearest" }));
    }
    if (journeyCompact) return;
    const revealDay = () => {
      if (!journeyRail) scrollToDay(id);
      const heading = dayScopedTransport
        ? root.current?.querySelector<HTMLElement>("#journey-selected-day h2")
        : dayElement(id)?.querySelector<HTMLElement>("h2");
      heading?.focus({ preventScroll: true });
    };
    if (journeyRail) requestAnimationFrame(revealDay);
    else revealDay();
  };
  const requestDaySelection = (id: string, action: DayListAction = "expand") => {
    if (journeyRail && panel && (id !== activeJourneyDay || action !== "expand")) setPendingDaySelection({ id, action });
    else selectJourneyDay(id, action);
  };
  const canAppendDay = (selectedDayOnly || modernItinerary) && !disabled && (!routeEditing || editRouteInModal) && p.days.length < 60;
  const openAddRouteDay = () => {
    setAddRouteDayError("");
    setAddRouteDayOpen(true);
  };
  const confirmAppendedDay = () => {
    if (!canAppendDay) return false;
    try {
      const patch = appendRouteDay(p);
      const added = patch.days.at(-1)!;
      onPatch(patch, `Added Day ${patch.days.length}`);
      setPanel(null);
      setEdit(null);
      setDetail(null);
      setWeatherDay(null);
      setDayId(added.id);
      setViewDayId(added.id);
      if (dayList || modernItinerary) {
        setExpandedDayId(added.id);
        addedRouteDayForFocus.current = added.id;
      }
      setNotice(`Day ${patch.days.length} added`);
      return true;
    } catch (cause) {
      setAddRouteDayError(cause instanceof Error ? cause.message : "Couldn’t add a day. Review the route and try again.");
      return false;
    }
  };
  const dayNavigation = !modern && !dayList && routeFirst && (tab === "itinerary" || dayWorkspace) && <JourneyNavigation days={plannerDays} start={p.start} activeDayId={activeJourneyDay}
    label={selectedHotelDay ? "Hotel days" : dayScopedTransport ? "Transport days" : undefined}
    controls={journeyRail ? "jb-section-panel" : undefined}
    layout={journeyDayLayout}
    endAction={journeyCompact && selectedDayOnly && <Button size="sm" variant="secondary" leadingIcon="plus"
      disabled={!canAppendDay} onClick={openAddRouteDay}>Add day</Button>}
    onSelect={requestDaySelection} />;
  const renderDay = (d: PlannerDay, n: number) => {
    if (dayWorkspace && d.id !== activeJourneyDay) return null;
    const stop = routeFirst && tab === "stay" ? stayWindow(stayPlan, d.id) : undefined;
    if (routeFirst && tab === "stay" && !selectedHotelDay && stop?.dayId !== d.id) return null;
    const routeLocation = modern || dayWorkspace ? routeDayContext(p, d.id) : undefined;
    const photo = modern ? heroPhoto({ ...d, location: d.location || routeLocation || "" })
      : routeFirst ? d.image : heroPhoto(d);
    const viewDay = routeFirst && !modern && tab === "itinerary" ? d : shownView.days.find(({ id }) => id === d.id) ?? d;
    const items = dayTimeline({ day: viewDay, tonight: stop && !selectedHotelDay ? staysForStop(nights, n, stop.nights) : nights[n],
      teamNote: p.lStaffNotes?.[d.id] });
    return <MDay key={d.id} p={p} day={d} dayIndex={n} disabled={disabled || (routeEditing && !editRouteInModal)} items={items} tab={tab}
      onDay={commitDay} onPatch={onPatch} serviceMenu={serviceMenu} onEditService={editService} optionMarker={optionMarker}
      editingStayId={rajasthan && edit?.kind === "stay" ? edit.target.serviceId : undefined}
      quietItinerary={editableWorksheet && tab === "itinerary"}
      pricingStatus={!editableWorksheet && (!rajasthan || routeFirst) && pricingByService ? ((service) => {
        const row = pricingByService.get(service.id);
        return row ? row.supplierCost === null || (routeFirst && isIllustrativeQuote(row.manual)) ? "Needs pricing" : "Costed" : undefined;
      }) : undefined}
      dayMenu={dayMenuFor(d, n)} weatherEditing={weatherDay === d.id} onWeatherEditing={(editing) => setWeatherDay(editing ? d.id : null)}
      routeFirst={routeFirst} modern={modern} journeyLayout={dayWorkspace ? selectedDayOnly ? journeyDayLayout : "rail" : undefined} routeStay={stop}
      inDayList={dayList}
      routeLocation={routeLocation}
      onAdd={onAdd(d)} onRegion={() => openPanel("region", d.id)}
      onEditItem={(kind, target) => {
        const edit = () => startEdit(itemDay(d, target))(kind, target);
        if (editableWorksheet && document.activeElement?.closest('[role="menu"]')) afterWorksheetMenuCloses(edit);
        else edit();
      }}
      onViewItem={(kind, target, photo) => viewItem(itemDay(d, target))(kind, target, photo)}
      photo={photo} photoCaption={routeFirst && !modern ? undefined : heroLine(d.location, photo, leadCaptions.get(d.id), regionByName(d.location)?.area)} noteDraft={noteDraft === d.id} onNoteDraftDone={() => setNoteDraft(null)} />;
  };
  const routeEditProps = {
    ref: routeButton, size: "sm" as const, disabled, onClick: openRouteSetup,
    "aria-haspopup": editableWorksheet && !routeWorkspace ? "dialog" as const : undefined,
    "aria-expanded": journeyRail && !editableWorksheet ? routeEditing : undefined,
    "aria-controls": editRouteInPanel ? "journey-route-editor" : undefined,
  };
  const dayPlan = dayList ? <JourneyDayList days={p.days} start={p.start} expandedId={expandedDayId}
    actionsDisabled={disabled} canAddDay={canAppendDay} routeLocation={(id) => routeDayContext(p, id)}
    headerActions={<>{!unified && props.history}<Button variant="secondary" leadingIcon="route" {...routeEditProps}>Edit route</Button></>}
    onDayAction={requestDaySelection} onAddDay={openAddRouteDay} renderDay={renderDay} />
    : <div className="mt-trip" data-tab={tab} id={dayWorkspace ? "journey-selected-day" : undefined}>
    {!journeyRail && dayNavigation}
    {/* The Stay tab's toolbar: who the rooms are for, aligned to the day column, with the one action on them. */}
    {tab === "stay" && <div className="mt-toolbar">
      <p className="lb-rooms-line"><Icon name="users" size="sm" /><span>{roomsLine}</span></p>
      <Button size="sm" variant="ghost" leadingIcon={party.roomsPlanned ? "pencil" : "bed"} onClick={props.onEditTravellers}>{party.roomsPlanned ? "Edit rooms" : "Plan rooms"}</Button>
    </div>}
    {routeFirst && tab === "stay" && !selectedHotelDay && p.days.length === 1 && <p className="lb-quiet">No overnight stays on this trip.</p>}
    {p.days.map(renderDay)}
    {tab === "itinerary" && (!routeFirst || modern) && <div className="mt-add-day">
      <Button variant="secondary" leadingIcon="plus" disabled={modern ? !canAppendDay : disabled || p.days.length >= 60}
        onClick={modern ? openAddRouteDay : addDay}>Add day</Button>
    </div>}
  </div>;
  const routeEditor = <RouteSetup proposal={p} disabled={disabled} onPatch={onPatch} onClose={closeRouteSetup} manualDays={journeyRail} modal={editRouteInModal}
    panelMode={editRouteInPanel ? routeWide ? "panel" : "inline" : undefined} />;
  const arrangementOwner = (id: string) => p.days.find(({ id: dayId }) => dayId === id);
  const removeArrangement = (id: string, service: Service) => {
    if (arrangementOwner(id)) setArrangementRemoval({ dayId: id, service });
  };
  const editArrangement = (id: string, service: Service) => {
    const owner = arrangementOwner(id);
    if (owner) startEdit(owner)(service.type === "Stay" ? "stay" : "flight", { serviceId: service.id });
  };
  const addOption = () => { if (props.onAddOption) props.onAddOption(); else setOptionDialog("add"); };
  const closeOptionManager = () => {
    optionManagerOpen.current = false;
    setOptionDialog(undefined);
  };
  const restoreOptionFocus = (event: Event) => {
    event.preventDefault();
    if (optionManagerOpen.current) return;
    const opener = optionManagerOpener.current;
    optionManagerOpener.current = undefined;
    const scoped = opener?.button.isConnected ? opener.button
      : opener && root.current?.querySelector<HTMLButtonElement>(`[data-arrangement-options="${opener.scope}"] [data-option-manage-trigger]`);
    if (scoped) { scoped.focus({ preventScroll: true }); return; }
    const triggers = root.current?.querySelectorAll<HTMLButtonElement>("[data-option-manage-trigger]");
    Array.from(triggers ?? []).find((trigger) => trigger.getClientRects().length)?.focus({ preventScroll: true });
  };
  const openOptionManager = () => {
    optionManagerOpen.current = true;
    setOptionDialog("manage");
  };
  const manageOptionsTrigger = s
    ? <IconButton icon="plus" label="Manage options" size="sm" variant="outline" data-option-manage-trigger
        aria-haspopup="dialog" disabled={disabled} onClick={openOptionManager} />
    : <Tooltip content="Manage options">
    <button type="button" className="mb-tier-add" aria-label="Manage options" data-option-manage-trigger
      aria-haspopup="dialog" disabled={disabled} onClick={openOptionManager}>
      <Icon name="plus" size="sm" />
    </button>
  </Tooltip>;
  const compactOptions: MenuItem[] = [
    ...tiers.map((option) => {
      const price = options.find(({ id }) => id === option.id);
      return { id: `option-${option.id}`, label: option.name, icon: option.id === tier.id ? "check" as const : undefined,
        description: routeFirst && !costingOptions ? undefined : price?.total ? money(price.total) : "Price coming",
        onSelect: () => props.onBeforeOptionChange
          ? afterWorksheetMenuCloses(() => selectOption(option.id)) : selectOption(option.id) };
    }),
    ...(!rajasthan ? [{ id: "add-option", label: "Add tier", icon: "plus" as const, disabled: disabled || tiers.length >= 4, onSelect: addOption }] : []),
    ...(!rajasthan && multiple ? [{ id: "manage", label: "Manage tiers", icon: "sliders" as const, description: "Rename, reorder, set our pick or remove", disabled, onSelect: () => setOptionDialog("manage") }] : []),
    ...(routeFirst ? [{ id: "manage-journey-options", label: "Manage options", icon: "sliders" as const, disabled, onSelect: openOptionManager }] : []),
  ];
  const optionSwitch = multiple || unifiedOptions ? <ScrollableSegments className="mb-option-scroll" label="Proposal options" value={tier.id}
      items={tiers.map(({ id, name }) => ({ value: id, label: name }))} onValueChange={(id) => selectOption(id, inlineWorksheetActions)} />
    : <Tag size="sm">{tier.name}</Tag>;
  const sharedOptions = s ? <>{optionSwitch}{manageOptionsTrigger}</> : null;
  const arrangementOptions = (scope: "accommodation" | "transport", label: string) =>
    <ArrangementOptions scope={scope} label={label} options={tiers} value={tier.id} disabled={disabled}
      onValueChange={(id) => selectOption(id, scope)} onManage={(button) => {
        optionManagerOpener.current = { button, scope };
        openOptionManager();
      }} />;
  const worksheetControls = inlineWorksheetActions && !unifiedOptions && !routeWorkspace ? <div className="journey-worksheet-controls">
    {itineraryTools && props.history}
    <div className="journey-worksheet-options">{sharedOptions}</div>
  </div> : undefined;
  const optionsBesideSettings = unifiedOptions && <div className="journey-worksheet-controls journey-unified-options"
    role="group" aria-label={unifiedItinerary ? "Itinerary options" : "Costing options"}>
    {unifiedItinerary && props.history}
    <div className="journey-unified-option-segments">{optionSwitch}</div>
    {manageOptionsTrigger}
  </div>;

  const accommodation = journeyWorksheet && (section === "stay" || stackedWorksheets) && <JourneyAccommodation key={`accommodation-${tier.id}`} proposal={stayPlan} view={view} supply={props.commercialSupply} directory={directory}
    disabled={disabled} editingId={edit?.target.serviceId} onEdit={editArrangement} onRemove={removeArrangement}
    inline={editableWorksheet} headerControls={worksheetControls}
    titleControls={routeWorkspace ? arrangementOptions("accommodation", "Accommodation") : undefined} onCellSave={(row, field, value) => {
      const result = editAccommodationCell(p, tier.id, row, field, value);
      if (result) onPatch(result.proposal, `Edited accommodation: ${row.service?.title}`);
      return result?.id;
    }}
    onAdd={(window) => { setAddStayWindow(window); openPanel("stay", window.dayId, false, true); }} />;
  const transport = routeFirst && (section === "transport" || stackedWorksheets) && (journeyWorksheet
    ? <JourneyTransportWorksheet key={`transport-${tier.id}`} proposal={p} view={view} activeDayId={activeJourneyDay} optionId={tier.id} disabled={disabled}
      inline={editableWorksheet} textPickers={unified} headerControls={worksheetControls}
      titleControls={routeWorkspace ? arrangementOptions("transport", "Transport") : undefined}
      editorRequest={modern ? transportEditor : undefined} onEditorRequestOpened={() => setTransportEditor(undefined)}
      onPatch={onPatch} onEdit={editArrangement} onRemove={removeArrangement} onSaveFlight={addFlight}
      onAddFlight={(id) => openPanel("flight", id, false, true)} />
    : <JourneyTransport proposal={p} optionId={tier.id} disabled={disabled} onPatch={onPatch}
      focusServiceId={transportFocus} journeyLayout={dayScopedTransport ? "rail" : undefined} activeDayId={activeJourneyDay}
      onEditService={(id, service) => {
        const owner = p.days.find(({ id: dayId }) => dayId === id);
        if (owner) startEdit(owner)(service.type === "Flight" ? "flight" : "transport", { serviceId: service.id });
      }}
      onRemoveService={(id, service) => {
        const owner = p.days.find(({ id: dayId }) => dayId === id);
        if (owner) props.onRemove(owner, service);
      }}
      onAddService={(id, kind) => openPanel(kind, id)} />);
  const timeline = dayWorkspace ? <div className="journey-planner" data-route-editing={editRouteInPanel || undefined}>
    {dayScopedTransport ? <div id="journey-selected-day" className="journey-planner-transport">{transport}</div> : dayPlan}
    {editRouteInPanel && !routeWide && routeEditor}
  </div> : dayPlan;
  const setupRouteAction = <Button size={worksheetControls ? "sm" : undefined} variant="primary" leadingIcon="route" onClick={openRouteSetup}>Set up route</Button>;
  const supplements = (section === "supplements" || stackedWorksheets) && <Supplements key={unified ? `supplements-${tier.id}` : undefined}
    worksheet={editableWorksheet} namedSupplements={unified} headerControls={worksheetControls}
    editRequest={modern && supplementEditor ? { serviceId: supplementEditor, onOpened: () => setSupplementEditor(undefined) } : undefined}
    proposal={p} optionId={tier.id} disabled={disabled} onPatch={onPatch}
    onRemove={editableWorksheet ? (day, service) => removeArrangement(day.id, service) : props.onRemove} />;
  const content = editRouteInWorkspace ? routeEditor
    : section === "itinerary" && (routeNeeded || routeEditing && !selectedDayOnly)
    ? <>{routeEditor}{!routeNeeded && timeline}</>
    : routeNeeded && (dayTab || section === "supplements")
    ? worksheetControls ? <Panel className="journey-worksheet" padding="none"
      title={section === "stay" ? "Accommodation" : section === "transport" ? "Transport" : "Extras"}
      actions={<WorksheetHeaderActions controls={worksheetControls}>{setupRouteAction}</WorksheetHeaderActions>}>
      <EmptyState size="sm" icon="route" title="No route set" />
    </Panel> : <div className="route-first-supplements">{setupRouteAction}</div>
    : section === "stay" && accommodation ? accommodation
    : routeFirst && section === "transport" ? dayScopedTransport ? timeline : transport
    : section === "supplements" ? supplements : !dayTab ? (section === "price"
      ? <PriceSection {...sectionProps} tier={tier} options={options} onSelectOption={select} onCosting={props.onCosting} />
      : section === "terms" ? (props.settings
        ? <NTerms key={p.id} p={p} disabled={disabled} onPatch={onPatch} proposalContent={unified} />
        : <LTermsSection p={p} disabled={disabled} onPatch={onPatch} />)
      : <TripSection {...sectionProps} layout={layout} onLayout={props.onLayout} onCoverDraft={setCover} onEditTravellers={props.onEditTravellers} families={familiesOf(p).length} />)
    : p.days.length === 0 ? <p className="lb-quiet">This proposal has no days yet.</p>
    : timeline;

  // The customer view follows the day in view (its stay on the Stay tab, Getting around on Transport).
  const viewing = view.days[viewIndex];
  const dayMoves = viewing?.services.some(({ type }) => {
    if (rajasthan && section === "flights") return type === "Flight";
    return type === "Transfer" || type === "Train" || type === "Ferry" || (!rajasthan && type === "Flight");
  }) ?? false;
  const target = (() => {
    if (subTarget) return subTarget;
    if (!dayTab) return jSections.find(({ id }) => id === (section === "trip" ? "trip" : section))?.target ?? "#transport";
    if (section === "stay") { const stay = nights[viewIndex]?.[0]?.service; return stay ? `#stay-${CSS.escape(stay.id)}` : `#day-${viewIndex + 1}`; }
    if (section === "transport" || (rajasthan && section === "flights")) return dayMoves ? "#transport" : `#day-${viewIndex + 1}`;
    return `#day-${viewIndex + 1}`;
  })();
  const targetLabel = !dayTab ? (section === "price" ? "Your trip price" : section === "terms" ? "What's included" : "The cover")
    : section === "stay" && nights[viewIndex]?.[0] ? "Where you'll stay" : target === "#transport" ? "Getting around" : `Day ${viewIndex + 1}`;

  // "Costing" (was Price) is the trip's price summary; its detailed rate editor opens from there under the same tab.
  const inServices = !recordTab && !routeFirst && (serviceSections.has(section) || commercial && section === "flights");
  const serviceKinds = commercial ? commercialServiceTabs : serviceTabs;
  const selectedKind = s && inServices ? serviceKinds.find(({ value }) => value === section) : undefined;
  const lastService = useRef<MSection>("stay");
  if (inServices) lastService.current = section;
  const activeMain: MTab = recordTab ?? (inServices ? "services" : section);
  const allTabs = modern ? previewTabs : unified ? unifiedItineraryTabs : routeFirst ? journeyWorksheet
    ? routeFirstTabs.map((tab) => tab.value === "stay" ? { ...tab, label: "Accommodation" }
      : editableWorksheet && tab.value === "supplements" ? { ...tab, label: "Extras" } : tab)
    : routeFirstTabs : r ? previewTabs : record ? mainTabs : mainTabs.filter(({ value }) => value !== "overview" && value !== "activity");
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const builder = root.current;
    if (!scroller || !builder) return;
    if (editableWorksheet && (!modern && activeMain !== "overview" || modernServices)) {
      // Start the new section below the tabs without bringing a scrolled-away record card back.
      const tabsTop = builder.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: Math.min(scroller.scrollTop, tabsTop) });
    } else if (props.settings && activeMain !== "itinerary" && activeMain !== "services") {
      scroller.scrollTo({ top: 0 });
    }
  }, [activeMain, editableWorksheet, modern, modernServices, Boolean(props.settings)]);
  const chooseTab = (value: MTab) => {
    if (value !== "itinerary") setRouteEditing(false);
    if (value !== "transport") setTransportFocus(undefined);
    if (value !== "stay") setAddStayWindow(undefined);
    if (props.settings && value !== "itinerary" && value !== "services") {
      setPanel(null);
      setDetail(null);
      setEdit(null);
      setOverlayOpen(false);
    }
    if (value === "overview" || value === "activity") { record?.onSection(value === "overview" ? "Overview" : "Activity"); return; }
    if (value === "preview") { record?.onSection("Preview"); return; }
    if (value === "trip" && props.settings) { record?.onSection("Settings"); return; }
    if (value === "price" && commercial && record) { record.onSection("Costing"); return; }
    if (recordTab) record?.onSection("Itinerary");
    changeSection(value === "services" && !modern ? lastService.current : value as MSection);
  };
  const settingsContent = settings?.render(() => chooseTab("terms"),
    <TripSection {...sectionProps} layout={layout} onLayout={props.onLayout} onCoverDraft={setCover}
      onEditTravellers={props.onEditTravellers} families={familiesOf(p).length} coverOnly />);
  // Designer 2026-11-28: the route (from New proposal) and Customer view sit on the tab row's right, beside the
  // options; sharing moved to the record's ⋯.
  const stops = props.settings && p.route ? p.route.stops.map(({ city, nights }) => ({ place: city, nights })) : lRouteStops(p);
  const startCity = p.route?.startCity || (props.settings ? p.requirements?.departureCity : undefined);
  const finishCity = props.settings ? p.route?.endCity : undefined;
  const finalCity = props.settings && p.route?.finalDayCity !== finishCity && p.route?.finalDayCity !== stops.at(-1)?.place
    ? p.route?.finalDayCity : undefined;
  const stopLabels = stops.map(({ place, nights }) => `${place}${nights > 0 ? ` ${nights}N` : ""}`);
  const routeText = (props.settings ? [startCity, ...stopLabels, finalCity, finishCity].filter(Boolean) : stopLabels).join(" → ");
  // Designer 2026-11-28 (revised): the route is a button; the stops and nights open in a small popover.
  const totalNights = stops.reduce((sum, stop) => sum + stop.nights, 0);
  const routeLabel = `Route: ${routeText}`;
  const route = routeText ? <Popover title="Route" width="sm" align="end"
    trigger={s && narrowToolbar ? <IconButton ref={modern ? routeButton : undefined} icon="route" label={routeLabel} size="sm" tooltip={false} />
      : <Button ref={modern ? routeButton : undefined} size="sm" variant={r ? "secondary" : "ghost"} leadingIcon="route" className="mb-route-button" aria-label={routeLabel}>Route</Button>}
    footer={<TextLink onClick={routeFirst ? openRouteSetup : props.onEditTravellers}>Edit route</TextLink>}>
    <ol className="mb-route-list">
      {startCity && <li className="mb-route-stop" data-end=""><span className="mb-route-dot" aria-hidden="true" /><span>{startCity}</span><span className="mb-route-n">Start</span></li>}
      {stops.map((stop, n) => <li key={n} className="mb-route-stop"><span className="mb-route-dot" aria-hidden="true" /><span>{stop.place}</span>
        <span className="mb-route-n">{stop.nights > 0 ? `${stop.nights} ${stop.nights === 1 ? "night" : "nights"}` : "Pass through"}</span></li>)}
      {finalCity && <li className="mb-route-stop"><span className="mb-route-dot" aria-hidden="true" /><span>{finalCity}</span><span className="mb-route-n">Pass through</span></li>}
      {finishCity && <li className="mb-route-stop" data-end=""><span className="mb-route-dot" aria-hidden="true" /><span>{finishCity}</span><span className="mb-route-n">Finish</span></li>}
    </ol>
    {totalNights > 0 && <p className="mb-route-total">{totalNights} {totalNights === 1 ? "night" : "nights"} · {stops.length} {stops.length === 1 ? "stop" : "stops"}</p>}
  </Popover> : null;
  const viewOn = wide ? open && !anyPanel : overlayOpen;
  const viewToggle = <Button ref={toggle} size="sm" variant={rajasthan ? "secondary" : "ghost"} leadingIcon={viewOn ? "eye-off" : "eye"} className="mb-view-toggle"
    aria-label="Customer view" aria-pressed={wide ? viewOn : undefined} aria-expanded={wide || rajasthan ? undefined : overlayOpen}
    disabled={modern && Boolean(panel || edit)}
    onClick={() => { if (wide && anyPanel && open) { setPanel(null); setDetail(null); setEdit(null); return; } toggleView(); }}><span className="mb-view-label">Customer view</span></Button>;
  const settingsButton = r && <IconButton label="Settings" icon="settings" size="sm" className="mb-settings-button"
    variant="outline" aria-pressed={settingsActive}
    onClick={() => chooseTab("trip")} />;

  // Editing: the same panels, started from the item as it is.
  const edited = edit?.target.serviceId ? p.days.flatMap(({ services }) => services).find(({ id }) => id === edit.target.serviceId) : undefined;
  const editStayEntry = edit?.kind === "stay" && edited ? nights.flat().find(({ service }) => service.id === edited.id) : undefined;
  const worksheetStay = journeyWorksheet && edit?.kind === "stay" && edited
    ? accommodationWorksheet(stayPlan, view).rows.find(({ id }) => id === edited.id) : undefined;
  const editStay = (editStayEntry || worksheetStay) && edited ? {
    stay: findItineraryStay(edited.title)
      ?? ({ key: `ls:edit:${edited.id}`, name: edited.title, area: "", city: worksheetStay?.city ?? p.days[editStayEntry?.checkIn ?? index]?.location ?? "", stars: 4, rating: 0, reviews: 0,
        image: edited.image || edited.photo || undefined, kind: "hotel", custom: true } as LStay),
    form: {
      dayId: worksheetStay?.dayId ?? p.days[editStayEntry?.checkIn ?? index]?.id ?? "",
      nights: worksheetStay?.nights ?? editStayEntry?.nights ?? 1, booking: p.lBookings?.[edited.id] ?? { booked: false },
      roomTypeName: edited.customerStay?.roomType ?? "", mealPlan: mealCodeOf(edited.customerStay?.mealPlan),
      note: p.jHotels?.[edited.id]?.note ?? (rajasthan ? edited.internalNote : ""),
    },
  } : undefined;
  const stayCost = rajasthan && edited ? pricingByService?.get(edited.id) : undefined;
  const savedVisitQuote = edited && (pricingByService?.get(edited.id)?.manual
    ?? tiers.map(({ id }) => commercialSummary(p, id).services.find(({ service }) => service.id === edited.id)?.manual).find(Boolean));
  const stayPrice = stayCost?.supplierCost != null ? {
    amount: stayCost.supplierCost,
    example: stayCost.source === "manual" && isIllustrativeQuote(stayCost.manual),
  } : undefined;
  const routeEditWindow = routeFirst && editStay ? stayWindow(stayPlan, editStay.form.dayId) : undefined;
  const editWindow = editableWorksheet && worksheetStay ? worksheetStay : routeEditWindow;
  const editorMode = wideItemPanel ? "panel" : "inline";
  const flightMode = itemInModal ? "modal" : editorMode;
  const entryMode = itemInModal ? "modal" : wide ? "panel" : "inline";
  const addWindow = routeFirst && day ? addStayWindow ?? stayWindow(stayPlan, day.id) : undefined;
  const editEntry = edit && day && editableInPanel(edit.kind) ? entryOf(day, edit.kind, edit.target) : undefined;
  const editPanel = !edit || !panel || !day ? null
    : edit.kind === "flight" && edited ? <FlightPanel key={"edit-flight" + edited.id} proposal={p} dayId={day.id} near={day.location} mode={flightMode}
      initial={flightChoiceOf(edited, day.id, p.lBookings?.[edited.id])} onClose={closePanel} onAdd={saveFlightEdit} />
    : edit.kind === "stay" && editStay ? <StayPanel key={"edit-stay" + edited!.id} proposal={p} dayId={editStay.form.dayId} near={day.location} mode={routeWorkspace ? "modal" : editorMode}
      compactWorksheet={editableWorksheet}
      routeStay={editWindow}
      directory={routeFirst ? directory : undefined}
      edit={editStay}
      showCost={routeWorkspace || !journeyWorksheet}
      savedPrice={stayPrice}
      savedQuote={routeFirst && (routeWorkspace || !journeyWorksheet) ? quoteFor(stayCost?.manual) : undefined}
      quoteService={routeFirst && (routeWorkspace || !journeyWorksheet) ? (choice) => stayQuoteService(choice, edited!.id) : undefined}
      pricingCandidate={commercial && !rajasthan ? (choice) => stayRateCandidate(choice, edited!.id) : undefined}
      roomSetup={detailed ? { tierId: tier.id, serviceId: edited!.id, plan: roomPlanOf(p, edited!), ...(rajasthan && { supply: props.commercialSupply }) } : undefined}
      canOpenCosting={!routeFirst && rajasthan && Boolean(props.onOpenCostingService)} onEditExisting={rajasthan ? editExistingStay : undefined}
      onClose={closePanel} onAdd={(choice, pricing, intent) => addStay(choice, edited!.id, pricing, intent)} />
    : editEntry && editableInPanel(edit.kind) ? <AddPanel key={"edit" + edit.kind + (edit.target.serviceId ?? edit.target.lineId)} kind={edit.kind} proposal={p} dayIndex={index} near={dayLocation} hotels={hotels}
      mode={entryMode} edit={{ entry: editEntry, title: editLabel[edit.kind] }}
      staffQuote={routeFirst && (edit.kind === "place" || edit.kind === "activity") ? {
        saved: quoteFor(savedVisitQuote), serviceId: edited?.id,
      } : undefined}
      onAdd={saveEdit} onClose={closePanel} onPickHotel={() => {}} />
    : null;
  const shownDetail = detail ? detailOf(p, detail) : undefined;
  const detailPanel = detail && shownDetail ? <DetailPanel key={"detail" + (detail.target.serviceId ?? detail.target.lineId)} p={p} detail={shownDetail}
    mode={wide ? "panel" : "inline"} disabled={disabled} onEdit={editFromDetail} onClose={closeDetail} /> : null;
  const itemEditor = !itemPanelAllowed ? null : editPanel ? editPanel : detailPanel ? detailPanel : !panel || !day ? null
    : panel === "region" && journeyRail ? <JourneyDayEditor key={day.id} day={day} dayIndex={index}
      date={dateAt(p.start, index)} routeLocation={routeDayContext(p, day.id)} mode={wide ? "panel" : "inline"}
      onClose={closePanel} onSave={(next) => {
        commitDay(next, `Edited Day ${index + 1}`);
        setPanel(null);
        restoreFocus(`#${dayList ? "journey-day-row" : "mt-day"}-${CSS.escape(day.id)} ${modern ? "[data-region-trigger]" : "[data-day-editor-trigger]"}`, day.id);
        setNotice(`Day ${index + 1} saved`);
      }} />
    : panel === "region" ? <RegionPanel key={"region" + day.id} day={day} dayIndex={index} date={dateAt(p.start, index)} mode={wide ? "panel" : "inline"}
      onClose={closePanel} onPick={(next, label) => { commitDay(next, `Set Day ${index + 1} to ${label}`); setPanel(null); opener.current = null; restoreFocus(`#mt-day-${CSS.escape(day.id)} [data-region-trigger]`, day.id); setNotice(`Day ${index + 1} is in ${label}`); }} />
    : panel === "flight" ? <FlightPanel key={"flight" + day.id} proposal={p} dayId={day.id} near={day.location} mode={flightMode}
      onClose={closePanel} onAdd={addFlight} />
    : panel === "stay" && routeFirst && !addWindow ? null
    : panel === "stay" ? <StayPanel key={"stay" + day.id} proposal={p} dayId={day.id}
      compactWorksheet={editableWorksheet}
      near={addWindow?.city ?? day.location} mode={itemInModal ? "modal" : editorMode}
      routeStay={addWindow} directory={routeFirst ? directory : undefined}
      showCost={routeWorkspace || !journeyWorksheet}
      quoteService={routeFirst && (routeWorkspace || !journeyWorksheet) ? (choice) => stayQuoteService(choice) : undefined}
      pricingCandidate={commercial && !rajasthan ? stayRateCandidate : undefined}
      roomSetup={detailed ? { tierId: tier.id, ...(rajasthan && { supply: props.commercialSupply }) } : undefined}
      canOpenCosting={!routeFirst && rajasthan && Boolean(props.onOpenCostingService)} onEditExisting={rajasthan ? editExistingStay : undefined}
      onClose={closePanel} onAdd={(choice, pricing, intent) => addStay(choice, undefined, pricing, intent)} />
    : <AddPanel key={panel + day.id} kind={panel} proposal={p} dayIndex={index} near={dayLocation} hotels={hotels}
      mode={entryMode} noLibraryTime manualFooter
      staffQuote={routeFirst && (panel === "place" || panel === "activity") ? {} : undefined} onAdd={addToDay} onClose={closePanel}
      onAddPlaces={isVariantAL() && panel === "place" ? addPlacesToDay : undefined}
      onPickHotel={(picked) => { setPanel(null); setHotel({ dayId: day.id, hotelKey: picked.key }); }} />;
  const sidePanel = itemInModal ? null : itemEditor;
  const itineraryContent = stackedWorksheets ? <div className="journey-unified-itinerary">
    {(!modernServices || routeNeeded) && content}
    {!routeNeeded && !editRouteInWorkspace && <>
      {accommodation}
      {transport}
      {supplements}
    </>}
  </div> : content;

  const changeItineraryView = (value: ItineraryView) => {
    setDetail(null);
    if (value === "modern" && expandedDayId) {
      setViewDayId(expandedDayId);
      if (!recordTab && selectedSection === "itinerary") {
        requestAnimationFrame(() => scrollToDay(expandedDayId, "auto"));
      }
    }
    if (value === "simple") {
      if (viewDayId) setExpandedDayId(viewDayId);
      if (selectedSection === "services") setSection("itinerary");
    }
    setBuilderView(value);
    setUrlParam("builderView", value);
    store.set(builderViewKey, value);
    if (value === "simple" && !recordTab) requestAnimationFrame(() => {
      const workspace = root.current?.querySelector(".journey-unified-itinerary");
      const bottom = root.current?.querySelector(".jb-head")?.getBoundingClientRect().bottom;
      if (workspace && bottom !== undefined && workspace.getBoundingClientRect().top < bottom) {
        workspace.scrollIntoView({ block: "start" });
      }
    });
  };
  const itineraryViewSwitch = v6 && <ItineraryViewSwitch value={builderView}
    disabled={routeEditing || routeNeeded && unifiedItinerary || Boolean(panel || edit)}
    onChange={changeItineraryView} />;
  const proposalTabs = <div className="lb-tabs">
    {v6 || routeFirst ? <TabBar aria-label="Proposal sections" idPrefix="jb-section" variant="secondary" items={allTabs}
      value={settingsActive ? "" : activeMain} onValueChange={(value) => chooseTab(value as MTab)} />
      : <SectionTabs label="Proposal sections" idPrefix="jb-section" items={allTabs} value={settingsActive ? undefined : activeMain} onValueChange={chooseTab} />}
  </div>;
  const lastRoutedCity = addRouteDayOpen ? routeDayContext(stayPlan, p.days.at(-1)?.id ?? "") : undefined;
  const removingExtra = arrangementRemoval?.service.type === "Extra";
  const removalName = removingExtra ? unified ? "supplement" : "extra" : "service";
  const removeFromEveryOption = routeWorkspace && arrangementRemoval && !isOptionArrangement(arrangementRemoval.service);
  const legacyHeader = !editableWorksheet || modern;
  return <section ref={root} className="jb lb mb" data-route-first={routeFirst && !modern || undefined} data-journey={routeFirst && !modern || undefined}
    data-journey-layout={modern ? undefined : journeyDayLayout} data-journey-worksheet={journeyWorksheet || undefined}
    data-v6-view={v6 ? builderView : undefined}
    data-scrollable-header={editableWorksheet && !modern && activeMain !== "overview" || undefined}
    data-overview={routeFirst && activeMain === "overview" || undefined}
    data-live={rightOpen ? "open" : undefined} data-proposal-r={r || undefined}
    aria-label="Proposal builder" style={{ "--jb-live": `${anyPanel && wide ? Math.max(width, 400) : width}px` } as React.CSSProperties}>
    <div className="jb-head">
      <div className="jb-navrow lb-navrow" data-settings-only={legacyHeader && r && !itineraryTools && !costingOptions || undefined}>
        {!legacyHeader ? <div className="journey-tab-strip" data-unified-controls={unifiedOptions || undefined}>
          {proposalTabs}
          {unifiedOptions || routeWorkspace && unifiedItinerary
            ? <div className="journey-unified-toolbar">{unifiedOptions ? optionsBesideSettings : props.history}{settingsButton}</div>
            : settingsButton}
        </div> : proposalTabs}
        {/* Right of the tabs (designer 2026-11-28): the route, the options as one quiet group, Customer view. */}
        {!inlineWorksheetActions && (legacyHeader ? itineraryTools || costingOptions || r : !dayList && itineraryTools || sectionOptions || costingOptions) && <div className="jb-options mb-side" data-costing-options={costingOptions || undefined}
           data-option-manager={rajasthan || undefined} data-shared-options={s && (sectionOptions || costingOptions) || undefined}
           data-day-toolbar={showDayToolbar || undefined}
          role="group" aria-label={r ? "Proposal actions" : costingOptions ? "Costing options" : "Route, options and customer view"}>
          {showDayToolbar && dayNavigation}
          {rajasthan && itineraryTools && (!dayList || recordTab) && props.history}
           {itineraryTools && !modernServices && !dayList && !routeNeeded && (routeFirst && !modern ? activeTab === "itinerary" && (!routeEditing || journeyRail) &&
            (journeyCompact && narrowToolbar
              ? <IconButton icon="route" label="Edit route" {...routeEditProps} />
              : <Button variant="secondary" leadingIcon="route" {...routeEditProps}>Edit route</Button>) : route)}
          {(sectionOptions || costingOptions) && <>
          <span className={s ? "mb-options-compact mb-options-compact-standard" : rajasthan ? "mb-options-compact mb-tiers" : "mb-options-compact"}>
            {s && !multiple && (!routeFirst || modern) ? <Tag size="sm">{tier.name}</Tag> : <Menu trigger={<Button size={s || !rajasthan ? "sm" : "xs"} variant={s ? "secondary" : "ghost"} trailingIcon="chevron-down" className={rajasthan ? "mb-current-option" : undefined}
              title={rajasthan ? tier.name : undefined}
              data-option-manage-trigger={routeFirst || undefined}
              aria-label={rajasthan ? `Proposal option: ${tier.name}. Switch options` : `Tier: ${tier.name}. Change or add tiers`}>
              {!s && <span className="jb-option-dot mb-option-dot" aria-hidden="true" />}{routeFirst && !modern ? <span className="journey-compact-option-name">{tier.name}</span> : tier.name}</Button>} items={compactOptions} />}
            {rajasthan && (!routeFirst || modern) && manageOptionsTrigger}
          </span>
          {s ? <div className="mb-tiers-group">{sharedOptions}</div> : <span className="mb-tiers-group">
            <span className="mb-tiers" role="group" aria-label={rajasthan ? "Proposal options" : "Tiers"}>
              {tiers.map((option) => {
                const price = options.find(({ id }) => id === option.id);
                const selected = option.id === tier.id;
                const pick = multiple && price?.recommended ? " · our pick" : "";
                return <Tooltip key={option.id} content={`${option.name}${pick} · ${price?.total ? money(price.total) : "price coming"}`}>
                  <button type="button" className="mb-tier" aria-pressed={selected} onClick={() => selectOption(option.id)}>
                    <span>{option.name}</span>
                    {pick && <span className="jb-sr">{pick}</span>}
                  </button>
                </Tooltip>;
              })}
              {rajasthan ? manageOptionsTrigger : tiers.length < 4 && <Tooltip content={commercial ? "Add option" : "Add tier"}><button type="button" className="mb-tier-add" aria-label={commercial ? "Add option" : "Add tier"} disabled={disabled} onClick={addOption}>
                <Icon name="plus" size="sm" /></button></Tooltip>}
            </span>
            {!rajasthan && multiple && <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={commercial ? "Option actions" : "Tier actions"} disabled={disabled} />}
              items={[{ id: "manage", label: commercial ? "Manage options" : "Manage tiers", icon: "sliders", description: "Rename, reorder, set our pick or remove", onSelect: () => setOptionDialog("manage") }]} />}
          </span>}
          </>}
           {canShowLive && viewToggle}
           {legacyHeader && settingsButton}
          {s && sectionOptions && <div className="mb-tiers-mobile">{sharedOptions}</div>}
        </div>}
        {itineraryViewSwitch}
      </div>
      {/* Services: the kinds as a second row under the main one, one pill in the tier pill's design, centred over the
          itinerary (designer 2026-11-28). */}
      {inServices && <div className="mb-subrow" data-proposal-q={rajasthan || undefined}>
        {s ? <ScrollableSegments className="mb-kinds-scroll" label="Services" items={serviceKinds}
          value={section} onValueChange={changeSection} />
          : <KindPill label="Services" idPrefix="jb-sub" items={serviceKinds} value={section} onValueChange={changeSection} />}
      </div>}
    </div>

    <div className="jb-body" onFocus={editableWorksheet ? (event) => {
      const scroller = scrollerRef.current;
      const head = root.current?.querySelector(".jb-head");
      if (!scroller || !head || !event.currentTarget.contains(event.target)) return;
      const overlap = head.getBoundingClientRect().bottom - event.target.getBoundingClientRect().top;
      if (overlap >= 0) scroller.scrollBy({ top: -overlap - 4, behavior: "instant" });
    } : undefined}>
      {journeyLayout === "rail" && !recordTab && !routeNeeded && dayNavigation}
      <div className="jb-main" role={settingsActive ? undefined : "tabpanel"} id="jb-section-panel"
        aria-label={selectedKind?.label}
        aria-labelledby={settingsActive || selectedKind ? undefined : inServices ? `jb-sub-${section}` : `jb-section-${activeMain}`} data-record={recordTab ? true : undefined}
        data-record-preview={recordTab === "preview" || undefined}
        data-timeline={!recordTab && (activeMain === "itinerary" || activeMain === "services" || routeFirst && activeMain !== "terms") ? true : undefined}>
        {/* Undo / Redo (designer 2026-11-28): top-left of the content, under the tab row, wherever editing happens. */}
        {!inlineWorksheetActions && !rajasthan && itineraryTools && (!dayList || recordTab) && activeMain !== "overview" && activeMain !== "activity" && !(!wideItemPanel && sidePanel && !recordTab) && props.history}
        {settings ? settingsContent : recordTab ? <div id={mRecordHostId} className="mb-record-view">{renderWorksheetCosting?.(worksheetControls)}</div>
          : editableWorksheet && section === "stay" && edit?.kind === "stay" ? <>{content}{sidePanel}</>
          : !wideItemPanel && sidePanel ? sidePanel : itineraryContent}
      </div>
      {routeWide && editRouteInPanel ? routeEditor
        : wideItemPanel && sidePanel && !recordTab ? sidePanel
        : liveOpen && <JLiveView source={p} layout={layout} tierId={tier.id} optionName={multiple ? tier.name : undefined}
          target={target} targetLabel={targetLabel} cover={cover} device={device} onDevice={setDevice} fullPreviewHref={props.fullPreviewHref}
          onLayout={r ? props.onLayout : undefined} templateDisabled={disabled}
          onClose={closeView} mode={wide ? "panel" : "overlay"} width={width} onResize={setWidth} />}
    </div>
    <p className="lb-notice" role="status" aria-live="polite" data-shown={notice ? true : undefined}>{notice}</p>
    {editRouteInModal && routeEditor}
    {itemInModal && itemEditor}

    {arrangementRemoval && <ConfirmDialog open title={`Remove ${arrangementRemoval.service.title}?`}
      description={`This removes the ${removalName} and its draft pricing from ${removeFromEveryOption ? "every option" : "the selected option"}.`}
      confirmLabel={`Remove ${removalName}`} cancelLabel={`Keep ${removalName}`}
      onOpenChange={(open) => { if (!open) setArrangementRemoval(undefined); }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const { dayId, service } = arrangementRemoval;
        const trigger = removingExtra
          ? `.journey-worksheet [role="row"]:has([data-extra-id="${CSS.escape(service.id)}"]) [aria-haspopup="menu"]`
          : rowMore(dayId, { serviceId: service.id });
        restoreFocus(trigger, undefined,
          removingExtra ? "#journey-extras-add" : service.type === "Stay" ? "#journey-accommodation-add" : "#journey-transport-add");
      }}
      onConfirm={() => {
        const { dayId, service } = arrangementRemoval;
        onPatch(removeOptionService(p, dayId, service.id, tier.id), `Removed ${removalName}: ${service.title}`);
        setNotice(`${service.title} removed`);
      }} />}

    {addRouteDayOpen && <ConfirmDialog open title={`Add Day ${p.days.length + 1}?`} tone="primary" confirmLabel="Add day"
      description={`Extend the itinerary to ${dayDateLabel(dateAt(p.start, p.days.length), " ")} and add one night${lastRoutedCity ? ` in ${lastRoutedCity}` : ""}. Existing services keep their dates.${panel ? " Unsaved changes in the current editor will be discarded." : ""}`}
      onOpenChange={setAddRouteDayOpen} onConfirm={confirmAppendedDay}
      onCloseAutoFocus={(event) => {
        const dayId = addedRouteDayForFocus.current;
        if (!dayId) return;
        addedRouteDayForFocus.current = undefined;
        event.preventDefault();
        opener.current = null;
        restoreFocus(modernItinerary ? `#mt-day-${CSS.escape(dayId)} h2` : `#journey-day-row-${CSS.escape(dayId)} .journey-day-row__toggle`);
      }}>
      {addRouteDayError && <p className="route-first-error" role="alert">{addRouteDayError}</p>}
    </ConfirmDialog>}

    {pendingDaySelection && <ConfirmDialog open title={pendingDaySelection.action === "collapse" ? "Close this day?" : "Switch days?"}
      description="You have an editor open. Continuing closes it and discards unsaved changes."
      confirmLabel={pendingDaySelection.action === "collapse" ? "Close day" : "Switch day"} cancelLabel="Keep editing"
      onOpenChange={(open) => { if (!open) setPendingDaySelection(undefined); }}
      onConfirm={() => {
        selectJourneyDay(pendingDaySelection.id, pendingDaySelection.action);
        setPendingDaySelection(undefined);
      }} />}

    {!r && hotel && <AddHotelModal key={hotel.dayId + (hotel.replaceId ?? "") + (hotel.hotelKey ?? "")} proposal={hotel.replaceId ? p : hotelProposal}
      dayId={hotel.dayId} replaceId={hotel.replaceId} initialHotelKey={hotel.hotelKey} hotels={hotels}
      selectedOptionId={tier.id} onClose={() => setHotel(undefined)} onMatchByRooms={(id) => { setHotel(undefined); props.onFindStay(id); }}
      onEditRooms={() => { setHotel(undefined); props.onEditTravellers(); }}
      askBooked={{ initial: hotel.replaceId ? p.lBookings?.[hotel.replaceId] : undefined,
        roomsNote: party.roomsPlanned ? undefined : roomSuggestionWords(party) }}
      onSave={(next, message, serviceId, booking) => saveHotel(next, message, serviceId, booking)} />}
    {optionDialog === "add" && <AddOptionModal proposal={p} defaultFrom={tier.id}
      onClose={() => setOptionDialog(rajasthan ? "resume-manage" : undefined)}
      onCloseAutoFocus={rajasthan ? restoreOptionFocus : undefined}
      onChange={(next, event, tierId) => { onPatch(next, event); select(tierId); }} />}
    {(optionDialog === "manage" || optionDialog === "resume-manage") && <ManageOptionsModal proposal={p} onClose={closeOptionManager} onChange={onPatch}
      compact={rajasthan} focusFooterOnOpen={optionDialog === "resume-manage"} onCloseAutoFocus={rajasthan ? restoreOptionFocus : undefined}
      onAdd={() => setOptionDialog("add")} />}
    {merge && <ConfirmDialog open title={`Use ${merge.title} in every option?`} confirmLabel="Use in every option" tone="primary"
      description="The other options' versions of this item are removed."
      onOpenChange={(value) => { if (!value) setMerge(undefined); }}
      onConfirm={() => onPatch(sameInAllOptions(p, merge.id), `Used ${merge.title} in every option`)} />}
  </section>;
}

/** Whether an open add panel still fits the tab just chosen (Day plan takes every kind). */
function kindFits(panel: PanelKind, tab: MSection, separateFlights = false) {
  if (tab === "itinerary") return true;
  const of: Record<PanelKind, MSection> = { place: "places", stay: "stay", flight: separateFlights ? "flights" : "transport", transport: "transport", activity: "activities", meal: "meals" };
  return of[panel] === tab;
}
