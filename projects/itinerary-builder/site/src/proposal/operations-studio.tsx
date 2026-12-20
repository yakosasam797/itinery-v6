import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Button,
  Icon,
  IconButton,
  OpenRecordsList,
  SegmentedControl,
  toast,
  useTheme,
  type IconName,
  type SidebarProps,
} from "../../../src/index";
import { ItineraryShell as AppShell } from "./itinerary-shell";
import { DecisionDialog } from "./direction-studio";
import { SetupForm, ServiceInspector } from "./operations-forms";
import {
  Overview,
  Costing,
  Settings,
  Activity,
  OperationsTabs,
  SimpleServiceGroups,
  OperationField,
} from "./operations-panels";
import {
  lineAmount,
  pricedProposal,
  customerDocument,
  operations,
  operationsStorageKey,
  loadOperations,
  quoteFor,
  rateState,
  factsFor,
  readiness,
  freeze,
  event,
  copyProposal,
  newOperationalProposal,
  initialOperationalProposal,
  versionAvailable,
  operationTabs,
  isOperationalProposal,
  type OperationalProposal,
  type OperationTab,
  type FrozenVersion,
  type ServiceFacts,
  type RateState,
} from "./operations-model";
import "./operations.css";
import { ServicePicker } from "./service-picker";
import { MediaInventory } from "./media-inventory";
import { OperationsDocument } from "./operations-document";
import {
  ReferencePresentation,
  printReferencePresentation,
} from "./reference-presentation";
import {
  dayDate,
  images,
  money,
  serviceTypes,
  total,
  uid,
  type Service,
} from "./model";
import {
  amountFor,
  blankProposal,
  dateAt,
  dateLabel,
  imageFor,
  kindFor,
  kindsFor,
  proposalTypeLabel,
  modeFor,
  newDay,
  queries,
  quoteBreakdown,
  type PlannerDay,
  type PlannerProposal,
  type TravelQuery,
} from "./direction-model";
import "./folio.css";
import "./row-studio.css";
import {
  RefinedHeader,
  RefinedOverview,
  PolishedOverview,
  RefinedCosting,
  RefinedActivity,
} from "./operations-refined";
import QueryPipeline from "./query-pipeline";
import ItineraryTimeline from "./itinerary-timeline";
import { ProposalPreviewPage } from "./proposal-preview";
import {
  hotelCardFor,
  hotelRateOfferings,
  hotelRatePatch,
  initialHotelRate,
} from "./hotel-rate-model";
import { BannerDayOverview } from "./banner-day-overview";
import { InlineDayTitle } from "./inline-day-title";
import { DayContentFields } from "./day-content";
import {
  commitDayContent,
  savedActivities,
  type SavedActivity,
} from "./day-content-model";
import { RouteSummary, RouteEditor } from "./proposal-route";
import { routeMatchesDays } from "./proposal-route-model";
import { withoutService, withoutDay } from "./itinerary-timeline-model";

type Panel =
  | null
  | "choose"
  | "templates"
  | "setup"
  | "day"
  | "pricing"
  | "preview"
  | "module"
  | "route";
type EditService = { dayId: string; service: Service };
const defaultPricing = {
  taxPercent: 0,
  marginMode: "overall",
  marginPercent: 0,
  serviceMargins: {},
} as NonNullable<PlannerProposal["pricing"]>;
const serviceIcon = (type: string): IconName =>
  type === "Visa"
    ? "passport"
    : serviceTypes.find((s) => s.name === type)?.icon || "ticket";
const kindIcon = (type: string): IconName =>
  type === "Trip" ? "route" : serviceIcon(type);

function ServiceCardImage({ service }: { service: Service }) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const hasImage = service.image && failedImage !== service.image;
  return (
    <div className="pf-service-cover" data-type={service.type}>
      {hasImage ? (
        <img
          src={service.image}
          alt=""
          loading="lazy"
          onError={() => setFailedImage(service.image)}
        />
      ) : (
        <div className="pf-service-placeholder">
          <span>
            <Icon name={serviceIcon(service.type)} size="xl" />
          </span>
          <small>{service.type} image</small>
        </div>
      )}
      <span className="pf-service-category">
        <Icon name={serviceIcon(service.type)} />
        {service.type}
      </span>
      {service.optional ? (
        <span className="pf-service-optional">Optional</span>
      ) : null}
    </div>
  );
}

export function FolioDialog({
  title,
  description,
  children,
  onClose,
  footer,
  className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  className?: string;
}) {
  const { theme } = useTheme();
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="pt-scrim" data-theme={theme} />
        <Dialog.Content
          className={`pf-dialog ${className}`}
          data-theme={theme}
          aria-describedby={description ? undefined : undefined}
        >
          <header>
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              {description ? (
                <Dialog.Description>{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="pt-sr-only">
                  Review and edit proposal details.
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <IconButton
                icon="x"
                aria-label={`Close ${title}`}
                variant="ghost"
              />
            </Dialog.Close>
          </header>
          <div className="pf-dialog-content">{children}</div>
          {footer ? <footer>{footer}</footer> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DayOverview({
  row,
  heading,
  actions,
  children,
}: {
  row: boolean;
  heading: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  return row ? (
    <div className="pg-day-overview">
      <header className="pg-day-info">{heading}</header>
      {children}
      {actions}
    </div>
  ) : (
    <>
      <header>
        {heading}
        {actions}
      </header>
      {children}
    </>
  );
}

export default function OperationsStudio({
  versionSwitcher,
  uiVersion = "h",
}: {
  versionSwitcher: ReactNode;
  uiVersion?: "h" | "i" | "j" | "k";
}) {
  const variant = "g";
  const iLayout = uiVersion === "i" || uiVersion === "k";
  const refined = iLayout || uiVersion === "j";
  const [loaded] = useState(loadOperations);
  const [records, setRecords] = useState<OperationalProposal[]>(loaded.records);
  const [recovered, setRecovered] = useState(loaded.recovered);
  const [conflict, setConflict] = useState(false);
  const [retrySave, setRetrySave] = useState(0);
  const lastStored = useRef(localStorage.getItem(operationsStorageKey));
  const exportInternal = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(records, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "proposal-h-internal-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [activeId, setActiveId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("proposal"),
  );
  const [section, setSection] = useState<OperationTab>(() => {
    const t = new URLSearchParams(location.search).get("section");
    return operationTabs.includes(t as OperationTab)
      ? (t as OperationTab)
      : refined
        ? "Overview"
        : "Itinerary";
  });
  const [costingDirty, setCostingDirty] = useState(false);
  const [routeDirty, setRouteDirty] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<FrozenVersion | null>(
    null,
  );
  const [operationError, setOperationError] = useState("");
  const [templateSource, setTemplateSource] = useState(false);
  const [templates, setTemplates] = useState<OperationalProposal[]>(() => {
    try {
      const rows = JSON.parse(
        localStorage.getItem("parya.proposals.h.templates") || "[]",
      );
      return Array.isArray(rows) ? rows.filter(isOperationalProposal) : [];
    } catch {
      return [];
    }
  });
  const [serviceRate, setServiceRate] = useState<RateState>("Unpriced");
  const [serviceFacts, setServiceFacts] = useState<ServiceFacts | null>(null);
  const [serviceTargetDay, setServiceTargetDay] = useState("");
  const [serviceCopy, setServiceCopy] = useState(false);
  const [servicePosition, setServicePosition] = useState(0);

  const [query, setQuery] = useState<TravelQuery>(queries[0]);
  const [panel, setPanel] = useState<Panel>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All queries");
  const [tab, setTab] = useState(() =>
    new URLSearchParams(location.search).get("view") === "proposals"
      ? "Proposals"
      : "Queries",
  );
  const [statusFilter, setStatusFilter] = useState("All proposals");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<OperationalProposal>(() =>
    newOperationalProposal(queries[0]),
  );
  const [creating, setCreating] = useState(true);
  const [dayDraft, setDayDraft] = useState<PlannerDay | null>(null);
  const [dayAdded, setDayAdded] = useState<Record<string, SavedActivity>>({});
  const [dayCoverOpen, setDayCoverOpen] = useState(false);
  const [dayId, setDayId] = useState<string | null>(null);
  const [dayPosition, setDayPosition] = useState(0);
  const [serviceEdit, setServiceEdit] = useState<EditService | null>(null);
  const [catalog, setCatalog] = useState<{
    dayId: string;
    type: string;
  } | null>(null);
  const [media, setMedia] = useState<{
    kind: "cover" | "day" | "service" | "banner";
    dayId?: string;
    serviceId?: string;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    run: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
  } | null>(null);
  const [decision, setDecision] = useState<"Accepted" | "Declined" | null>(
    null,
  );
  const [saveError, setSaveError] = useState(false);
  const [moduleName, setModuleName] = useState("");
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [clientView, setClientView] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [requestChanges, setRequestChanges] = useState(false);
  const [exporting, setExporting] = useState(false);
  const p = records.find((r) => r.id === activeId) || records[0];
  const inputId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const breakdown = quoteFor(p);
  const o = operations(p);
  const customerPreview = selectedVersion
    ? {
        ...selectedVersion.document,
        decision:
          selectedVersion.response &&
          selectedVersion.response.status !== "Changes requested"
            ? {
                ...selectedVersion.response,
                status: selectedVersion.response.status,
              }
            : undefined,
        revision:
          selectedVersion.response?.status === "Changes requested"
            ? selectedVersion.response
            : undefined,
      }
    : customerDocument(p);
  const serviceCount = p.days.reduce((sum, d) => sum + d.services.length, 0);
  const optionalCount = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.optional).length;
  const dayIndex = Math.max(
    0,
    p.days.findIndex((d) => d.id === dayId),
  );
  const isTrip = kindFor(p) === "Trip";
  const initialServiceType =
    isTrip || kindsFor(p).length > 1 ? "All types" : kindFor(p);
  useEffect(() => {
    try {
      if (recovered || conflict) return;
      if (localStorage.getItem(operationsStorageKey) !== lastStored.current) {
        setConflict(true);
        return;
      }
      const next = JSON.stringify(records);
      localStorage.setItem(operationsStorageKey, next);
      lastStored.current = next;
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [records, recovered, conflict, retrySave]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === operationsStorageKey && e.newValue !== lastStored.current)
        setConflict(true);
    };
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [activeId]);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("version", uiVersion);
    activeId
      ? url.searchParams.set("proposal", activeId)
      : url.searchParams.delete("proposal");
    if (refined && !activeId && tab === "Proposals") {
      url.searchParams.set("view", "proposals");
    } else {
      url.searchParams.delete("view");
    }
    url.searchParams.set("section", section);
    history.replaceState(null, "", url);
  }, [activeId, section, uiVersion, refined, tab]);
  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(location.search);
      setActiveId(params.get("proposal"));
      if (!params.get("proposal")) {
        setTab(params.get("view") === "proposals" ? "Proposals" : "Queries");
      }
      const t = params.get("section") as OperationTab;
      if (operationTabs.includes(t)) setSection(t);
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (saveError || conflict || routeDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    addEventListener("beforeunload", guard);
    return () => removeEventListener("beforeunload", guard);
  }, [saveError, conflict, routeDirty]);
  const pushRoute = (id: string | null, next: OperationTab = section) => {
    const url = new URL(location.href);
    url.searchParams.set("version", uiVersion);
    id
      ? url.searchParams.set("proposal", id)
      : url.searchParams.delete("proposal");
    url.searchParams.set("section", next);
    if (url.href !== location.href) history.pushState(null, "", url);
  };
  const guardCosting = (run: () => void) => {
    if (refined && section === "Costing" && costingDirty) {
      setConfirmation({
        title: "Leave unsaved costing changes?",
        description:
          "Save your pricing or rate changes to keep them, or discard them and continue.",
        confirmLabel: "Discard changes",
        cancelLabel: "Keep editing",
        run: () => {
          setCostingDirty(false);
          run();
        },
      });
    } else if (panel === "route" && routeDirty) {
      setConfirmation({
        title: "Leave unsaved route changes?",
        description:
          "Save your route to keep the cities and nights, or discard your changes and continue.",
        confirmLabel: "Discard changes",
        cancelLabel: "Keep editing",
        run: () => {
          setRouteDirty(false);
          setPanel(null);
          run();
        },
      });
    } else run();
  };
  const goToList = () => {
    guardCosting(() => {
      pushRoute(null);
      setActiveId(null);
    });
  };
  const update = (
    patch: Partial<OperationalProposal>,
    title = "Updated working draft",
    adjustFacts = true,
  ) => {
    if (recovered || conflict) {
      setOperationError(
        "Resolve the storage recovery or competing edit before changing this draft.",
      );
      return;
    }
    if (o.archived && patch.operations?.archived !== false) {
      setOperationError(
        "Restore this archived proposal from Overview before editing.",
      );
      return;
    }
    if (
      (patch.start !== undefined && patch.start !== p.start) ||
      (patch.travelers !== undefined && patch.travelers !== p.travelers) ||
      (patch.rooms !== undefined && patch.rooms !== p.rooms) ||
      (patch.days &&
        patch.days.map((d) => d.id).join(",") !==
          p.days.map((d) => d.id).join(","))
    )
      patch = {
        ...patch,
        operations: { ...(patch.operations || o), ratesReviewed: false },
      };
    if (patch.days && adjustFacts) {
      const nextOps = { ...(patch.operations || o) };
      const facts = { ...nextOps.facts };
      p.days.forEach((oldDay, oldIndex) => {
        const newIndex = patch.days!.findIndex((d) => d.id === oldDay.id);
        if (newIndex < 0) return;
        oldDay.services.forEach((s) => {
          if (facts[s.id]) {
            const delta = newIndex - oldIndex;
            facts[s.id] = {
              ...facts[s.id],
              startDay: facts[s.id].startDay + delta,
              endDay: facts[s.id].endDay + delta,
            };
          }
        });
      });
      patch = { ...patch, operations: { ...nextOps, facts } };
    }
    const nextRoute = "route" in patch ? patch.route : p.route;
    if (nextRoute && patch.days && !routeMatchesDays(nextRoute, patch.days))
      patch = { ...patch, route: undefined };
    setRecords((rows) =>
      rows.map((r) =>
        r.id === p.id
          ? {
              ...r,
              ...patch,
              status: "Draft",
              updated: new Date().toISOString(),
              operations: {
                ...(patch.operations || operations(r)),
                events: [
                  ...(patch.operations || operations(r)).events,
                  event(title, "", operations(r).owner),
                ],
              },
            }
          : r,
      ),
    );
  };
  const selectSection = (next: OperationTab) => {
    const run = () => {
      if (panel === "route") {
        setPanel(null);
        setRouteDirty(false);
      }
      pushRoute(activeId, next);
      setSection(next);
      if (next === "Preview") {
        setSelectedVersion(null);
        setClientView(false);
        setPanel(iLayout ? null : "preview");
      }
    };
    if (next !== section) guardCosting(run);
    else run();
  };
  const createVersion = () => {
    if (recovered || conflict || saveError) {
      setOperationError(
        "Save this workspace and resolve competing edits before creating a customer version.",
      );
      return;
    }
    try {
      const v = freeze(p);
      update(
        { operations: { ...o, versions: [...o.versions, v] } },
        `Created frozen customer version ${v.number}`,
      );
      setOperationError("");
      setSelectedVersion(v);
      setClientView(true);
      setPanel("preview");
    } catch (e) {
      setOperationError(
        e instanceof Error ? e.message : "Cannot create a customer version.",
      );
    }
  };
  const previewVersion = (v: FrozenVersion) => {
    setSelectedVersion(v);
    setClientView(true);
    setPanel("preview");
  };
  const saveVersionResponse = (
    response: NonNullable<FrozenVersion["response"]>,
  ) => {
    if (recovered || conflict || saveError) {
      setOperationError(
        "Resolve the save problem before recording a local response.",
      );
      return;
    }
    if (
      !selectedVersion ||
      !versionAvailable(selectedVersion) ||
      selectedVersion.response
    )
      return;
    const next = { ...selectedVersion, response };
    update(
      {
        operations: {
          ...o,
          versions: o.versions.map((v) => (v.id === next.id ? next : v)),
        },
      },
      `Version ${next.number}: ${response.status}`,
    );
    setSelectedVersion(next);
  };
  const saveTemplate = () => {
    if (recovered || conflict) {
      setOperationError("Resolve storage recovery before saving a template.");
      return;
    }
    const next = [...templates, structuredClone(p)];
    try {
      localStorage.setItem("parya.proposals.h.templates", JSON.stringify(next));
      setTemplates(next);
      update({}, "Saved itinerary template");
      toast("Independent itinerary template saved locally", {
        tone: "success",
      });
    } catch {
      setOperationError(
        "The template could not be saved. Browser storage may be full.",
      );
    }
  };
  const updateDay = (
    id: string,
    patch: Partial<PlannerDay>,
    title = "Updated working draft",
  ) =>
    update(
      { days: p.days.map((d) => (d.id === id ? { ...d, ...patch } : d)) },
      title,
    );
  const open = (proposal: OperationalProposal) => {
    pushRoute(proposal.id);
    setSelectedVersion(null);
    setActiveId(proposal.id);
    setQuery(
      queries.find((q) => q.id === proposal.queryId) || {
        ...queries[0],
        id: proposal.queryId || "Independent request",
        client: proposal.client,
        destination: proposal.destination,
        start: proposal.start,
        travelers: proposal.travelers,
      },
    );
    setOpenIds((ids) =>
      ids.includes(proposal.id) ? ids : [...ids, proposal.id],
    );
    setPanel(null);
    setClientView(false);
  };
  const closePanel = () => {
    setDayAdded({});
    setDayCoverOpen(false);
    setPanel(null);
    setClientView(false);
  };
  const closeRouteEditor = () => {
    setPanel(null);
    setRouteDirty(false);
    requestAnimationFrame(() =>
      document.getElementById("proposal-edit-route")?.focus(),
    );
  };
  const start = (selected: TravelQuery) => {
    setQuery(selected);
    setTemplateSource(false);
    setPanel("choose");
    setCreating(true);
  };
  const beginSetup = (proposal: OperationalProposal, isNew = true) => {
    setDraft(proposal);
    setCreating(isNew);
    setPanel("setup");
  };
  const editDay = (d: PlannerDay, openCover = false) => {
    setDayAdded({});
    setDayCoverOpen(openCover);
    setDayId(d.id);
    setDayPosition(p.days.findIndex((day) => day.id === d.id));
    setDayDraft(structuredClone(d));
    setPanel("day");
  };
  const editService = (d: PlannerDay, s: Service) => {
    setServiceTargetDay(d.id);
    setServiceCopy(false);
    setServicePosition(d.services.findIndex((x) => x.id === s.id));
    setServiceRate(rateState(p, s));
    setServiceFacts(
      factsFor(p, s, p.days.findIndex((day) => day.id === d.id) + 1),
    );
    setServiceEdit({ dayId: d.id, service: structuredClone(s) });
  };
  const addService = (offering: Service) => {
    if (!catalog) return;
    const target = p.days.find((d) => d.id === catalog.dayId);
    if (!target) return;
    const item = { ...offering, id: uid() };
    const days = p.days.map((d) =>
      d.id === target.id ? { ...d, services: [...d.services, item] } : d,
    );
    let patch: Partial<OperationalProposal> = {
      days,
      operations: {
        ...o,
        rates: {
          ...o.rates,
          [item.id]: item.price > 0 ? "Priced" : "Unpriced",
        },
      },
    };
    const card =
      refined && item.type === "Stay" ? hotelCardFor(item) : undefined;
    if (card) {
      const next = { ...p, days };
      const config = initialHotelRate(
        next,
        item,
        p.days.findIndex((d) => d.id === target.id) + 1,
        card,
      );
      patch = hotelRatePatch(next, item, config);
    }
    update(patch, "Added service");
    setExpanded((value) => new Set([...value, target.id]));
    setCatalog(null);
    toast("Service added to the day", { tone: "success" });
  };
  const saveService = (service: Service) => {
    if (!serviceEdit || !serviceFacts) return;
    if (serviceRate === "Priced" && service.price <= 0) {
      setOperationError(
        "Enter a rate above zero, or explicitly choose no charge.",
      );
      return;
    }
    if (
      !Number.isInteger(serviceFacts.quantity) ||
      serviceFacts.quantity < 1 ||
      serviceFacts.quantity > 10000 ||
      !Number.isInteger(serviceFacts.startDay) ||
      !Number.isInteger(serviceFacts.endDay) ||
      serviceFacts.startDay < 1 ||
      serviceFacts.endDay > p.days.length ||
      serviceFacts.startDay > serviceFacts.endDay
    ) {
      setOperationError("The service date span must fit within the itinerary.");
      return;
    }
    const saved = {
      ...service,
      id: serviceCopy ? uid() : service.id,
      price: serviceRate === "Included at no charge" ? 0 : service.price,
    };
    const previous = serviceEdit.service;
    const linked = o.costings?.[previous.id];
    const costings = { ...o.costings };
    // Explicit rate edits in the general inspector return the line to manual pricing.
    if (
      linked &&
      (service.price !== previous.price ||
        service.cost !== previous.cost ||
        serviceRate !== rateState(p, previous) ||
        service.type !== previous.type)
    )
      delete costings[previous.id];
    if (linked && costings[previous.id])
      costings[saved.id] = {
        ...linked,
        startDay: serviceFacts.startDay,
        endDay: serviceFacts.endDay,
      };
    update(
      {
        days: p.days.map((d) => {
          const list = d.services.filter(
            (s) => serviceCopy || s.id !== service.id,
          );
          if (d.id === serviceTargetDay) {
            list.splice(Math.min(servicePosition, list.length), 0, saved);
          }
          return { ...d, services: list };
        }),
        operations: {
          ...o,
          costings,
          rates: { ...o.rates, [saved.id]: serviceRate },
          facts: { ...o.facts, [saved.id]: serviceFacts },
        },
      },
      serviceCopy
        ? "Copied service independently"
        : serviceTargetDay !== serviceEdit.dayId
          ? "Moved service to another day"
          : "Saved service and rate",
    );
    setServiceEdit(null);
    setOperationError("");
  };
  const toggle = (id: string) =>
    setExpanded((value) => {
      const next = new Set(value);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const previewSuggestions = [
    !p.title.trim() && "Add a proposal title.",
    !p.client.trim() && "Add a client name.",
    isTrip && !p.cover && "A cover image can personalize this proposal.",
    isTrip &&
      p.days.some((d) => !d.location.trim()) &&
      "Some days don't have a destination yet.",
    (!isTrip || modeFor(p) === "Advanced") &&
      !p.days.some((d) => d.services.length) &&
      "Add at least one service.",
    p.days.some((d) =>
      d.services.some(
        (s) => !s.title.trim() || !s.description.trim() || s.price <= 0,
      ),
    ) && "Give every service a title, description, and price above zero.",
    amountFor(p) <= 0 && "Set a proposal price.",
    !p.terms.trim() && "Add payment and cancellation terms.",
  ].filter(Boolean) as string[];
  const navigate = (id: string) => {
    if (refined && id === "proposals") {
      guardCosting(() => {
        pushRoute(null);
        setActiveId(null);
        setTab("Proposals");
        setFilter("All queries");
        setPanel(null);
      });
    } else if (
      id === "queries" ||
      ["Trip", "Flight", "Stay", "Visa", "Transfer", "Ferry"].includes(id)
    ) {
      goToList();
      setFilter(id === "queries" ? "All queries" : id);
      setTab("Queries");
      setPanel(null);
    } else {
      setModuleName(id.charAt(0).toUpperCase() + id.slice(1));
      setPanel("module");
    }
  };
  const matches = (client: string, destination: string, kind: string) =>
    `${client} ${destination}`.toLowerCase().includes(search.toLowerCase()) &&
    (filter === "All queries" || filter === kind);
  const activeQuery = queries.find((q) => q.id === p.queryId) || {
    ...query,
    id: p.queryId || "Independent request",
  };
  const OverviewView =
    uiVersion === "j" ? PolishedOverview : refined ? RefinedOverview : Overview;
  const ActivityView = refined ? RefinedActivity : Activity;
  const routeEditor =
    section === "Itinerary" && refined && isTrip && panel === "route" ? (
      <RouteEditor
        key={p.id}
        p={p}
        modal={uiVersion === "k"}
        disabled={o.archived || recovered || conflict || saveError}
        onDirtyChange={setRouteDirty}
        onCancel={closeRouteEditor}
        onSave={(patch) => {
          update(patch, "Updated route and dates", false);
          closeRouteEditor();
        }}
      />
    ) : null;

  return (
    <AppShell
      activeNavId={activeId || tab === "Proposals" ? "itinerary-proposals" : filter === "All queries" ? "queries" : `itinerary-${filter}`}
      onNavigate={navigate}
      records={records.filter((r) => openIds.includes(r.id)).map((r) => ({ id: r.id, title: r.title, reference: r.queryId || undefined }))}
      activeRecordId={activeId}
      onOpenRecord={(id) => { const record = records.find((r) => r.id === id); if (record) open(record); }}
      onCloseRecord={(id) => setOpenIds((ids) => ids.filter((value) => value !== id))}
      onSearch={() => { goToList(); requestAnimationFrame(() => document.getElementById(inputId)?.focus()); }}
      breadcrumbs={[
        { label: "Sales" },
        ...(refined && (activeId || tab === "Proposals")
          ? [
              {
                label: "Proposals",
                href: `${location.pathname}?version=${uiVersion}&view=proposals`,
                onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
                  if (
                    e.button !== 0 ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey
                  )
                    return;
                  e.preventDefault();
                  navigate("proposals");
                },
              },
            ]
          : [
              { label: "Queries", href: `${location.pathname}?version=${uiVersion}` },
            ]),
        ...(activeId ? [{ label: activeQuery.id }, { label: "Proposal" }] : []),
      ]}
      account={{
        name: "Wanderlust Travel",
        trigger: (
          <button
            type="button"
            className="pt-shell-account"
            aria-label="Open Wanderlust Travel account"
          >
            <Icon name="user-circle" size="lg" />
            <Icon name="chevron-down" size="xs" />
          </button>
        ),
        subtitle: "Agency workspace",
        items: [
          {
            id: "workspace",
            label: "Workspace details",
            onSelect: () => {
              setModuleName("Workspace");
              setPanel("module");
            },
          },
        ],
      }}
      topbarActions={
        <div className="pf-topbar-actions">
          <IconButton
            icon="search"
            aria-label="Search queries"
            onClick={() => {
              goToList();
              requestAnimationFrame(() =>
                document.getElementById(inputId)?.focus(),
              );
            }}
          />
          {versionSwitcher}
        </div>
      }
    >
      <div
        className={`pf-workspace pg-shell${refined ? " pi-shell" : ""}${uiVersion === "j" ? " pj-shell" : ""}${uiVersion === "k" ? " pk-shell" : ""}${iLayout && activeId && section === "Preview" ? " pi-presentation-workspace" : ""}`}
      >
        {recovered ? (
          <div className="pf-alert" role="alert">
            Saved H data could not be read. The original data has been
            preserved; this sample is read-only until recovery.
            <Button
              onClick={() => {
                const raw = localStorage.getItem(operationsStorageKey);
                if (raw) {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([raw], { type: "application/json" }),
                  );
                  a.download = "proposal-h-recovery-internal.json";
                  a.click();
                }
              }}
            >
              Download internal recovery file
            </Button>
            <Button onClick={() => setRecovered(false)}>
              Use sample and replace saved H data
            </Button>
          </div>
        ) : null}
        {operationError ? (
          <div className="pf-alert" role="alert">
            {operationError}
            <Button size="sm" onClick={() => setOperationError("")}>
              Dismiss
            </Button>
          </div>
        ) : null}
        {conflict ? (
          <div className="pf-alert" role="alert">
            Another tab changed this H workspace. Saving is paused so neither
            copy is overwritten.
            <Button onClick={exportInternal}>
              Download my internal backup
            </Button>
            <Button
              onClick={() => {
                const next = loadOperations();
                if (next.recovered) {
                  setOperationError(
                    "The other saved copy is invalid; recover it before continuing.",
                  );
                  return;
                }
                lastStored.current = localStorage.getItem(operationsStorageKey);
                setRecords(next.records);
                setConflict(false);
                setPanel(null);
              }}
            >
              Load saved copy
            </Button>
          </div>
        ) : null}
        {saveError ? (
          <div className="pf-alert" role="alert">
            Browser storage is full. Your latest changes are not saved. Remove
            uploaded media or free space before leaving.
            <Button onClick={exportInternal}>Download internal backup</Button>
            <Button onClick={() => setRetrySave((v) => v + 1)}>
              Retry save
            </Button>
          </div>
        ) : null}
        {!activeId && refined && tab === "Queries" ? (
          <QueryPipeline
            category={filter}
            onCategory={setFilter}
            inputId={inputId}
            onStart={start}
            onLatest={() => open(records[0])}
            onProposals={() => {
              setTab("Proposals");
              setFilter("All queries");
            }}
          />
        ) : !activeId ? (
          <>
            <header className="pf-page-heading">
              <div>
                <div className="pf-module-title">
                  <Icon name="queries" />
                  <span>Queries</span>
                  <span className="pf-count">{queries.length}</span>
                </div>
                <h1 ref={heading} tabIndex={-1}>
                  A great journey starts with a conversation.
                </h1>
                <p>
                  Bring the request, the traveler, and every arrangement into
                  one proposal.
                </p>
              </div>
              <Button
                variant="primary"
                leadingIcon="plus"
                onClick={() =>
                  start({
                    ...queries[0],
                    id: "",
                    client: "",
                    initials: "",
                    destination: "",
                    start: new Date().toLocaleDateString("en-CA"),
                    note: "Create an independent proposal without linking an example query.",
                  })
                }
              >
                Create proposal
              </Button>
            </header>
            <div className="pf-query-context">
              <span className="pf-context-icon">
                <Icon name="route" size="lg" />
              </span>
              <div>
                <strong>From first enquiry to a considered proposal.</strong>
                <p>
                  Build from scratch, or start with an itinerary you've already
                  created.
                </p>
              </div>
              <button type="button" onClick={() => open(records[0])}>
                Continue latest draft
                <Icon name="arrow-right" />
              </button>
            </div>
            <div className="pf-query-toolbar">
              <div
                className="pf-tabs"
                role="group"
                aria-label="Query workspace lists"
              >
                {["Queries", "Proposals"].map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={tab === name}
                    onClick={() => setTab(name)}
                  >
                    {name}
                    <span>
                      {name === "Queries" ? queries.length : records.length}
                    </span>
                  </button>
                ))}
              </div>
              <label className="pf-search">
                <Icon name="search" />
                <input
                  id={inputId}
                  aria-label="Search queries and proposals"
                  placeholder="Search client or destination"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <label className="pf-filter">
                <span className="pt-sr-only">Query type</span>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option>All queries</option>
                  {["Trip", "Flight", "Stay", "Visa", "Transfer"].map(
                    (type) => (
                      <option key={type}>{type}</option>
                    ),
                  )}
                </select>
              </label>
            </div>
            {tab === "Proposals" ? (
              <div
                className="ph-inline-actions"
                role="group"
                aria-label="Proposal status"
              >
                {[
                  "All proposals",
                  "Drafts",
                  "Accepted",
                  "Declined",
                  "Changes requested",
                  "Archived",
                ].map((value) => (
                  <Button
                    key={value}
                    size="sm"
                    aria-pressed={statusFilter === value}
                    onClick={() => setStatusFilter(value)}
                  >
                    {value}
                  </Button>
                ))}
              </div>
            ) : null}
            <section
              className="pf-query-list"
              aria-label={
                tab === "Queries" ? "Travel queries" : "Saved proposals"
              }
            >
              {tab === "Queries"
                ? queries
                    .filter((q) => matches(q.client, q.destination, q.kind))
                    .map((q) => (
                      <article key={q.id}>
                        <span className="pf-person">{q.initials}</span>
                        <div>
                          <strong>{q.client}</strong>
                          <small>
                            {q.id} · {q.received}
                          </small>
                        </div>
                        <div>
                          <strong>{q.destination}</strong>
                          <small>
                            {dateLabel(q.start)} · {q.travelers} travelers
                          </small>
                        </div>
                        <span className="pf-kind">
                          <Icon name={kindIcon(q.kind)} />
                          {q.kind}
                        </span>
                        <div className="pf-query-budget">
                          <strong>{money(q.budget)}</strong>
                          <small>Client budget</small>
                        </div>
                        <Button
                          size="sm"
                          trailingIcon="arrow-right"
                          aria-label={`Create proposal for ${q.client}`}
                          onClick={() => start(q)}
                        >
                          Create proposal
                        </Button>
                      </article>
                    ))
                : records
                    .filter((r) =>
                      statusFilter === "Archived"
                        ? operations(r).archived
                        : !operations(r).archived &&
                          (statusFilter === "All proposals" ||
                            (statusFilter === "Drafts"
                              ? !operations(r).versions.length
                              : operations(r).versions.some(
                                  (v) => v.response?.status === statusFilter,
                                ))),
                    )
                    .filter((r) =>
                      matches(
                        `${r.title} ${r.client}`,
                        r.destination,
                        proposalTypeLabel(r),
                      ),
                    )
                    .map((r) => (
                      <article key={r.id}>
                        <span className="pf-person">
                          <Icon name={kindIcon(kindFor(r))} />
                        </span>
                        <div>
                          <strong>{r.title}</strong>
                          <small>{r.client}</small>
                        </div>
                        <div>
                          <strong>{r.destination}</strong>
                          <small>{dateLabel(r.start)}</small>
                        </div>
                        <span className="pf-kind">
                          {operations(r).archived
                            ? "Archived"
                            : operations(r).versions.at(-1)?.response?.status ||
                              (operations(r).versions.length
                                ? "Version prepared"
                                : "Draft")}
                        </span>
                        <div className="pf-query-budget">
                          <strong>
                            {quoteFor(r).complete
                              ? money(quoteFor(r).total)
                              : "Awaiting rates"}
                          </strong>
                          <small>Proposal total</small>
                        </div>
                        <Button
                          size="sm"
                          aria-label={`Open ${r.title}`}
                          onClick={() => open(r)}
                        >
                          Open proposal
                        </Button>
                      </article>
                    ))}
              {(tab === "Queries"
                ? queries.filter((q) =>
                    matches(q.client, q.destination, q.kind),
                  ).length
                : records.filter((r) =>
                    matches(
                      `${r.title} ${r.client}`,
                      r.destination,
                      proposalTypeLabel(r),
                    ),
                  ).length) === 0 ? (
                <div className="pf-empty">
                  <Icon name="search" size="xl" />
                  <h2>No matching requests</h2>
                  <p>Try another client, destination, or service type.</p>
                  <Button
                    onClick={() => {
                      setSearch("");
                      setFilter("All queries");
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              ) : null}
              <footer>
                <Icon name="info" />
                Example query data. Changes save in this browser.
              </footer>
            </section>
          </>
        ) : !records.some((r) => r.id === activeId) ? (
          <section className="ph-record-section">
            <h1>Proposal not found</h1>
            <p>
              This record may belong to another browser or version. No different
              record has been opened.
            </p>
            <Button onClick={goToList}>Back to proposals</Button>
          </section>
        ) : (
          <>
            {refined ? (
              <RefinedHeader
                vendorStyle={iLayout}
                onEditDetails={() => beginSetup(p, false)}
                hideSettings={iLayout}
                polished={uiVersion === "j"}
                p={p}
                showPrice={uiVersion !== "j" || section !== "Itinerary"}
                headingRef={heading}
                section={section}
                onSection={selectSection}
                onPreview={() => {
                  if (iLayout) {
                    setSelectedVersion(null);
                    setClientView(true);
                    setPanel("preview");
                    return;
                  }
                  setSelectedVersion(null);
                  setClientView(false);
                  setPanel("preview");
                }}
                items={[
                  {
                    id: "details",
                    label: "Edit trip details",
                    icon: "pencil",
                    disabled: o.archived,
                    onSelect: () => beginSetup(p, false),
                  },
                  {
                    id: "costing",
                    label: "Costing & terms",
                    icon: "receipt",
                    onSelect: () => selectSection("Costing"),
                  },
                  {
                    id: "rooms",
                    label: refined
                      ? "Travelers & proposal details"
                      : "Rooms & settings",
                    icon: "users",
                    onSelect: () => selectSection("Settings"),
                  },
                  {
                    id: "preview",
                    label: "Preview proposal",
                    icon: "eye",
                    onSelect: () => {
                      if (iLayout) {
                        selectSection("Preview");
                        return;
                      }
                      setSelectedVersion(null);
                      setClientView(false);
                      setPanel("preview");
                    },
                  },
                  {
                    id: "activity",
                    label: "View activity",
                    icon: "history",
                    onSelect: () => selectSection("Activity"),
                  },
                  {
                    id: "template",
                    label: "Save as itinerary template",
                    icon: "copy",
                    onSelect: saveTemplate,
                  },
                  {
                    id: "version",
                    label: "Create customer version",
                    icon: "file",
                    disabled: !!readiness(p).length || o.archived,
                    onSelect: createVersion,
                  },
                  {
                    id: "archive",
                    label: o.archived ? "Restore proposal" : "Archive proposal",
                    icon: "archive",
                    onSelect: () =>
                      update(
                        { operations: { ...o, archived: !o.archived } },
                        o.archived ? "Restored proposal" : "Archived proposal",
                      ),
                  },
                ]}
              />
            ) : (
              <>
                <header className="pf-proposal-heading">
                  <IconButton
                    icon="arrow-left"
                    aria-label="Back to Queries"
                    onClick={goToList}
                  />
                  <div>
                    <span>
                      <Icon name={kindIcon(kindFor(p))} />
                      {activeQuery.id}
                      <b>/</b>
                      {p.client}
                    </span>
                    <h1 ref={heading} tabIndex={-1}>
                      {p.title}
                    </h1>
                  </div>
                  <span className="pf-status">
                    {p.decision?.status ||
                      (p.revision ? "Changes requested" : p.status)}
                  </span>
                  <div className="pf-heading-actions">
                    <span>
                      <Icon
                        name={saveError ? "alert-circle" : "check-circle"}
                      />
                      {saveError ? "Unsaved" : "Saved locally"}
                    </span>
                    <Button
                      variant="primary"
                      leadingIcon="eye"
                      onClick={() => {
                        setClientView(false);
                        setPanel("preview");
                      }}
                    >
                      Preview proposal
                    </Button>
                  </div>
                </header>
                <OperationsTabs value={section} onChange={selectSection} />
              </>
            )}
            {section === "Overview" ? (
              <OverviewView
                p={p}
                onDetails={() => beginSetup(p, false)}
                onTab={selectSection}
                onFreeze={createVersion}
                onPreview={previewVersion}
                onRevise={() => {
                  const next = { ...p, operations: { ...o, archived: false } };
                  update(next, "Started a new working revision");
                  selectSection("Itinerary");
                }}
                onRevoke={(v) => {
                  setConfirmation({
                    title: `Revoke version ${v.number}?`,
                    description:
                      "This local customer version will no longer accept a response. Its content and history remain.",
                    run: () =>
                      update(
                        {
                          operations: {
                            ...o,
                            versions: o.versions.map((x) =>
                              x.id === v.id
                                ? { ...x, revoked: new Date().toISOString() }
                                : x,
                            ),
                          },
                        },
                        `Revoked version ${v.number}`,
                      ),
                  });
                }}
                onArchive={() =>
                  update(
                    { operations: { ...o, archived: !o.archived } },
                    o.archived ? "Restored proposal" : "Archived proposal",
                  )
                }
                onTemplate={saveTemplate}
              />
            ) : null}
            {section === "Costing" && refined ? (
              <RefinedCosting
                key={p.id}
                p={p}
                onPatch={update}
                onTab={selectSection}
                onDirtyChange={setCostingDirty}
                vendorRates={uiVersion === "j" || iLayout}
                operationalRates={iLayout}
              />
            ) : section === "Costing" ? (
              <Costing
                p={p}
                onPatch={update}
                onPricing={() => setPanel("pricing")}
                onEditService={(id, s) =>
                  editService(
                    p.days.find((d) => d.id === id)!,
                    s,
                  )
                }
              />
            ) : null}
            {section === "Settings" ? (
              <Settings
                key={p.id}
                p={p}
                onPatch={update}
                onBack={refined ? () => selectSection("Overview") : undefined}
              />
            ) : null}
            {section === "Activity" ? (
              uiVersion === "j" ? (
                <RefinedActivity
                  key={p.id}
                  p={p}
                  onPatch={update}
                  showTeamNotes={false}
                />
              ) : iLayout ? (
                <RefinedActivity
                  key={p.id}
                  p={p}
                  onPatch={update}
                  designSystem
                  showTeamNotes={false}
                />
              ) : (
                <ActivityView key={p.id} p={p} onPatch={update} />
              )
            ) : null}
            {section === "Preview" ? (
              iLayout ? (
                <ProposalPreviewPage
                  p={p}
                  document={customerDocument(p)}
                  complete={breakdown.complete}
                  suggestions={previewSuggestions}
                  onCover={() => setMedia({ kind: "cover" })}
                  onIntroduction={(value) => update({ intro: value })}
                  onVersions={() => selectSection("Overview")}
                  onDownload={async () => {
                    try {
                      const { downloadCustomerDocument } =
                        await import("./operations-export");
                      await downloadCustomerDocument(
                        customerDocument(p),
                        "reference",
                      );
                    } catch (error) {
                      toast(
                        error instanceof Error
                          ? error.message
                          : "Could not download the itinerary.",
                        { tone: "danger" },
                      );
                    }
                  }}
                />
              ) : (
                <div className="ph-record-section">
                  <h2>Customer preview</h2>
                  <p>
                    Open the current draft privately, or review the frozen
                    versions in Overview.
                  </p>
                  <Button
                    onClick={() => {
                      setSelectedVersion(null);
                      setClientView(false);
                      setPanel("preview");
                    }}
                  >
                    Open draft preview
                  </Button>
                  <Button onClick={() => selectSection("Overview")}>
                    Customer versions
                  </Button>
                </div>
              )
            ) : null}
            {section === "Itinerary" &&
            refined &&
            isTrip &&
            panel === "route" &&
            uiVersion !== "k" ? (
              routeEditor
            ) : section === "Itinerary" && uiVersion === "j" ? (
              <ItineraryTimeline
                key={p.id}
                p={p}
                routeSummary={
                  isTrip ? (
                    <RouteSummary
                      p={p}
                      onEdit={() => setPanel("route")}
                      disabled={o.archived}
                    />
                  ) : undefined
                }
                onDetails={() => beginSetup(p, false)}
                onAddDay={() => {
                  setDayId(null);
                  setDayDraft(newDay(p.destination.split(",")[0]));
                  setPanel("day");
                }}
                onEditDay={editDay}
                onAddService={(d) =>
                  setCatalog({
                    dayId: d.id,
                    type: initialServiceType,
                  })
                }
                onEditService={editService}
                onBanner={(d) => setMedia({ kind: "banner", dayId: d.id })}
                onRemoveBanner={(d) => {
                  updateDay(d.id, { image: "" }, "Removed day banner");
                  requestAnimationFrame(() =>
                    document.getElementById(`pj-banner-add-${d.id}`)?.focus(),
                  );
                }}
                onServiceImage={(d, s) =>
                  setMedia({ kind: "service", dayId: d.id, serviceId: s.id })
                }
                onRemoveService={(d, s) =>
                  setConfirmation({
                    title: "Remove this service?",
                    description: `${s.title} will be removed from the working itinerary and its costing. Saved customer versions stay unchanged.`,
                    confirmLabel: "Remove service",
                    cancelLabel: "Keep service",
                    run: () => {
                      update(
                        withoutService(p, d.id, s.id),
                        `Removed service: ${s.title}`,
                      );
                      requestAnimationFrame(() =>
                        document
                          .getElementById(`pj-add-service-${d.id}`)
                          ?.focus(),
                      );
                    },
                  })
                }
                onRemoveDay={(d) =>
                  setConfirmation({
                    title: "Remove this day?",
                    description:
                      p.days.length === 1
                        ? "This removes the day's banner, story, and services. A blank day will remain so you can start again. Saved customer versions stay unchanged."
                        : "This removes the day's banner, story, and services. Following dates shift earlier; review the service dates and rates in Costing. Saved customer versions stay unchanged.",
                    confirmLabel: "Remove day",
                    cancelLabel: "Keep day",
                    run: () => {
                      const patch = withoutDay(p, d.id);
                      update(patch, "Removed itinerary day", false);
                      const target =
                        patch.days?.[
                          Math.min(
                            p.days.findIndex((v) => v.id === d.id),
                            (patch.days?.length || 1) - 1,
                          )
                        ];
                      requestAnimationFrame(() =>
                        document
                          .getElementById(`pj-day-title-${target?.id}`)
                          ?.focus(),
                      );
                    },
                  })
                }
                onMoveService={(d, s, direction) => {
                  const services = [...d.services];
                  const index = services.findIndex((v) => v.id === s.id);
                  const to = index + direction;
                  if (index < 0 || to < 0 || to >= services.length) return;
                  services.splice(index, 1);
                  services.splice(to, 0, s);
                  update(
                    {
                      days: p.days.map((v) =>
                        v.id === d.id ? { ...v, services } : v,
                      ),
                    },
                    `Reordered service: ${s.title}`,
                  );
                }}
                onCosting={() => selectSection("Costing")}
                onBack={goToList}
              />
            ) : section === "Itinerary" ? (
              <>
                {!iLayout ? (
                  <div className="pf-builder-heading">
                    <div>
                      <h2>
                        {isTrip
                          ? "Build the journey"
                          : "Your service arrangements"}
                      </h2>
                      <p>
                        <Icon name="calendar" />
                        {dateLabel(p.start)}
                        {isTrip
                          ? ` — ${dateLabel(dateAt(p.start, p.days.length - 1))}`
                          : ""}
                        <span>•</span>
                        <Icon name="map-pin" />
                        {p.destination}
                      </p>
                    </div>
                    <div>
                      <Button
                        leadingIcon="sliders"
                        onClick={() => beginSetup(p, false)}
                      >
                        Trip details
                      </Button>
                      <Button
                        leadingIcon="plus"
                        disabled={isTrip && p.days.length >= 60}
                        onClick={() => {
                          if (!isTrip) {
                            setCatalog({
                              dayId: p.days[0].id,
                              type: initialServiceType,
                            });
                            return;
                          }
                          setDayId(null);
                          setDayDraft(newDay(p.destination.split(",")[0]));
                          setPanel("day");
                        }}
                      >
                        Add {isTrip ? "day" : "service"}
                      </Button>
                    </div>
                  </div>
                ) : null}
                <div
                  className={`pf-editor-grid${iLayout ? " pi-itinerary-full-width" : ""}`}
                >
                  <section
                    className="pf-itinerary"
                    aria-label="Day by day itinerary"
                  >
                    {iLayout && isTrip ? (
                      <RouteSummary
                        p={p}
                        onEdit={() => setPanel("route")}
                        disabled={o.archived}
                      />
                    ) : null}
                    <div className="pf-timeline-note">
                      <Icon name="route" />
                      <span>
                        Your whole trip at a glance. Expand a day to review its
                        vendors and services.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded(
                            expanded.size === p.days.length
                              ? new Set()
                              : new Set(p.days.map((d) => d.id)),
                          )
                        }
                      >
                        {expanded.size === p.days.length
                          ? "Collapse all"
                          : "Expand all"}
                      </button>
                    </div>
                    {p.days.map((d, index) => (
                      <article className="pf-day" key={d.id}>
                        <div className="pf-day-marker">
                          <span>Day</span>
                          <strong>{String(index + 1).padStart(2, "0")}</strong>
                        </div>
                        <div className="pf-day-main">
                          <BannerDayOverview
                            image={iLayout ? d.image : undefined}
                            overlay={uiVersion === "k"}
                            dayNumber={index + 1}
                          >
                            <DayOverview
                              row={variant === "g"}
                              heading={
                                <div>
                                  <span>{dayDate(p, index)}</span>
                                  {uiVersion === "k" ? (
                                    <InlineDayTitle
                                      title={d.title}
                                      dayNumber={index + 1}
                                      disabled={
                                        o.archived ||
                                        recovered ||
                                        conflict ||
                                        saveError
                                      }
                                      onSave={(title) =>
                                        updateDay(
                                          d.id,
                                          { title },
                                          "Updated day title",
                                        )
                                      }
                                    />
                                  ) : (
                                    <h3>
                                      {iLayout
                                        ? d.title || "Untitled day"
                                        : d.location || "Add a place"}
                                    </h3>
                                  )}
                                  <p>
                                    {iLayout
                                      ? d.location || "Add a place"
                                      : d.title || "Give this day a title"}
                                  </p>
                                </div>
                              }
                              actions={
                                <div className="pf-day-heading-actions">
                                  <div className="pf-day-subtotal">
                                    <small>Day subtotal</small>
                                    <strong>
                                      {money(
                                        d.services
                                          .filter((s) => !s.optional)
                                          .reduce(
                                            (sum, s) => sum + lineAmount(p, s),
                                            0,
                                          ),
                                      )}
                                    </strong>
                                  </div>
                                  <IconButton
                                    icon="pencil"
                                    aria-label={`Edit day ${index + 1}`}
                                    onClick={() => editDay(d)}
                                  />
                                </div>
                              }
                            >
                              {modeFor(p) === "Simple" && isTrip ? (
                                <button
                                  type="button"
                                  className="pf-simple-day"
                                  onClick={() => editDay(d)}
                                >
                                  {imageFor(d) ? (
                                    <img src={imageFor(d)} alt={d.location} />
                                  ) : (
                                    <Icon name="image" size="xl" />
                                  )}
                                  <span>
                                    {d.location || "Choose a place and image"}
                                    <small>
                                      {d.title ||
                                        "A simple day, beautifully presented."}
                                    </small>
                                  </span>
                                  <Icon name="pencil" />
                                </button>
                              ) : (
                                <div
                                  className="pf-service-strip"
                                  data-empty={d.services.length === 0}
                                >
                                  {d.services.map((s) => (
                                    <div
                                      className={
                                        iLayout
                                          ? "pi-service-tile-wrap"
                                          : "pf-service-tile-wrap"
                                      }
                                      key={s.id}
                                    >
                                      <button
                                        type="button"
                                        className="pf-service-tile"
                                        key={s.id}
                                        aria-label={`Edit service: ${s.title} ${s.time} · ${s.type}`}
                                        onClick={() => editService(d, s)}
                                      >
                                        <span data-type={s.type}>
                                          <Icon
                                            name={serviceIcon(s.type)}
                                            size="lg"
                                          />
                                          {s.vendorName && !iLayout ? (
                                            <i title="Vendor attached">
                                              <Icon
                                                name="briefcase"
                                                size="xs"
                                              />
                                            </i>
                                          ) : null}
                                        </span>
                                        <strong>{s.title}</strong>{" "}
                                        <small aria-hidden="true">
                                          {s.time} · {s.type}
                                        </small>
                                      </button>
                                      {iLayout ? (
                                        <IconButton
                                          icon="trash"
                                          className="pi-service-remove"
                                          variant="ghost"
                                          disabled={o.archived}
                                          aria-label={`Remove service: ${s.title}`}
                                          onClick={() =>
                                            setConfirmation({
                                              title: `Remove ${s.title}?`,
                                              description:
                                                "This removes the service and its draft pricing from the itinerary. Saved customer versions keep their original content.",
                                              confirmLabel: "Remove service",
                                              cancelLabel: "Keep service",
                                              run: () => {
                                                update(
                                                  withoutService(p, d.id, s.id),
                                                  `Removed service: ${s.title}`,
                                                );
                                                requestAnimationFrame(() =>
                                                  document
                                                    .getElementById(
                                                      `pi-add-service-${d.id}`,
                                                    )
                                                    ?.focus(),
                                                );
                                              },
                                            })
                                          }
                                        />
                                      ) : null}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    className="pf-add-service"
                                    id={
                                      iLayout
                                        ? `pi-add-service-${d.id}`
                                        : undefined
                                    }
                                    aria-label={`Add service to day ${index + 1}`}
                                    onClick={() =>
                                      setCatalog({
                                        dayId: d.id,
                                        type: initialServiceType,
                                      })
                                    }
                                  >
                                    <span>
                                      <Icon name="plus" size="lg" />
                                    </span>
                                    <strong>Add service</strong>
                                  </button>
                                  {variant === "g" && !d.services.length ? (
                                    <span className="pg-empty-day-hint">
                                      No services yet
                                    </span>
                                  ) : null}
                                </div>
                              )}
                            </DayOverview>
                          </BannerDayOverview>
                          {d.services.length ? (
                            <div className="pf-day-bottom">
                              <span>
                                {d.services.length}{" "}
                                {d.services.length === 1
                                  ? "service"
                                  : "services"}
                                {d.services.some((s) => s.optional)
                                  ? " · includes optional items"
                                  : ""}
                              </span>
                              <button
                                type="button"
                                aria-expanded={expanded.has(d.id)}
                                aria-controls={`services-${d.id}`}
                                onClick={() => toggle(d.id)}
                              >
                                {expanded.has(d.id)
                                  ? "Hide services"
                                  : "Show all services"}
                                <Icon
                                  name={
                                    expanded.has(d.id)
                                      ? "chevron-up"
                                      : "chevron-down"
                                  }
                                />
                              </button>
                            </div>
                          ) : null}
                          {iLayout ? (
                            <>
                              {d.description ? (
                                <p className="pi-day-description">
                                  {d.description}
                                </p>
                              ) : null}
                              <div className="pi-day-content-actions">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  leadingIcon="image"
                                  disabled={o.archived}
                                  onClick={() => editDay(d, true)}
                                >
                                  {d.image
                                    ? "Change cover photo"
                                    : "Add a cover photo"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  leadingIcon="pencil"
                                  disabled={o.archived}
                                  onClick={() => editDay(d)}
                                >
                                  Edit day
                                </Button>
                              </div>
                            </>
                          ) : null}
                          {expanded.has(d.id) && d.services.length > 0 ? (
                            <div
                              id={`services-${d.id}`}
                              className="pf-vendor-list"
                            >
                              {d.services.length ? (
                                d.services.map((s) => (
                                  <article
                                    className="pf-vendor-service"
                                    key={s.id}
                                    aria-label={s.title}
                                  >
                                    <ServiceCardImage service={s} />
                                    <div className="pf-vendor-copy">
                                      <div className="pf-service-meta">
                                        <span className="pf-budget">
                                          {s.budget || "Custom"}
                                        </span>
                                        <span className="pf-service-time">
                                          <Icon name="clock" />
                                          {s.time}
                                        </span>
                                      </div>
                                      <h4>{s.title}</h4>
                                      <p
                                        className="pf-vendor-name"
                                        title={
                                          s.vendorName || "Vendor not assigned"
                                        }
                                      >
                                        <Icon name="building" />
                                        {s.vendorName || "Vendor not assigned"}
                                      </p>
                                      <p className="pf-service-description">
                                        {s.description ||
                                          "Add the service details your traveler should see."}
                                      </p>
                                    </div>
                                    <footer className="pf-vendor-actions">
                                      <div className="pf-service-price">
                                        <strong>
                                          {rateState(p, s) === "Unpriced"
                                            ? "Rate needed"
                                            : money(lineAmount(p, s))}
                                        </strong>
                                        <small>
                                          {s.optional
                                            ? "Excluded from total"
                                            : "Included in proposal"}
                                        </small>
                                      </div>
                                      <div className="pf-service-controls">
                                        <IconButton
                                          icon="image"
                                          aria-label={`Change image for ${s.title}`}
                                          onClick={() =>
                                            setMedia({
                                              kind: "service",
                                              dayId: d.id,
                                              serviceId: s.id,
                                            })
                                          }
                                        />
                                        <Button
                                          size="sm"
                                          leadingIcon="pencil"
                                          aria-label={`Edit details for ${s.title}`}
                                          onClick={() => editService(d, s)}
                                        >
                                          Edit
                                        </Button>
                                      </div>
                                    </footer>
                                  </article>
                                ))
                              ) : (
                                <div className="pf-day-empty">
                                  <Icon name="package-plus" />
                                  <p>No services on this day yet.</p>
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      setCatalog({
                                        dayId: d.id,
                                        type: "All types",
                                      })
                                    }
                                  >
                                    Add the first service
                                  </Button>
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </article>
                    ))}
                    {isTrip && modeFor(p) === "Simple" ? (
                      <SimpleServiceGroups
                        p={p}
                        onAdd={(type) =>
                          setCatalog({ dayId: p.days[0].id, type })
                        }
                        onEdit={(id, s) =>
                          editService(
                            p.days.find((d) => d.id === id)!,
                            s,
                          )
                        }
                      />
                    ) : null}
                    {isTrip ? (
                      <button
                        type="button"
                        className="pf-add-day"
                        disabled={p.days.length >= 60}
                        onClick={() => {
                          setDayId(null);
                          setDayDraft(newDay(p.destination.split(",")[0]));
                          setPanel("day");
                        }}
                      >
                        <Icon name="plus" />
                        Add another day
                        <span>{dateLabel(dateAt(p.start, p.days.length))}</span>
                      </button>
                    ) : null}
                  </section>
                  {!iLayout ? (
                    <aside
                      className="pf-price-column"
                      aria-label="Proposal pricing summary"
                    >
                      <div className="pf-summary-heading">
                        <Icon name="receipt" />
                        <h2>Proposal summary</h2>
                      </div>
                      <div className="pf-traveler-summary">
                        <span className="pf-person">
                          {p.client
                            .split(/\s/)
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join("")}
                        </span>
                        <div>
                          <strong>{p.client}</strong>
                          <span>
                            {p.travelers} travelers · {p.groups || 1} group
                            {(p.groups || 1) > 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>
                      <div className="pf-route-summary">
                        <Icon name="map-pin" />
                        <strong>{p.destination}</strong>
                        <span>
                          {isTrip
                            ? `${p.days.length} days / ${Math.max(0, p.days.length - 1)} nights`
                            : proposalTypeLabel(p)}
                        </span>
                      </div>
                      <dl>
                        <div>
                          <dt>Included services</dt>
                          <dd>{serviceCount - optionalCount}</dd>
                        </div>
                        {optionalCount ? (
                          <div>
                            <dt>Optional services</dt>
                            <dd>
                              {optionalCount}
                              <small>Excluded</small>
                            </dd>
                          </div>
                        ) : null}
                        <div className="pf-summary-rule">
                          <dt>
                            {p.quotedPrice !== undefined
                              ? "Package price"
                              : "Service subtotal"}
                          </dt>
                          <dd>{money(breakdown.base)}</dd>
                        </div>
                        <div>
                          <dt>
                            Agency markup <small>Internal</small>
                          </dt>
                          <dd>{money(breakdown.margin)}</dd>
                        </div>
                        <div>
                          <dt>
                            Tax{" "}
                            {p.pricing?.taxPercent
                              ? `(${p.pricing.taxPercent}%)`
                              : ""}
                          </dt>
                          <dd>{money(breakdown.tax)}</dd>
                        </div>
                      </dl>
                      <div className="pf-total">
                        <span>Total proposal price</span>
                        <strong>
                          {breakdown.complete
                            ? money(breakdown.total)
                            : "Awaiting rates"}
                        </strong>
                        <small>For all {p.travelers} travelers</small>
                      </div>
                      <Button
                        leadingIcon="sliders"
                        onClick={() =>
                          refined
                            ? selectSection("Costing")
                            : setPanel("pricing")
                        }
                      >
                        {refined ? "Open costing" : "Edit pricing & terms"}
                      </Button>
                      <div className="pf-summary-note">
                        <Icon name="shield-check" />
                        <p>
                          Internal costs and markup stay with your team. Your
                          client sees the final quote and its inclusions.
                        </p>
                      </div>
                      <div className="pf-readiness">
                        <span>
                          <Icon name="check-circle" />
                          Draft saved in your workspace
                        </span>
                        <span>
                          <Icon name="circle-dashed" />
                          Supplier availability to confirm
                        </span>
                      </div>
                    </aside>
                  ) : null}
                </div>
                <footer className="pf-workspace-footer">
                  <span>
                    <Icon name="info" />
                    Example inventory · rates and availability require
                    confirmation
                  </span>
                  <div>
                    <Button leadingIcon="arrow-left" onClick={goToList}>
                      Back to query
                    </Button>
                    <Button
                      variant="primary"
                      trailingIcon="arrow-right"
                      onClick={() =>
                        refined ? selectSection("Costing") : setPanel("pricing")
                      }
                    >
                      {refined ? "Continue to costing" : "Continue to pricing"}
                    </Button>
                  </div>
                </footer>
              </>
            ) : null}
          </>
        )}
      </div>

      {panel === "choose" ? (
        <FolioDialog
          title="Create a proposal"
          description={
            [query.id, query.client, query.destination]
              .filter(Boolean)
              .join(" · ") || "Independent request"
          }
          onClose={closePanel}
          className="pf-choice-dialog"
        >
          <div className="pf-choice-intro">
            <Icon name={kindIcon(query.kind)} />
            <div>
              <h3>Where would you like to start?</h3>
              <p>{query.note}</p>
            </div>
          </div>
          <div className="pf-start-options">
            <button
              type="button"
              onClick={() => beginSetup(newOperationalProposal(query))}
            >
              <span>
                <Icon name="file-plus" size="lg" />
              </span>
              <strong>Create from scratch</strong>
              <p>Build a trip or an individual service around this request.</p>
              <small>
                Custom proposal <Icon name="arrow-right" />
              </small>
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateSource(false);
                setPanel("templates");
              }}
            >
              <span>
                <Icon name="copy" size="lg" />
              </span>
              <strong>Use an existing proposal</strong>
              <p>
                Choose a previous itinerary, then adapt its dates and details.
              </p>
              <small>
                Independent copy <Icon name="arrow-right" />
              </small>
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateSource(true);
                setPanel("templates");
              }}
            >
              <span>
                <Icon name="route" size="lg" />
              </span>
              <strong>Use an itinerary template</strong>
              <p>
                Start from a saved reusable itinerary. Review dates, rooms and
                every rate.
              </p>
              <small>
                Choose template <Icon name="arrow-right" />
              </small>
            </button>
          </div>
        </FolioDialog>
      ) : null}
      {routeEditor && uiVersion === "k" ? (
        <FolioDialog
          title="Route and dates"
          description="Choose where you start, stay, and finish."
          onClose={closeRouteEditor}
          className="pr-route-dialog"
        >
          {routeEditor}
        </FolioDialog>
      ) : null}
      {panel === "templates" ? (
        <TemplatePicker
          records={
            templateSource
              ? templates.length
                ? templates
                : [initialOperationalProposal()]
              : records
          }
          isTemplate={templateSource}
          onClose={closePanel}
          onChoose={(template) =>
            beginSetup(
              copyProposal(
                template,
                query,
                templateSource ? "Template" : "Past proposal",
              ),
            )
          }
        />
      ) : null}
      {panel === "setup" ? (
        <FolioDialog
          title={creating ? "Trip requirements" : "Edit trip details"}
          description={`${query.id} · Complete the basics before building the itinerary.`}
          onClose={closePanel}
          className="pf-setup-dialog"
        >
          <SetupForm
            key={draft.id}
            initial={draft}
            creating={creating}
            viewport
            modal
            onCancel={closePanel}
            onSave={(next) => {
              const saved: OperationalProposal = {
                ...next,
                queryId: creating ? query.id || undefined : p.queryId,
                operations: creating
                  ? {
                      ...operations(draft),
                      events: [
                        ...operations(draft).events,
                        event("Created proposal requirements"),
                      ],
                    }
                  : operations(p),
              };
              if (recovered || conflict) {
                setOperationError(
                  "Resolve storage recovery before creating a proposal.",
                );
                return;
              }
              if (creating) setRecords((rows) => [saved, ...rows]);
              else update(saved, "Saved trip details");
              setSection("Itinerary");
              open(saved);
            }}
          />
        </FolioDialog>
      ) : null}
      {panel === "day" && dayDraft ? (
        <FolioDialog
          title={dayId ? `Edit day ${dayIndex + 1}` : "Add a day"}
          description={
            refined
              ? "Edit the day story, cover photo, and saved activity highlights together."
              : "Set the place, image, and the story of this day. Services are managed on the itinerary."
          }
          onClose={closePanel}
          className="pf-day-dialog"
          footer={
            <>
              <Button onClick={closePanel}>Cancel</Button>
              <Button variant="primary" type="submit" form="pf-day-form">
                {dayId ? "Save day" : "Add day"}
              </Button>
            </>
          }
        >
          <form
            id="pf-day-form"
            className="pf-day-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (refined) {
                update(
                  commitDayContent(p, dayDraft, dayId, dayPosition, dayAdded),
                  "Saved itinerary day",
                );
              } else {
                if (dayId) {
                  const days = p.days.filter((d) => d.id !== dayId);
                  days.splice(dayPosition, 0, dayDraft);
                  update({ days }, "Saved itinerary day");
                } else update({ days: [...p.days, dayDraft] });
              }
              closePanel();
            }}
          >
            <div className="pd-field-grid">
              <Field label="Date">
                <input
                  type="date"
                  readOnly
                  value={dateAt(p.start, dayId ? dayPosition : p.days.length)}
                />
              </Field>
              <Field label="Place">
                <input
                  required
                  value={dayDraft.location}
                  onChange={(e) =>
                    setDayDraft((d) => ({ ...d!, location: e.target.value }))
                  }
                />
              </Field>
            </div>
            <Field label="Day title">
              <input
                value={dayDraft.title}
                onChange={(e) =>
                  setDayDraft((d) => ({ ...d!, title: e.target.value }))
                }
                placeholder="A warm island welcome"
              />
            </Field>
            <Field label="Description">
              <textarea
                rows={3}
                value={dayDraft.description}
                onChange={(e) =>
                  setDayDraft((d) => ({ ...d!, description: e.target.value }))
                }
              />
            </Field>
            {refined ? (
              <DayContentFields
                key={dayDraft.id}
                day={dayDraft}
                activities={savedActivities(records)}
                openCover={dayCoverOpen}
                onImage={(image) => setDayDraft((day) => ({ ...day!, image }))}
                onAdd={(activity) => {
                  const service = {
                    ...structuredClone(activity.service),
                    id: uid(),
                  };
                  setDayDraft((day) => ({
                    ...day!,
                    services: [...day!.services, service],
                  }));
                  setDayAdded((added) => ({
                    ...added,
                    [service.id]: activity,
                  }));
                }}
                onRemove={(id) =>
                  setDayDraft((day) => ({
                    ...day!,
                    services: day!.services.filter(
                      (service) => service.id !== id,
                    ),
                  }))
                }
              />
            ) : (
              <div className="pf-day-image">
                {imageFor(dayDraft) ? (
                  <img src={imageFor(dayDraft)} alt={dayDraft.location} />
                ) : (
                  <Icon name="image" size="xl" />
                )}
                <Button
                  leadingIcon="image"
                  onClick={() =>
                    setMedia({ kind: "day", dayId: dayId || undefined })
                  }
                >
                  Change day image
                </Button>
              </div>
            )}
            {dayId ? (
              <div className="pf-day-actions">
                <Button
                  leadingIcon="copy"
                  disabled={p.days.length >= 60}
                  onClick={() => {
                    const copy = {
                      ...structuredClone(dayDraft),
                      id: uid(),
                      services: dayDraft.services.map((s) => ({
                        ...s,
                        id: uid(),
                      })),
                    };
                    const rates = { ...o.rates };
                    const facts = { ...o.facts };
                    dayDraft.services.forEach((s, i) => {
                      const id = copy.services[i].id;
                      rates[id] = rateState(p, s);
                      const f = factsFor(p, s, dayIndex + 1);
                      facts[id] = {
                        ...f,
                        startDay: f.startDay + 1,
                        endDay: f.endDay + 1,
                        confirmation: "To confirm",
                      };
                    });
                    update(
                      {
                        days: [
                          ...p.days.slice(0, dayIndex + 1),
                          copy,
                          ...p.days.slice(dayIndex + 1),
                        ],
                        operations: {
                          ...o,
                          rates,
                          facts,
                          ratesReviewed: false,
                        },
                      },
                      "Copied itinerary day",
                    );
                    closePanel();
                  }}
                >
                  Copy day
                </Button>
                <Button
                  leadingIcon="arrow-up"
                  disabled={dayPosition === 0}
                  onClick={() => setDayPosition((v) => v - 1)}
                >
                  Move earlier
                </Button>
                <span>
                  Position {dayPosition + 1} of {p.days.length}
                </span>
                <Button
                  leadingIcon="arrow-down"
                  disabled={dayPosition === p.days.length - 1}
                  onClick={() => setDayPosition((v) => v + 1)}
                >
                  Move later
                </Button>
                <Button
                  variant="danger"
                  leadingIcon="trash"
                  disabled={uiVersion !== "j" && p.days.length === 1}
                  onClick={() =>
                    setConfirmation({
                      title: "Remove this day?",
                      description:
                        uiVersion === "j" && p.days.length === 1
                          ? "This removes its services and banner, leaving one blank day ready to plan."
                          : "Its services will be removed and following dates will shift earlier.",
                      confirmLabel:
                        uiVersion === "j" ? "Remove day" : undefined,
                      run: () => {
                        if (uiVersion === "j")
                          update(
                            withoutDay(p, dayId!),
                            "Removed itinerary day",
                            false,
                          );
                        else
                          update({
                            days: p.days.filter((d) => d.id !== dayId),
                          });
                        closePanel();
                      },
                    })
                  }
                >
                  Remove day
                </Button>
              </div>
            ) : null}
          </form>
        </FolioDialog>
      ) : null}
      {catalog ? (
        <ServicePicker
          presentation="folio"
          uniformIcons={iLayout}
          day={Math.max(
            0,
            p.days.findIndex((d) => d.id === catalog.dayId),
          )}
          location={p.days.find((d) => d.id === catalog.dayId)?.location || ""}
          initialType={catalog.type}
          allowedTypes={isTrip ? undefined : kindsFor(p)}
          additionalOfferings={refined ? hotelRateOfferings : undefined}
          onChoose={addService}
          onClose={() => setCatalog(null)}
        />
      ) : null}
      {serviceEdit ? (
        <FolioDialog
          title="Edit service"
          description={`${p.days.find((d) => d.id === serviceEdit.dayId)?.location} · ${serviceEdit.service.type}`}
          onClose={() => setServiceEdit(null)}
          className="pf-service-dialog"
          footer={
            <>
              <Button onClick={() => setServiceEdit(null)}>Cancel</Button>
              <Button variant="primary" type="submit" form="pf-service-form">
                Save service
              </Button>
            </>
          }
        >
          <div className="pf-service-overview">
            <ServiceCardImage service={serviceEdit.service} />
            <div>
              <span className="pf-service-overview-kind">
                <Icon name={serviceIcon(serviceEdit.service.type)} />
                {serviceEdit.service.type}
                <span>
                  {serviceEdit.service.optional
                    ? "Optional service"
                    : "Included service"}
                </span>
              </span>
              <h3>{serviceEdit.service.title || "Your service"}</h3>
              <p>
                <Icon name="building" />
                {serviceEdit.service.vendorName || "Supplier not assigned"}
              </p>
            </div>
          </div>
          <section className="ph-service-facts">
            <h3>Rate and operating details</h3>
            <div className="pd-field-grid">
              <OperationField label="Itinerary day">
                <select
                  value={serviceTargetDay}
                  onChange={(e) => {
                    const next = p.days.find((d) => d.id === e.target.value)!;
                    setServiceTargetDay(next.id);
                    setServicePosition(next.services.length);
                    const index = p.days.findIndex((d) => d.id === next.id);
                    if (serviceFacts)
                      setServiceFacts({
                        ...serviceFacts,
                        startDay: index + 1,
                        endDay: Math.min(
                          p.days.length,
                          index +
                            1 +
                            serviceFacts.endDay -
                            serviceFacts.startDay,
                        ),
                      });
                  }}
                >
                  {p.days.map((d, i) => (
                    <option key={d.id} value={d.id}>
                      Day {i + 1} - {d.location}
                    </option>
                  ))}
                </select>
              </OperationField>
              <label className="ph-check">
                <input
                  type="checkbox"
                  checked={serviceCopy}
                  onChange={(e) => setServiceCopy(e.target.checked)}
                />
                Copy as a new service; keep the original
              </label>
            </div>
            <div className="pd-field-grid">
              <OperationField label="Rate status">
                <select
                  value={serviceRate}
                  onChange={(e) => setServiceRate(e.target.value as RateState)}
                >
                  <option>Unpriced</option>
                  <option>Priced</option>
                  <option>Included at no charge</option>
                </select>
              </OperationField>
              {serviceFacts ? (
                <>
                  <OperationField label="Quantity">
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={serviceFacts.quantity}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          quantity: Number(e.target.value),
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Pricing basis">
                    <select
                      value={serviceFacts.basis}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          basis: e.target.value as ServiceFacts["basis"],
                          quantity:
                            e.target.value === "Per person"
                              ? p.travelers
                              : e.target.value === "Per room"
                                ? p.rooms || 1
                                : serviceFacts.quantity,
                        })
                      }
                    >
                      {["Total", "Per person", "Per room", "Per vehicle"].map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                  </OperationField>
                  <OperationField label="Service starts on day">
                    <input
                      type="number"
                      min={1}
                      max={p.days.length}
                      value={serviceFacts.startDay}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          startDay: Number(e.target.value),
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Service ends on day">
                    <input
                      type="number"
                      min={serviceFacts.startDay}
                      max={p.days.length}
                      value={serviceFacts.endDay}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          endDay: Number(e.target.value),
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Room / vehicle / fare type">
                    <input
                      value={serviceFacts.roomType}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          roomType: e.target.value,
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Meal plan / baggage">
                    <input
                      value={serviceFacts.mealPlan}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          mealPlan: e.target.value,
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Pickup / departure">
                    <input
                      value={serviceFacts.pickup}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          pickup: e.target.value,
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Drop-off / arrival">
                    <input
                      value={serviceFacts.dropoff}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          dropoff: e.target.value,
                        })
                      }
                    />
                  </OperationField>
                  <OperationField label="Supplier confirmation">
                    <select
                      value={serviceFacts.confirmation}
                      onChange={(e) =>
                        setServiceFacts({
                          ...serviceFacts,
                          confirmation: e.target
                            .value as ServiceFacts["confirmation"],
                        })
                      }
                    >
                      <option>To confirm</option>
                      <option>Confirmed</option>
                    </select>
                  </OperationField>
                </>
              ) : null}
            </div>
            <p className="ph-muted">
              Client price below is the unit rate. Total uses it once; per
              person / vehicle multiplies quantity; per room multiplies room
              quantity by the night span (minimum one night).
            </p>
            {operationError ? <p role="alert">{operationError}</p> : null}
          </section>
          <ServiceInspector
            sectioned
            key={serviceEdit.service.id + serviceEdit.service.image}
            formId="pf-service-form"
            service={serviceEdit.service}
            dayIndex={p.days.findIndex((d) => d.id === serviceEdit.dayId)}
            position={servicePosition}
            totalServices={
              p.days.find((d) => d.id === serviceTargetDay)!.services.length
            }
            onDraftChange={(service) =>
              setServiceEdit((value) => ({ ...value!, service }))
            }
            onSave={saveService}
            onBack={() => setServiceEdit(null)}
            onMedia={() =>
              setMedia({
                kind: "service",
                dayId: serviceEdit.dayId,
                serviceId: serviceEdit.service.id,
              })
            }
            onMove={(offset) => setServicePosition((pos) => pos + offset)}
            onRemove={() =>
              setConfirmation({
                title: "Remove this service?",
                description: serviceEdit.service.title,
                confirmLabel: uiVersion === "j" ? "Remove service" : undefined,
                run: () => {
                  if (uiVersion === "j")
                    update(
                      withoutService(
                        p,
                        serviceEdit.dayId,
                        serviceEdit.service.id,
                      ),
                      `Removed service: ${serviceEdit.service.title}`,
                    );
                  else
                    updateDay(serviceEdit.dayId, {
                      services: p.days
                        .find((d) => d.id === serviceEdit.dayId)!
                        .services.filter(
                          (s) => s.id !== serviceEdit.service.id,
                        ),
                    });
                  setServiceEdit(null);
                },
              })
            }
          />
        </FolioDialog>
      ) : null}
      {media ? (
        <FolioDialog
          title={
            media.kind === "banner" ? "Choose a day banner" : "Choose an image"
          }
          description="Upload a file, choose from inventory, or drag an inventory image into the upload area."
          onClose={() => setMedia(null)}
          className="pf-media-dialog"
          footer={
            <Button variant="primary" onClick={() => setMedia(null)}>
              Done
            </Button>
          }
        >
          <MediaInventory
            label={
              media.kind === "cover"
                ? "Proposal cover"
                : media.kind === "banner"
                  ? "Day banner"
                  : media.kind === "day"
                    ? "Day image"
                    : "Service image"
            }
            value={
              media.kind === "cover"
                ? p.cover
                : media.kind === "banner"
                  ? p.days.find((d) => d.id === media.dayId)?.image || ""
                  : media.kind === "day"
                    ? dayDraft?.image || ""
                    : serviceEdit && serviceEdit.service.id === media.serviceId
                      ? serviceEdit.service.image
                      : p.days
                          .find((d) => d.id === media.dayId)
                          ?.services.find((s) => s.id === media.serviceId)
                          ?.image || ""
            }
            onChange={(image) => {
              if (media.kind === "cover") update({ cover: image });
              else if (media.kind === "banner")
                updateDay(
                  media.dayId!,
                  { image },
                  image ? "Updated day banner" : "Removed day banner",
                );
              else if (media.kind === "day")
                setDayDraft((d) => ({ ...d!, image }));
              else if (
                serviceEdit &&
                serviceEdit.service.id === media.serviceId
              )
                setServiceEdit((value) => ({
                  ...value!,
                  service: { ...value!.service, image },
                }));
              else {
                const d = p.days.find((d) => d.id === media.dayId)!;
                updateDay(d.id, {
                  services: d.services.map((s) =>
                    s.id === media.serviceId ? { ...s, image } : s,
                  ),
                });
              }
            }}
          />
        </FolioDialog>
      ) : null}
      {panel === "pricing" ? (
        <PricingDialog
          p={pricedProposal(p)}
          onClose={closePanel}
          onSave={(patch) => {
            update(patch);
            setClientView(false);
            setPanel("preview");
          }}
        />
      ) : null}
      {panel === "preview" ? (
        <FolioDialog
          title={
            selectedVersion
              ? `Customer version ${selectedVersion.number}`
              : clientView
                ? "Draft client preview"
                : "Prepare the client proposal"
          }
          description={`${p.client} · ${money(breakdown.total)} total for all travelers`}
          onClose={closePanel}
          className={`pf-preview-dialog ${clientView ? "pf-preview-client" : ""}${iLayout ? ` pi-client-preview-dialog${previewDevice === "mobile" ? " is-mobile-preview" : ""}` : ""}`}
          footer={
            <>
              <Button
                onClick={() =>
                  iLayout
                    ? closePanel()
                    : clientView
                      ? setClientView(false)
                      : closePanel()
                }
              >
                {clientView ? "Back to presentation" : "Close"}
              </Button>
              <div>
                {clientView ? (
                  <Button
                    leadingIcon="download"
                    disabled={exporting || !selectedVersion}
                    onClick={async () => {
                      setExporting(true);
                      try {
                        const { downloadCustomerDocument } =
                          await import("./operations-export");
                        await downloadCustomerDocument(
                          customerPreview,
                          iLayout ? "reference" : "standard",
                        );
                        toast("Customer document downloaded", {
                          tone: "success",
                        });
                      } catch (error) {
                        toast(
                          error instanceof Error
                            ? error.message
                            : "Could not download the customer document.",
                          { tone: "danger" },
                        );
                      } finally {
                        setExporting(false);
                      }
                    }}
                  >
                    {exporting ? "Preparing…" : "Download HTML"}
                  </Button>
                ) : null}
                {clientView ? (
                  <Button
                    leadingIcon="print"
                    onClick={() =>
                      iLayout
                        ? printReferencePresentation(
                            document.querySelector<HTMLElement>(
                              ".pf-client-paper .fcp-root",
                            ),
                          )
                        : window.print()
                    }
                  >
                    Print / PDF
                  </Button>
                ) : null}
                {!clientView ? (
                  <Button
                    variant="primary"
                    leadingIcon="eye"
                    onClick={() => setClientView(true)}
                  >
                    Open client preview
                  </Button>
                ) : null}
              </div>
            </>
          }
        >
          {iLayout ? (
            <div className="pi-preview-device-bar">
              <SegmentedControl
                aria-label="Client preview device"
                value={previewDevice}
                onValueChange={(value) =>
                  setPreviewDevice(value as "desktop" | "mobile")
                }
                options={[
                  { value: "desktop", label: "Desktop", icon: "devices" },
                  { value: "mobile", label: "Mobile", icon: "phone" },
                ]}
              />
              <span>Responsive client presentation</span>
            </div>
          ) : null}
          {selectedVersion ? (
            <div className="ph-frozen-banner">
              Version {selectedVersion.number} |{" "}
              {selectedVersion.revoked
                ? "Revoked"
                : !versionAvailable(selectedVersion)
                  ? "Expired"
                  : selectedVersion.response?.status ||
                    "Awaiting local response"}{" "}
              | expires {dateLabel(selectedVersion.expires.slice(0, 10))}. This
              version is immutable; no link has been published.
            </div>
          ) : (
            <div className="ph-frozen-banner">
              Private draft |{" "}
              {breakdown.complete ? money(breakdown.total) : "Price incomplete"}
              . Drafts cannot receive customer decisions. Create a frozen
              version from Overview when ready.
            </div>
          )}
          <div className="pf-preview-layout">
            {!clientView ? (
              <section className="pf-preview-settings">
                <h3>Make the first impression count.</h3>
                <p>
                  Review the imagery, introduction, and complete quote before
                  your client decides.
                </p>
                <button
                  type="button"
                  className="pf-preview-cover"
                  onClick={() => setMedia({ kind: "cover" })}
                >
                  {p.cover ? (
                    <img src={p.cover} alt="Proposal cover" />
                  ) : (
                    <Icon name="image" size="xl" />
                  )}
                  <span>
                    <Icon name="pencil" />
                    Change cover image
                  </span>
                </button>
                <Field label="Client introduction">
                  <textarea
                    rows={5}
                    value={p.intro}
                    onChange={(e) => update({ intro: e.target.value })}
                  />
                </Field>
                <div className="pf-client-privacy">
                  <Icon name="lock" />
                  <p>
                    Supplier costs, markup, and operations notes are hidden in
                    the client document.
                  </p>
                </div>
                <small>
                  Local preview. Publishing and agency notifications are not
                  connected.
                </small>
                {previewSuggestions.length ? (
                  <aside
                    className="pf-preview-guidance"
                    aria-label="Draft suggestions"
                  >
                    <strong>Draft suggestions</strong>
                    <p>You can open client preview at any time.</p>
                    <ul>
                      {previewSuggestions.map((suggestion) => (
                        <li key={suggestion}>{suggestion}</li>
                      ))}
                    </ul>
                  </aside>
                ) : null}
              </section>
            ) : null}
            <div className="pf-client-paper">
              {iLayout ? (
                <ReferencePresentation
                  key={`${p.id}-${selectedVersion?.id || "draft"}`}
                  p={customerPreview}
                  priceComplete={!!selectedVersion || breakdown.complete}
                  compact={!clientView}
                  version={selectedVersion?.number}
                  expires={selectedVersion?.expires}
                  onDownload={async () => {
                    try {
                      const { downloadCustomerDocument } =
                        await import("./operations-export");
                      await downloadCustomerDocument(
                        customerPreview,
                        "reference",
                      );
                    } catch (error) {
                      toast(
                        error instanceof Error
                          ? error.message
                          : "Could not download the itinerary.",
                        { tone: "danger" },
                      );
                    }
                  }}
                  onDecision={
                    selectedVersion &&
                    versionAvailable(selectedVersion) &&
                    !selectedVersion.response
                      ? setDecision
                      : undefined
                  }
                  onRequestChanges={
                    selectedVersion &&
                    versionAvailable(selectedVersion) &&
                    !selectedVersion.response
                      ? () => setRequestChanges(true)
                      : undefined
                  }
                />
              ) : (
                <OperationsDocument
                  p={customerPreview}
                  priceComplete={!!selectedVersion || breakdown.complete}
                  compact={!clientView}
                  viewport="mobile"
                  onDecision={
                    selectedVersion &&
                    versionAvailable(selectedVersion) &&
                    !selectedVersion.response
                      ? setDecision
                      : undefined
                  }
                  onRequestChanges={
                    selectedVersion &&
                    versionAvailable(selectedVersion) &&
                    !selectedVersion.response
                      ? () => setRequestChanges(true)
                      : undefined
                  }
                />
              )}
            </div>
          </div>
        </FolioDialog>
      ) : null}
      <DecisionDialog
        decision={decision}
        p={customerPreview}
        showTerms
        onClose={() => setDecision(null)}
        onSave={(result) => {
          saveVersionResponse(result);
          setDecision(null);
        }}
      />
      {confirmation ? (
        <FolioDialog
          title={confirmation.title}
          description={confirmation.description}
          onClose={() => setConfirmation(null)}
          className="pf-confirm-dialog"
          footer={
            <>
              <Button onClick={() => setConfirmation(null)}>
                {confirmation.cancelLabel || "Keep it"}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  confirmation.run();
                  setConfirmation(null);
                }}
              >
                {confirmation.confirmLabel || "Remove"}
              </Button>
            </>
          }
        >
          <p>This updates the saved draft.</p>
        </FolioDialog>
      ) : null}
      {panel === "module" ? (
        <FolioDialog
          title={moduleName}
          onClose={closePanel}
          className="pf-confirm-dialog"
        >
          <p>
            This local proposal workspace is scoped to Queries. The platform's{" "}
            {moduleName.toLowerCase()} module is not connected here.
          </p>
          <Button onClick={closePanel}>Return to Queries</Button>
        </FolioDialog>
      ) : null}
      {requestChanges ? (
        <FolioDialog
          title="Request a change"
          description="Tell your travel planner what you would like to adjust."
          onClose={() => setRequestChanges(false)}
          className="pf-confirm-dialog"
          footer={
            <>
              <Button onClick={() => setRequestChanges(false)}>Cancel</Button>
              <Button variant="primary" type="submit" form="pf-change-form">
                Save change request
              </Button>
            </>
          }
        >
          <form
            id="pf-change-form"
            className="pf-day-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const name = String(data.get("name")).trim();
              const note = String(data.get("note")).trim();
              if (!name || !note) return;
              saveVersionResponse({
                status: "Changes requested",
                name,
                note,
                at: new Date().toISOString(),
              });
              setRequestChanges(false);
            }}
          >
            <Field label="Your full name">
              <input name="name" required />
            </Field>
            <Field label="What would you like to change?">
              <textarea name="note" required rows={4} />
            </Field>
            <small>
              Local preview. Your request is recorded in this browser; the
              agency has not been notified.
            </small>
          </form>
        </FolioDialog>
      ) : null}
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="pd-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function TemplatePicker({
  records,
  onChoose,
  onClose,
  isTemplate = false,
}: {
  isTemplate?: boolean;
  records: OperationalProposal[];
  onChoose: (p: OperationalProposal) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const visible = records.filter((p) =>
    `${p.title} ${p.destination}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <FolioDialog
      title={
        isTemplate ? "Use an itinerary template" : "Use an existing proposal"
      }
      description="The original stays unchanged. Copy its itinerary and adjust it for the new query."
      onClose={onClose}
      className="pf-template-dialog"
    >
      <label className="pf-search">
        <Icon name="search" />
        <input
          aria-label="Search proposal templates"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or destination"
        />
      </label>
      <div className="pf-template-list">
        {visible.map((p) => (
          <button type="button" key={p.id} onClick={() => onChoose(p)}>
            {p.cover ? <img src={p.cover} alt="" /> : <Icon name="image" />}
            <span>
              <strong>{p.title}</strong>
              <small>
                {p.destination} · {p.days.length} days · {kindFor(p)}
              </small>
            </span>
            <Icon name="arrow-right" />
          </button>
        ))}
        {!visible.length ? (
          <div className="pf-empty">
            <h3>No matching proposals</h3>
            <p>Try a different destination or create one from scratch.</p>
          </div>
        ) : null}
      </div>
    </FolioDialog>
  );
}

function PricingDialog({
  p,
  onSave,
  onClose,
}: {
  p: PlannerProposal;
  onSave: (patch: Partial<PlannerProposal>) => void;
  onClose: () => void;
}) {
  const [pricing, setPricing] = useState(p.pricing || defaultPricing);
  const [packagePrice, setPackagePrice] = useState(
    p.quotedPrice?.toString() || "",
  );
  const [terms, setTerms] = useState(p.terms);
  const [inclusions, setInclusions] = useState(p.inclusions);
  const [exclusions, setExclusions] = useState(p.exclusions);
  const priced = {
    ...p,
    pricing,
    quotedPrice: packagePrice === "" ? undefined : Number(packagePrice),
  };
  const quote = quoteBreakdown(priced);
  const services = p.days.flatMap((d, i) =>
    d.services.map((s) => ({ ...s, day: i + 1 })),
  );
  return (
    <FolioDialog
      title="Pricing & terms"
      description="Use the included service rates or set a package price. Tax and agency markup are explicit."
      onClose={onClose}
      className="pf-pricing-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            type="submit"
            form="pf-pricing-form"
            trailingIcon="arrow-right"
          >
            Save & preview
          </Button>
        </>
      }
    >
      <form
        id="pf-pricing-form"
        className="pf-pricing-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            pricing,
            quotedPrice: packagePrice === "" ? undefined : Number(packagePrice),
            terms,
            inclusions,
            exclusions,
          });
        }}
      >
        <div className="pf-pricing-controls">
          <section>
            <h3>How would you like to price this?</h3>
            <div className="pd-field-grid">
              <Field label="Package price (INR, optional)">
                <input
                  type="number"
                  min={1}
                  max={99999999}
                  value={packagePrice}
                  placeholder={String(total(p))}
                  onChange={(e) => {
                    setPackagePrice(e.target.value);
                    if (e.target.value)
                      setPricing((v) => ({ ...v, marginMode: "overall" }));
                  }}
                />
              </Field>
              <Field label="Tax (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  required
                  value={pricing.taxPercent}
                  onChange={(e) =>
                    setPricing((v) => ({
                      ...v,
                      taxPercent: Number(e.target.value),
                    }))
                  }
                />
              </Field>
              <Field label="Apply agency markup">
                <select
                  value={pricing.marginMode}
                  onChange={(e) =>
                    setPricing((v) => ({
                      ...v,
                      marginMode: e.target.value as typeof v.marginMode,
                    }))
                  }
                >
                  <option value="overall">To the whole proposal</option>
                  <option value="service" disabled={packagePrice !== ""}>
                    Per service
                  </option>
                </select>
              </Field>
              {pricing.marginMode === "overall" ? (
                <Field label="Agency markup (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    required
                    value={pricing.marginPercent}
                    onChange={(e) =>
                      setPricing((v) => ({
                        ...v,
                        marginPercent: Number(e.target.value),
                      }))
                    }
                  />
                </Field>
              ) : null}
            </div>
          </section>
          {pricing.marginMode === "service" ? (
            <section className="pf-service-margin-list">
              <h3>Markup per included service</h3>
              {services
                .filter((s) => !s.optional)
                .map((s) => (
                  <label key={s.id}>
                    <span>
                      {s.title}
                      <small>
                        Day {s.day} ·{" "}
                        {rateState(p, s) === "Unpriced"
                          ? "Rate needed"
                          : money(lineAmount(p, s))}
                      </small>
                    </span>
                    <input
                      aria-label={`Markup percent for ${s.title}`}
                      type="number"
                      required
                      min={0}
                      max={100}
                      step={0.01}
                      value={pricing.serviceMargins[s.id] || 0}
                      onChange={(e) =>
                        setPricing((v) => ({
                          ...v,
                          serviceMargins: {
                            ...v.serviceMargins,
                            [s.id]: Number(e.target.value),
                          },
                        }))
                      }
                    />
                    <span>%</span>
                  </label>
                ))}
            </section>
          ) : null}
          <section>
            <h3>Inclusions & terms</h3>
            <div className="pd-field-grid">
              <Field label="Inclusions">
                <textarea
                  rows={4}
                  value={inclusions}
                  onChange={(e) => setInclusions(e.target.value)}
                />
              </Field>
              <Field label="Exclusions">
                <textarea
                  rows={4}
                  value={exclusions}
                  onChange={(e) => setExclusions(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Payment & cancellation terms">
              <textarea
                rows={4}
                required
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
              />
            </Field>
          </section>
        </div>
        <aside className="pf-pricing-live">
          <Icon name="receipt" size="xl" />
          <h3>Your client quote</h3>
          <strong>{money(quote.total)}</strong>
          <p>For all {p.travelers} travelers</p>
          <dl>
            <div>
              <dt>Base price</dt>
              <dd>{money(quote.base)}</dd>
            </div>
            <div>
              <dt>Agency markup</dt>
              <dd>{money(quote.margin)}</dd>
            </div>
            <div>
              <dt>Tax</dt>
              <dd>{money(quote.tax)}</dd>
            </div>
          </dl>
          <small>
            Rates are example inventory prices. Confirm taxes and supplier
            availability before sharing.
          </small>
        </aside>
      </form>
    </FolioDialog>
  );
}
