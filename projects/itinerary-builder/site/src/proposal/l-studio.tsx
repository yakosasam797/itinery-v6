import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { proposalSupply } from "./v4e/edge-cases";
import { initialRoomPlans, StayRoomsEditor, withRoomPlans, type RoomPlans } from "./v4e/stay-rooms-editor";
import { Button as DSButton, Checkbox as DSCheckbox, ConfirmDialog, EmptyState, FormGrid as DSFormGrid, IconButton as DSIconButton, Menu, Modal, PageHeader, Panel as DSPanel, SelectField, TabBar, TextArea, TextField as DSTextField, TimeField } from "@paryatech/ui";
import * as Dialog from "@radix-ui/react-dialog";
import { useMediaQuery } from "../../../src/hooks";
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
import { ItineraryV3Shell as AppShell } from "./itinerary-v3-shell";
import { DecisionDialog } from "./direction-studio";
import { ServiceInspector } from "./operations-forms";
import {
  LSetupForm as SetupForm,
  LSettings,
  LOverview,
  LCosting,
  LInventory,
  LBookings,
} from "./l-panels";
import { addInventoryLine } from "./l-inventory";
import {
  applyBaliPlan,
  applyV4BaliPlan,
  createDraftBooking,
  versionFingerprint,
} from "./l-model";
import {
  publishVersion,
  syncResponses,
  revokePublished,
  proposalRequest,
} from "./l-sharing";
import "./l.css";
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
  details,
  operations,
  proposalWorkspaceStorageKey,
  proposalForSavedVersion,
  replaceProposalVersionDraft,
  loadOperations,
  quoteFor,
  rateState,
  factsFor,
  readiness,
  freeze,
  shareableCommercialOptionIds,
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
} from "./l-model";
import "./operations.css";
import { ServicePicker } from "./l-service-picker";
import { RoomsModal } from "./v4-rooms-modal";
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
import QueryPipeline from "./l-query-pipeline";
import ItineraryTimeline from "./itinerary-timeline";
import { ProposalPreviewPage } from "./proposal-preview";
import { customerPreviewLayout } from "./customer-preview-layouts";
import { VariantContext, bVersion, isRouteFirst, isVariantAG, isVariantAH, isVariantAI, isVariantAJ, isVariantAK, isVariantAL, isVariantAM, isVariantE, isVariantG, isVariantH, isVariantJ, isVariantK, isVariantL, isVariantM, isVariantN, isVariantO, isVariantP, isVariantQ, isVariantR, isVariantS, isVariantT, useVariant } from "./variant";
import { hasProposalBookingTerms } from "./v4n/n-terms-model";
import { acrossRajasthanFamilyTripId, intakeMessage, isWorksheetLayout, journeySample, journeyWorkspaceLayout } from "./route-first/handoff";
import { TripRequirements } from "./route-first/intake/TripRequirements";
import { readRouteFirstDraft, watchRouteFirstDraft, writeRouteFirstDraft } from "./route-first/draft-storage";
import { OCosting } from "./v4o/costing";
import { withRajasthanRateCard } from "./v4o/demo";
import { reconcileCommercialOptions } from "./v4o/commercial";
import { removeOptionService } from "./v4j/options";
import { isOptionArrangement } from "./v4b/tiers-model";
import { V4HNewProposal } from "./v4h/new-proposal-page";
import { V4KNewProposal } from "./v4k/new-proposal-page";
import { V4LNewProposal } from "./v4l/l-new-proposal-page";
import { StayFinderPage } from "./v4g-ui/stay-finder";
import { HItinerary } from "./v4h/h-itinerary";
import { HDayEditor } from "./v4h/h-day-editor";
import { JBuilder } from "./v4j/j-builder";
import { LBuilder } from "./v4l/l-builder";
import { MBuilder } from "./v4m/m-builder";
import { MRecordSlot, isMRecordSection } from "./v4m/m-record";
import { NActivity } from "./v4n/n-activity";
import { isHiddenRajasthanExample } from "./v4g-ui/demo-proposals";
import { sameComparisonRecords } from "./v4r/demo";
import { NOverview } from "./v4n/n-overview";
import { NSettings, proposalSettingsView, type NSettingsView } from "./v4n/n-settings";
import { MHeaderActions, MHistoryButtons, useMHistory } from "./v4m/m-history";
import { SettingsVersions } from "./v4s/settings-versions";
import { appendSavedVersion, deleteVersionIssue, duplicateSavedVersion, nextProposalVersionNumber, removeSavedVersion } from "./v4s/saved-versions";
// V4 · L swaps in its day-list builder and V4 · M its one-timeline builder; J and K keep theirs.
const BuilderForVersion = (props: import("./v4j/j-builder").JBuilderProps) => isVariantM() ? <MBuilder {...props} /> : isVariantL() ? <LBuilder {...props} /> : <JBuilder {...props} />;
import { GStayPage } from "./v4g-ui/stay-page";
import { removeGStay } from "./v4g-ui/stay-actions";
import { gCards as gHotelCards } from "../vendors/g-hotels";
import { CustomerProposalPreview } from "./customer-proposal-preview";
import {
  hotelCardFor,
  hotelRateOfferings,
  hotelRatePatch,
  initialHotelRate,
} from "./hotel-rate-model";
import { BannerDayOverview } from "./banner-day-overview";
import { DayMarker, DayOverview } from "./day-overview";
import { InlineDayTitle } from "./inline-day-title";
import { DayContentFields } from "./day-content";
import { RouteSummary, RouteEditor } from "./proposal-route";
import { reconcileRouteDays, routeMatchesDays } from "./proposal-route-model";
import { orderedServices } from "./service-order";
import { withoutService, withoutDay } from "./itinerary-timeline-model";
import { LSimpleItinerary } from "./l-simple-itinerary";
import { V4Itinerary } from "./v4-itinerary";
import { V4RateEditor } from "./v4-rate-editor";
import {
  activateV4Rates,
  applicableV4Cards,
  reconcileV4Rates,
  rateCardTestHref,
  rememberTestDraft,
  rateCardFixHref,
  resolveV4Rate,
  revisionOf,
  v4RateCardUpdated,
  v4RateFor,
  type V4RateQuote,
} from "./v4-rate-quotes";
import { useSupply } from "../supply";
import { V4RecordPage } from "./v4-record-page";
import { ProposalVersionSwitcher } from "./v4q/proposal-versions";
import { V4CreateChooser, V4TripRequirements } from "./v4-trip-requirements";
import { V4Preview } from "./v4-preview";
import { unpricedServices, V4Overview } from "./v4-overview";
import { V4Activity } from "./v4-activity";
import { ServiceParticipants, V4DayEditor, type DayEditorSection } from "./v4-day-editor";
import { V4Costing } from "./v4-costing";
import { V4ProposalsList } from "./v4-proposals-list";
import { assignee, currentUser, proposalAssignment } from "./team";
import {
  commitLDay,
  copyLDay,
  editLService,
  reconcileLSelections,
} from "./l-itinerary-model";
import { inventoryOfferings } from "./l-inventory";

/**
 * V4 · J saves edits as staff type, so a burst of the same edit ("Edited Day 2") is one activity entry:
 * the latest replaces the previous when it follows within ten minutes. Other versions keep every entry.
 */
function coalesceEvents<T extends { title: string; at: string }>(events: T[], next: T): T[] {
  const last = events.at(-1);
  if (isVariantJ() && last && last.title === next.title && Date.parse(next.at) - Date.parse(last.at) < 600_000)
    return [...events.slice(0, -1), next];
  return [...events, next];
}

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
type EditService = { dayId: string; service: Service; rate?: V4RateQuote; participantIds?: string[]; roomPlans?: RoomPlans };
type CatalogSelection = { dayId: string; type: string; replaceId?: string };
function V4ServiceDialog({
  title, description, onClose, children, footer,
}: Parameters<typeof FolioDialog>[0]) {
  return (
    <Modal
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={title}
      description={description}
      footer={footer}
    >
      {children}
    </Modal>
  );
}
function V4ServicePage({ title, description, children, footer }: Parameters<typeof FolioDialog>[0]) {
  const page = useRef<HTMLElement>(null);
  useEffect(() => { page.current?.focus(); }, []);
  return <section ref={page} className="v4-proposal v4b-service-page" data-variant="B" tabIndex={-1} aria-label={title}>
    <PageHeader title={title} description={description} />
    <DSPanel footer={footer}>{children}</DSPanel>
  </section>;
}
function QSavedVersionPage({ title, description, headerActions, children, footer, mobile }: Parameters<typeof FolioDialog>[0] & {
  headerActions?: ReactNode;
  mobile?: boolean;
}) {
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    const heading = page.current?.querySelector("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    page.current?.scrollIntoView({ block: "start" });
  }, []);
  return <section ref={page} aria-label={title}
    data-round="4" className="v4-proposal q-saved-version-page" data-mobile-preview={mobile || undefined}>
    <PageHeader title={title} description={description} actions={headerActions} />
    <div className="q-saved-version-tools">{footer}</div>
    {children}
  </section>;
}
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
const readJourneyLayout = () => isVariantAG() ? "editable-worksheet" as const
  : isRouteFirst() ? journeyWorkspaceLayout(new URLSearchParams(location.search).get("journeyLayout")) : undefined;
const workspaceUiStorage = () => {
  if (isVariantAM()) return "parya.route-first.dual-view";
  if (isVariantAL()) return "parya.route-first.practical-itinerary";
  if (isVariantAK()) return "parya.route-first.direct-room-rates";
  if (isVariantAJ()) return "parya.route-first.room-worksheet";
  if (isVariantAI()) return "parya.route-first.costing";
  if (isVariantAH()) return "parya.route-first.families";
  if (isVariantAG()) return "parya.route-first.unified";
  if (isRouteFirst()) {
    const layout = readJourneyLayout();
    return isWorksheetLayout(layout) ? `parya.route-first.${layout}` : "parya.route-first";
  }
  return isVariantT() ? "parya.v4t" : isVariantS() ? "parya.v4s" : "parya.l";
};
const creationKey = (queryId: string) =>
  `${workspaceUiStorage()}.creation.${queryId || "independent"}`;

function pendingCreation(queryId: string): OperationalProposal | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(creationKey(queryId)) || "null",
    );
    return isOperationalProposal(saved) ? saved : null;
  } catch {
    return null;
  }
}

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
              <IconButton icon="x" aria-label={`Close ${title}`} variant="ghost" />
            </Dialog.Close>
          </header>
          <div className="pf-dialog-content">{children}</div>
          {footer ? <footer>{footer}</footer> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface LStudioProps {
  versionSwitcher: ReactNode;
  uiVersion?: "h" | "i" | "j" | "k" | "l";
  /** V4: pinned day rail, itinerary part tabs and assignee controls. */
  round4?: boolean;
  variantB?: boolean;
  draftSnapshot?: string | null;
}

export default function LStudio({ variantB = false, ...props }: LStudioProps) {
  return <VariantContext.Provider value={variantB ? "B" : "A"}>
    <OperationsStudio {...props} />
  </VariantContext.Provider>;
}

function OperationsStudio({ versionSwitcher, uiVersion = "l", round4 = false, draftSnapshot }: Omit<LStudioProps, "variantB">) {
  const variant = "g";
  const v4Variant = useVariant();
  const routeVersion = round4 ? (v4Variant === "B" ? bVersion() : "m") : uiVersion;
  const s = round4 && isVariantS();
  const guardHistory = round4 && isVariantT();
  const historyIndex: unknown = guardHistory ? history.state?.proposalRouteIndex : undefined;
  const routeHistory = useRef({ index: typeof historyIndex === "number" ? historyIndex : 0,
    blocked: null as number | null, approved: null as number | null });
  const storageKey = proposalWorkspaceStorageKey();
  const usesDraftDatabase = draftSnapshot !== undefined;
  const uiStorage = workspaceUiStorage();
  const templateStorage = isVariantAM() ? `${uiStorage}.templates` : "parya.proposals.l.templates";
  const iLayout = uiVersion === "i" || uiVersion === "k" || uiVersion === "l";
  const refined = iLayout || uiVersion === "j";
  const storedSupply = useSupply(round4);
  // V4 · E prices its example hotels from an in-memory supply that D and earlier never see.
  const supply = useMemo(() => {
    const base = proposalSupply(storedSupply);
    return isVariantO() ? withRajasthanRateCard(base) : base;
  }, [storedSupply]);
  const [loaded] = useState(() => loadOperations(round4 ? supply : undefined, draftSnapshot));
  const [restoredUI] = useState(() => {
    try {
      const params = new URLSearchParams(location.search);
      const revision = s && params.get("revision");
      const key = `${uiStorage}.editing.${params.get("proposal") || "new"}${revision ? "." + revision : ""}`;
      return JSON.parse(localStorage.getItem(key) || "{}");
    } catch {
      return {};
    }
  });
  const versionLock = useRef(false);
  const [storedRecords, setRecords] = useState<OperationalProposal[]>(loaded.records);
  const latestStoredRecords = useRef(storedRecords);
  latestStoredRecords.current = storedRecords;
  const reconciledRecords = useMemo(() => {
    if (!round4 || isVariantP()) return storedRecords;
    const now = new Date().toISOString();
    const next = storedRecords.map((record) => reconcileV4Rates(record, supply, now));
    return next.some((record, index) => record !== storedRecords[index]) ? next : storedRecords;
  }, [round4, storedRecords, supply]);
  const records = useMemo(() => round4
    ? reconciledRecords.map((record) => activateV4Rates(record, supply))
    : reconciledRecords, [round4, reconciledRecords, supply]);
  const [recovered, setRecovered] = useState(loaded.recovered);
  const [conflict, setConflict] = useState(false);
  const [retrySave, setRetrySave] = useState(0);
  const lastStored = useRef(draftSnapshot === undefined ? localStorage.getItem(storageKey) : draftSnapshot);
  const draftWriteQueue = useRef(Promise.resolve(false));
  const pendingDraftWrites = useRef(0);
  const draftConflict = useRef(false);
  const exportInternal = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(records, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "proposal-l-internal-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [activeId, setActiveId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("proposal"),
  );
  const [revisionId, setRevisionId] = useState(() => s ? new URLSearchParams(location.search).get("revision") : null);
  const [section, setSection] = useState<OperationTab>(() => {
    const t = new URLSearchParams(location.search).get("section");
    return operationTabs.includes(t as OperationTab)
      ? (t as OperationTab)
      : refined || (isRouteFirst() && activeId === journeySample)
        ? "Overview"
        : "Itinerary";
  });
  const [settingsView, setSettingsView] = useState(() => proposalSettingsView(new URLSearchParams(location.search).get("settings")));
  const [itineraryRequest, setItineraryRequest] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const collapseSidebarForPlace = isVariantAK();
  const collapseSidebarOnOverviewExit = isVariantAL();
  const [costingStayDay, setCostingStayDay] = useState<{ proposalId: string; dayId: string }>();
  const [journeyServiceEdit, setJourneyServiceEdit] = useState<{ proposalId: string; serviceId: string }>();
  const [costingDirty, setCostingDirty] = useState(false);
  const roomRateNavigationGuard = useRef<((run: () => void) => void) | null>(null);
  const [costingService, setCostingService] = useState<string | null>(null);
  const [routeDirty, setRouteDirty] = useState(false);
  const requirementsTrigger = useRef<HTMLElement | null>(null);
  const [previewSnapshot, setSelectedVersion] = useState<FrozenVersion | null>(
    null,
  );
  const [operationError, setOperationError] = useState("");
  const [templateSource, setTemplateSource] = useState(false);
  const [templates, setTemplates] = useState<OperationalProposal[]>(() => {
    try {
      const rows = JSON.parse(
        localStorage.getItem(templateStorage) || "[]",
      );
      return Array.isArray(rows) ? rows.filter(isOperationalProposal) : [];
    } catch {
      return [];
    }
  });
  // V4 · H New proposal: the same sample package the chooser offers while no packages are saved (stable id for the picker).
  const [samplePackage] = useState(initialOperationalProposal);
  const [serviceRate, setServiceRate] = useState<RateState>("Unpriced");
  const [serviceFacts, setServiceFacts] = useState<ServiceFacts | null>(null);
  const [serviceTargetDay, setServiceTargetDay] = useState("");
  const [serviceCopy, setServiceCopy] = useState(false);
  const [servicePosition, setServicePosition] = useState(0);
  const [serviceOrder, setServiceOrder] = useState<"chronological" | "manual">(
    "chronological",
  );

  const [query, setQuery] = useState<TravelQuery>(
    () => restoredUI.query || queries[0],
  );
  const [panel, setPanel] = useState<Panel>(restoredUI.panel || null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All queries");
  const [tab, setTab] = useState(() =>
    new URLSearchParams(location.search).get("view") === "proposals"
      ? "Proposals"
      : "Queries",
  );
  const [statusFilter, setStatusFilter] = useState("All proposals");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<OperationalProposal>(
    () => restoredUI.draft || newOperationalProposal(queries[0]),
  );
  const [creating, setCreating] = useState(restoredUI.creating ?? true);
  const [dayDraft, setDayDraft] = useState<PlannerDay | null>(
    restoredUI.dayDraft || null,
  );
  const [dayCoverOpen, setDayCoverOpen] = useState(false);
  const [dayEditorSection, setDayEditorSection] = useState<DayEditorSection>();
  const narrowDayEditor = useMediaQuery("(max-width: 767px), (max-height: 639px)");
  const dayEditorTrigger = useRef<HTMLElement | null>(null);
  const dayEditorClosing = useRef(false);
  const [dayId, setDayId] = useState<string | null>(restoredUI.dayId || null);
  const [dayPosition, setDayPosition] = useState<number>(
    restoredUI.dayPosition || 0,
  );
  const [serviceEdit, setServiceEdit] = useState<EditService | null>(null);
  const [serviceEditTab, setServiceEditTab] = useState("details");
  const [serviceEditError, setServiceEditError] = useState("");
  const [roomReview, setRoomReview] = useState<{ proposalId: string; dayId: string; catalog?: CatalogSelection; service: Service } | null>(null);
  // V4 · G: "Find a stay" (full page) and the chosen stay's record page.
  const gVersion = round4 && isVariantG() && !isVariantR();
  const [gFinder, setGFinder] = useState<{ dayId: string; replaceId?: string; destination?: string; focusCardId?: string } | null>(null);
  const [gStayId, setGStayId] = useState<string | null>(null);
  // V4 · H: the full-page day editor (a new day carries its unsaved draft in `fresh`).
  const hVersion = round4 && isVariantH();
  const [hDay, setHDay] = useState<{ dayId: string | null; block?: boolean; fresh?: PlannerDay } | null>(null);
  const gCards = useMemo(() => gVersion ? gHotelCards() : [], [gVersion]);
  const [catalog, setCatalog] = useState<CatalogSelection | null>(() => {
    try {
      const params = new URLSearchParams(location.search);
      const revision = s && params.get("revision");
      const key = `${uiStorage}.picker.${params.get("proposal")}${revision ? "." + revision : ""}`;
      return JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      return null;
    }
  });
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
    useConfirmDialog?: boolean;
    returnFocus?: () => HTMLElement | null;
  } | null>(null);
  const [decision, setDecision] = useState<"Accepted" | "Declined" | null>(
    null,
  );
  const [decisionOptionId, setDecisionOptionId] = useState<string>();
  const [saveFailure, setSaveError] = useState<"space" | "blocked" | null>(null);
  const saveError = saveFailure !== null;
  const [moduleName, setModuleName] = useState("");
  const [openIds, setOpenIds] = useState<string[]>(() => {
    if (isRouteFirst()) return activeId ? [activeId] : [];
    return round4 && records[0] ? [records[0].id] : [];
  });
  const [clientView, setClientView] = useState(false);
  const [previewLink, setPreviewLink] = useState(() => {
    const params = new URLSearchParams(location.search);
    return { id: params.get("proposal"), value: params.get("previewLayout"), trip: params.get("trip") };
  });
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [requestChanges, setRequestChanges] = useState(false);
  const [exporting, setExporting] = useState(false);
  const record = records.find((r) => r.id === activeId) || records[0];
  const workspaceVersion = s && activeId === record.id && revisionId
    ? operations(record).versions.find(({ id, commercial }) => id === revisionId && commercial?.proposal)
    : undefined;
  const p = useMemo(() => workspaceVersion
    ? activateV4Rates(proposalForSavedVersion(record, workspaceVersion), supply)
    : record, [record, supply, workspaceVersion]);
  const journeyLayout = readJourneyLayout();
  const journeyRail = Boolean(journeyLayout);
  const versionQuery = `version=${routeVersion}${isWorksheetLayout(journeyLayout) ? `&journeyLayout=${journeyLayout}` : ""}`;
  const manuallyAuthoredRoute = journeyRail || (isRouteFirst() && p.routeDayAuthoring === "manual");
  const workspaceId = workspaceVersion ? `${p.id}.${workspaceVersion.id}` : p.id;
  const activeWorkspace = useRef(workspaceId);
  activeWorkspace.current = workspaceId;
  const previewLayout = customerPreviewLayout(
    (previewLink.id === activeId ? previewLink.value : null) ?? p?.customerLayout,
    previewLink.id === activeId ? previewLink.trip : null,
  );
  useEffect(() => {
    if (activeId) {
      const key = `${uiStorage}.picker.${workspaceId}`;
      try {
        if (catalog) localStorage.setItem(key, JSON.stringify(catalog));
        else localStorage.removeItem(key);
      } catch { /* Picker state remains available in this tab. */ }
    }
  }, [catalog, activeId, uiStorage, workspaceId]);
  useEffect(() => {
    const key = `${uiStorage}.editing.${activeId ? workspaceId : "new"}`;
    try {
      if (panel === "day" || panel === "setup")
        localStorage.setItem(key, JSON.stringify({ panel, dayDraft, dayId, dayPosition, draft, creating, query }));
      else localStorage.removeItem(key);
    } catch { /* Unapplied form entries remain available in this tab. */ }
  }, [activeId, panel, dayDraft, dayId, dayPosition, draft, creating, query, uiStorage, workspaceId]);
  const inputId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const breakdown = quoteFor(p);
  const o = operations(p);
  const qVersionControls = round4 && isVariantQ();
  const r = round4 && isVariantR();
  const selectedVersion = qVersionControls && previewSnapshot
    ? o.versions.find(({ id }) => id === previewSnapshot.id) ?? previewSnapshot
    : previewSnapshot;
  const serviceType = serviceEdit?.service.type;
  const serviceEditorPage = round4 && v4Variant === "B" && !!serviceEdit &&
    (narrowDayEditor || serviceEditTab === "rate" || serviceEditTab === "rooms" || (serviceType !== "Stay" && serviceType !== "Transfer"));
  const EditDialog = round4 ? (serviceEditorPage ? V4ServicePage : V4ServiceDialog) : FolioDialog;
  const serviceFormId = useId();
  // Preview rate inputs against the same proposed move and options that Save uses.
  const servicePatch = serviceEdit && round4
    ? editLService(p, serviceEdit.service, serviceTargetDay, servicePosition, serviceOrder)
    : undefined;
  if (servicePatch && serviceEdit?.participantIds && v4Variant === "B") {
    const id = serviceEdit.service.id;
    const selection = servicePatch.l.selections[id];
    if (selection) servicePatch.l.selections[id] = { ...selection, participantIds: serviceEdit.participantIds };
  }
  const editRate = !r && serviceEdit?.rate && servicePatch
    ? resolveV4Rate({ ...p, ...servicePatch }, serviceEdit.service, supply, serviceEdit.rate)
    : undefined;
  const latestEditCard = supply.rateCards.find(({ id }) => id === editRate?.pin?.cardId);
  const editCard = latestEditCard && editRate?.pin && revisionOf(latestEditCard, editRate.pin.revision);
  const editPin = editRate?.mode !== "manual" ? editRate?.pin : undefined;
  const savedPin = serviceEdit && p.operations?.rateQuotes?.[serviceEdit.service.id]?.pin;
  const hasTestDraft = editPin && (editPin.inputs !== savedPin?.inputs || editPin.revision !== savedPin?.revision || editPin.cardId !== savedPin?.cardId);
  const editTestHref = editPin && serviceEdit
    ? rateCardTestHref(p, serviceEdit.service, editPin.cardId, section) + (hasTestDraft ? "&testDraft=" + encodeURIComponent(serviceFormId) : "")
    : undefined;
  const showRateEditor = !!editRate && serviceEditTab === "rate";
  // V4 · E: stays get a Rooms tab (who sleeps where, room types, child beds and hotel for split nights).
  const roomsTab = round4 && isVariantE() && serviceType === "Stay" && !!editRate && editRate.mode !== "manual" && !!servicePatch;
  const editRooms = roomsTab && serviceEdit
    ? serviceEdit.roomPlans ?? initialRoomPlans({ ...p, ...servicePatch }, serviceEdit.service) : undefined;
  const tripPlanner = round4 ? assignee(o.owner) : null;
  const plannerContact = p.l?.plannerContact?.assignedTo === tripPlanner?.name ? p.l?.plannerContact : undefined;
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
    : customerDocument(p, previewLayout);
  const decisionOption = customerPreview.tiers?.find(({ id }) => id === decisionOptionId);
  const acceptedOption = selectedVersion?.commercial?.optionPricing && selectedVersion.response?.status === "Accepted"
    ? selectedVersion.document.tiers?.find(({ id }) => id === selectedVersion.response?.tierId) : undefined;
  const previewOptionCount = selectedVersion?.document.tiers?.length || 1;
  const historicalPreviewDescription = qVersionControls && selectedVersion
    ? acceptedOption
      ? `${selectedVersion.document.client} · ${acceptedOption.name} · ${money(acceptedOption.quote.total)}`
      : `${selectedVersion.document.client} · ${previewOptionCount} ${previewOptionCount === 1 ? "proposal option" : "proposal options"}`
    : undefined;
  const savedVersionPage = qVersionControls && Boolean(selectedVersion) && panel === "preview";
  const PreviewSurface = savedVersionPage ? QSavedVersionPage : FolioDialog;
  const optionResponse = selectedVersion?.commercial?.optionPricing && (requestChanges || decision === "Accepted" && !!decisionOption);
  const closeOptionResponse = () => {
    setDecision(null);
    setDecisionOptionId(undefined);
    setRequestChanges(false);
  };
  const serviceCount = p.days.reduce((sum, d) => sum + d.services.length, 0);
  const optionalCount = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.optional).length;
  const dayIndex = Math.max(
    0,
    p.days.findIndex((d) => d.id === dayId),
  );
  const isTrip = kindFor(p) === "Trip";
  const nVersion = round4 && isVariantN();
  const nTrip = nVersion && isTrip;
  const simple = isTrip && modeFor(p) === "Simple";
  const initialServiceType =
    isTrip || kindsFor(p).length > 1 ? "All types" : kindFor(p);
  useEffect(() => {
    if (reconciledRecords !== storedRecords && !recovered && !conflict) {
      setRecords((current) => current === storedRecords ? reconciledRecords : current);
    }
  }, [reconciledRecords, storedRecords, recovered, conflict]);
  const markSaveError = useCallback((error: unknown) => setSaveError(
    error instanceof DOMException && error.name === "QuotaExceededError" ? "space" : "blocked",
  ), []);
  const persistWorkspace = useCallback(async (rows: OperationalProposal[]) => {
    if (recovered || conflict) return false;
    if (usesDraftDatabase) {
      pendingDraftWrites.current++;
      const write = draftWriteQueue.current.then(async () => {
        if (draftConflict.current) return false;
        try {
          const next = JSON.stringify(rows);
          if (!await writeRouteFirstDraft(storageKey, lastStored.current, next)) {
            draftConflict.current = true;
            setConflict(true);
            return false;
          }
          lastStored.current = next;
          setSaveError(null);
          return true;
        } catch (error) {
          markSaveError(error);
          return false;
        }
      }).finally(() => { pendingDraftWrites.current--; });
      draftWriteQueue.current = write;
      return write;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== lastStored.current && !(!s && qVersionControls && sameComparisonRecords(lastStored.current, raw, r))) {
        setConflict(true);
        return false;
      }
      // The Rajasthan samples are variation-specific. Keep their saved edits when switching the Lab view.
      const hidden: OperationalProposal[] = !s && raw
        ? (JSON.parse(raw) as OperationalProposal[]).filter((record) => record && isHiddenRajasthanExample(record))
        : [];
      const next = JSON.stringify([...rows, ...hidden]);
      if (!s || next !== raw) localStorage.setItem(storageKey, next);
      lastStored.current = next;
      setSaveError(null);
      return true;
    } catch (error) {
      markSaveError(error);
      return false;
    }
  }, [recovered, conflict, qVersionControls, r, s, storageKey, usesDraftDatabase, markSaveError]);
  useEffect(() => {
    void persistWorkspace(reconciledRecords);
  }, [persistWorkspace, reconciledRecords, retrySave]);
  useEffect(() => {
    if (usesDraftDatabase) {
      let active = true;
      const checkSaved = async () => {
        try {
          await draftWriteQueue.current;
          const observed = lastStored.current;
          const saved = await readRouteFirstDraft(storageKey);
          if (active && !pendingDraftWrites.current && observed === lastStored.current && saved !== observed) {
            draftConflict.current = true;
            setConflict(true);
          }
        } catch { /* Report storage errors when opening or saving the draft. */ }
      };
      const unwatch = watchRouteFirstDraft(storageKey, () => void checkSaved());
      void checkSaved();
      return () => { active = false; unwatch(); };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || e.newValue === lastStored.current) return;
      if (!s && qVersionControls && sameComparisonRecords(lastStored.current, e.newValue, r)) {
        lastStored.current = e.newValue;
        return;
      }
      setConflict(true);
    };
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  }, [qVersionControls, r, s, storageKey, usesDraftDatabase]);
  useEffect(() => {
    heading.current?.focus();
  }, [activeId]);
  const hasCostingChanges = refined && section === "Costing" && costingDirty;
  const editingRequirements = guardHistory && panel === "setup";
  const hasRouteChanges = (panel === "route" || editingRequirements) && routeDirty;
  const guardCosting = useCallback((run: () => void) => {
    if (hasCostingChanges) {
      if (roomRateNavigationGuard.current) {
        roomRateNavigationGuard.current(run);
        return;
      }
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
    } else if (hasRouteChanges) {
      setConfirmation({
        title: editingRequirements ? "Leave unsaved trip requirements?" : "Leave unsaved route changes?",
        description: editingRequirements
          ? "Save the trip requirements to keep your changes, or discard them and continue."
          : "Save your route to keep the cities and nights, or discard your changes and continue.",
        confirmLabel: "Discard changes",
        cancelLabel: "Keep editing",
        run: () => {
          setRouteDirty(false);
          setPanel(null);
          run();
        },
      });
    } else run();
  }, [hasCostingChanges, hasRouteChanges, editingRequirements]);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("version", routeVersion);
    activeId
      ? url.searchParams.set("proposal", activeId)
      : url.searchParams.delete("proposal");
    if (refined && !activeId && tab === "Proposals") {
      url.searchParams.set("view", "proposals");
    } else {
      url.searchParams.delete("view");
    }
    url.searchParams.set("section", section);
    if (s) {
      if (workspaceVersion) url.searchParams.set("revision", workspaceVersion.id);
      else url.searchParams.delete("revision");
    }
    if (nTrip && section === "Settings" && settingsView !== "general") url.searchParams.set("settings", settingsView);
    else if (nVersion) url.searchParams.delete("settings");
    history.replaceState(guardHistory ? { ...history.state, proposalRouteIndex: routeHistory.current.index } : null, "", url);
  }, [activeId, section, routeVersion, refined, tab, nTrip, nVersion, settingsView, s, workspaceVersion, guardHistory]);
  useLayoutEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const params = new URLSearchParams(location.search);
      const nextRevision = s ? params.get("revision") : null;
      const changingWorkspace = params.get("proposal") !== activeId || nextRevision !== revisionId;
      const nextSection = params.get("section") as OperationTab;
      const index: unknown = event.state?.proposalRouteIndex;
      if (guardHistory && typeof index === "number") {
        const route = routeHistory.current;
        if (index === route.index && route.blocked !== null) {
          const target = route.blocked;
          route.blocked = null;
          event.stopImmediatePropagation();
          guardCosting(() => {
            route.approved = target;
            history.go(target - route.index);
          });
          return;
        }
        if (index !== route.index && index !== route.approved && (changingWorkspace || nextSection !== section) &&
          (hasCostingChanges || hasRouteChanges)) {
          route.blocked = index;
          // Restore the current URL before option listeners see the tentative destination.
          event.stopImmediatePropagation();
          history.go(route.index - index);
          return;
        }
        route.index = index;
        route.approved = null;
      }
      if (s && changingWorkspace) {
        setPanel(null);
        setClientView(false);
        setSelectedVersion(null);
        setCostingService(null);
        setCostingDirty(false);
        setCatalog(null);
        setRouteDirty(false);
      } else if (guardHistory && nextSection !== section) {
        if (section === "Costing") setCostingService(null);
        if (panel === "route" || panel === "setup") setPanel(null);
      }
      setActiveId(params.get("proposal"));
      setRevisionId(nextRevision);
      if (!params.get("proposal")) {
        setTab(params.get("view") === "proposals" ? "Proposals" : "Queries");
      }
      if (operationTabs.includes(nextSection)) setSection(nextSection);
      setSettingsView(proposalSettingsView(params.get("settings")));
      setRoomReview(null);
      setPreviewLink({ id: params.get("proposal"), value: params.get("previewLayout"), trip: params.get("trip") });
    };
    addEventListener("popstate", onPop, guardHistory);
    return () => removeEventListener("popstate", onPop, guardHistory);
  }, [activeId, revisionId, section, panel, s, guardHistory, guardCosting, hasCostingChanges, hasRouteChanges]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (saveError || conflict || pendingDraftWrites.current || routeDirty || (s && costingDirty)) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    addEventListener("beforeunload", guard);
    return () => removeEventListener("beforeunload", guard);
  }, [saveError, conflict, routeDirty, s, costingDirty]);
  const pushRoute = (id: string | null, next: OperationTab = section, revision: string | null | undefined = id && id === activeId ? workspaceVersion?.id : undefined) => {
    const url = new URL(location.href);
    url.searchParams.set("version", routeVersion);
    id
      ? url.searchParams.set("proposal", id)
      : url.searchParams.delete("proposal");
    url.searchParams.set("section", next);
    if (s) {
      if (url.searchParams.get("revision") !== (revision ?? null)) {
        url.searchParams.delete("previewLayout");
        url.searchParams.delete("trip");
      }
      if (revision) url.searchParams.set("revision", revision);
      else url.searchParams.delete("revision");
    }
    if (url.href === location.href) return;
    const nextIndex = routeHistory.current.index + 1;
    history.pushState(guardHistory ? { ...history.state, proposalRouteIndex: nextIndex } : null, "", url);
    if (guardHistory) routeHistory.current.index = nextIndex;
  };
  const goToList = () => {
    guardCosting(() => {
      setGFinder(null);
      setGStayId(null);
      pushRoute(null);
      setActiveId(null);
      if (s) setRevisionId(null);
    });
  };
  // V4 · M Undo / Redo (designer 2026-11-28): every edit made through update() can be stepped back and forward.
  const mHistory = useMHistory(p, (restored) => setRecords((rows) => rows.map((row) => {
    if (row.id !== restored.id) return row;
    const next = { ...restored, updated: new Date().toISOString() };
    if (!s) return next;
    const current = operations(row);
    next.operations = { ...operations(next), versions: current.versions, archived: current.archived };
    return workspaceVersion ? replaceProposalVersionDraft(row, next, workspaceVersion.id)
      : { ...next, versionDrafts: row.versionDrafts, versionSequence: row.versionSequence };
  })), workspaceId, !s || !(o.archived || recovered || conflict || saveError));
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
        nTrip ? "Restore this archived proposal from Settings before editing." : "Restore this archived proposal from Overview before editing.",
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
    if (
      patch.days ||
      patch.l ||
      patch.start ||
      ((patch.terms || patch.pricing) &&
        patch.operations?.ratesReviewed !== true)
    )
      patch = {
        ...patch,
        operations: { ...(patch.operations || o), ratesReviewed: false },
      };
    // Capture a legacy request before the itinerary reconciles its working route.
    if (round4 && isVariantQ() && p.requestedRoute === undefined && patch.requestedRoute === undefined)
      patch = { ...patch, requestedRoute: p.route ?? null };
    const nextRoute = "route" in patch ? patch.route : p.route;
    if (patch.days)
      patch = {
        ...patch,
        l: reconcileLSelections(p, patch.days, patch.l || p.l),
      };
    if (nextRoute && patch.days && !manuallyAuthoredRoute && patch.routeDayAuthoring !== "manual" && !routeMatchesDays(nextRoute, patch.days))
      patch = { ...patch, route: reconcileRouteDays(nextRoute, patch.days) };
    if (isVariantO()) {
      const next = reconcileCommercialOptions({ ...p, commercialOptions: p.commercialOptions ?? {}, ...patch });
      patch = { ...patch, commercialOptions: next.commercialOptions };
    }
    if (isVariantM()) mHistory.record(p);
    setRecords((rows) => rows.map((row) => {
      if (row.id !== p.id) return row;
      const previous = workspaceVersion ? proposalForSavedVersion(row, workspaceVersion) : row;
      const current = operations(previous);
      const changedOps = { ...(patch.operations ?? current), ...(s && { versions: current.versions }) };
      const next: OperationalProposal = {
        ...previous,
        ...patch,
        status: "Draft",
        updated: new Date().toISOString(),
        operations: {
          ...changedOps,
          events: coalesceEvents(changedOps.events, event(title, "", nVersion ? currentUser.name : operations(previous).owner)),
        },
      };
      return workspaceVersion ? replaceProposalVersionDraft(row, next, workspaceVersion.id) : next;
    }));
  };
  const selectSection = (next: OperationTab, settings: NSettingsView = "general") => {
    const run = () => {
      setGFinder(null);
      setGStayId(null);
      if (next !== "Costing") setCostingService(null);
      setRoomReview(null);
      if (panel === "route") {
        setPanel(null);
        setRouteDirty(false);
      }
      pushRoute(activeId, next);
      setSection(next);
      if (collapseSidebarOnOverviewExit && section === "Overview" && next !== section) {
        setSidebarCollapsed(true);
      }
      setSettingsView(settings);
      if (next === "Preview") {
        setSelectedVersion(null);
        setClientView(false);
        setPanel(iLayout || r ? null : "preview");
      }
    };
    if (next !== section) guardCosting(run);
    else run();
  };
  const prepareVersion = () => {
    const frozen = freeze(p, round4 ? previewLayout : undefined);
    const candidate = s ? {
      ...frozen, number: nextProposalVersionNumber(record),
      parentVersionId: workspaceVersion?.id ?? frozen.parentVersionId,
    } : frozen;
    const prior = o.versions.at(-1);
    const fingerprint = versionFingerprint(candidate, s);
    const reusable = s ? [...o.versions].reverse().find((version) =>
      (!workspaceVersion || version.parentVersionId === workspaceVersion.id || version.id === workspaceVersion.id) &&
      !version.revoked && !version.response && versionAvailable(version) &&
      versionFingerprint(version, true) === fingerprint)
      : prior && !prior.revoked && !prior.response && (!r || versionAvailable(prior)) &&
        versionFingerprint(prior) === fingerprint ? prior : undefined;
    return { version: reusable ?? candidate, reusable: Boolean(reusable) };
  };
  const createVersion = async (openPreview = true) => {
    if (versionLock.current) return;
    if (recovered || conflict || saveError) {
      setOperationError(
        "Save this workspace and resolve competing edits before creating a customer version.",
      );
      return;
    }
    if (s && !canSaveWorkspace()) return;
    try {
      const { version: v, reusable } = prepareVersion();
      if (reusable) {
        if (openPreview) previewVersion(v);
        else if (s) toast(`Version ${v.number} is already saved`, { tone: "success" });
        return;
      }
      versionLock.current = true;
      if (s) {
        if (!await persistSavedVersionChange(appendSavedVersion(record, v), `Saved Version ${v.number}`)) return;
        if (openPreview) previewVersion(v);
        else toast(`Version ${v.number} saved`, { tone: "success" });
        return;
      }
      update(
        {
          operations: {
            ...o,
            versions: [
              ...o.versions.map((old) =>
                old.response?.status === "Accepted" || (isVariantO() && old.share)
                  ? old
                  : { ...old, supersededBy: v.id },
              ),
              v,
            ],
          },
        },
        `Created frozen customer version ${v.number}`,
      );
      for (const old of o.versions)
        if (!isVariantO() && old.share && !old.response)
          void revokePublished(old).catch((e) => setOperationError(String(e)));
      setOperationError("");
      if (openPreview) previewVersion(v);
    } catch (e) {
      setOperationError(
        e instanceof Error ? e.message : "Cannot create a customer version.",
      );
    } finally {
      if (versionLock.current) setTimeout(() => { versionLock.current = false; }, 500);
    }
  };
  const canSaveWorkspace = () => {
    if (costingDirty || routeDirty) {
      setOperationError(costingDirty ? "Save or close the cost editor first." : "Save or close the route editor first.");
      return false;
    }
    return !o.archived && !recovered && !conflict;
  };
  const saveWorkspace = async () => {
    if (!canSaveWorkspace() || !await persistWorkspace(reconciledRecords)) return;
    setOperationError("");
    toast("Proposal saved", { tone: "success" });
  };
  const persistSavedVersionChange = async (next: OperationalProposal, log: string) => {
    const current = operations(next);
    const records = latestStoredRecords.current.map((row) => row.id === next.id ? {
      ...next,
      operations: { ...current, events: coalesceEvents(current.events, event(log, "", currentUser.name)) },
    } : row);
    if (usesDraftDatabase) {
      // Commit to the working copy before waiting so a later edit starts from it.
      // A rejected write leaves that copy available to Retry save and the backup.
      flushSync(() => setRecords(records));
      if (!await draftWriteQueue.current) return false;
    } else {
      if (!await persistWorkspace(records)) return false;
      latestStoredRecords.current = records;
      setRecords(records);
    }
    setOperationError("");
    return true;
  };
  const duplicateVersion = async (source: FrozenVersion) => {
    if (!canSaveWorkspace()) return;
    try {
      const copy = duplicateSavedVersion(record, source.id);
      if (await persistSavedVersionChange(appendSavedVersion(record, copy), `Duplicated Version ${source.number} as Version ${copy.number}`))
        toast(`Version ${copy.number} duplicated from Version ${source.number}`, { tone: "success" });
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Could not duplicate this version.");
    }
  };
  const deleteVersion = (source: FrozenVersion) => {
    if (!canSaveWorkspace() || deleteVersionIssue(source)) return;
    setConfirmation({
      title: `Delete Version ${source.number}?`,
      description: "This removes the saved version and any revision draft based on it. The working proposal remains available.",
      confirmLabel: "Delete version",
      cancelLabel: "Keep version",
      useConfirmDialog: true,
      returnFocus: () => document.getElementById(`saved-proposal-version-${source.id}`)
        ?? document.querySelector<HTMLElement>('[aria-label="Proposal settings sections"] [aria-current="page"]'),
      run: async () => {
        if (!canSaveWorkspace()) return;
        try {
          const latest = latestStoredRecords.current.find(({ id }) => id === record.id);
          if (!latest || operations(latest).archived) throw new Error("This proposal is no longer editable.");
          if (!await persistSavedVersionChange(removeSavedVersion(latest, source.id), `Deleted Version ${source.number}`)) return;
          if (activeWorkspace.current === `${record.id}.${source.id}`) selectWorkspaceVersion();
          toast(`Version ${source.number} deleted`, { tone: "success" });
        } catch (error) {
          setOperationError(error instanceof Error ? error.message : "Could not delete this version.");
        }
      },
    });
  };
  const updateSavedVersions = (log: string, change: (versions: FrozenVersion[]) => FrozenVersion[]) => {
    setRecords((rows) => rows.map((row) => {
      if (row.id !== p.id) return row;
      const current = operations(row);
      return { ...row, operations: {
        ...current,
        versions: change(current.versions),
        events: coalesceEvents(current.events, event(log, "", currentUser.name)),
      } };
    }));
  };
  const applyPublishedVersion = (next: FrozenVersion) => {
    const apply = (versions: FrozenVersion[]) => versions.map((old) => old.id === next.id ? { ...old, share: next.share }
      : isVariantO() && old.share && old.response?.status !== "Accepted"
        ? { ...old, supersededBy: next.id } : old);
    if (s) {
      updateSavedVersions(`Published version ${next.number}`, apply);
      setSelectedVersion((current) => current?.id === next.id ? { ...current, share: next.share } : current);
      return;
    }
    update({
      operations: {
        ...o,
        versions: o.versions.map((old) => old.id === next.id ? next
          : isVariantO() && old.share && old.response?.status !== "Accepted"
            ? { ...old, supersededBy: next.id } : old),
      },
    }, `Published version ${next.number}`);
    setSelectedVersion(next);
  };
  const shareFromPreview = async (version: FrozenVersion) => {
    if (readOnly || !canSaveWorkspace()) throw new Error("Save the proposal and resolve any competing edits before publishing.");
    const latest = latestStoredRecords.current.find(({ id }) => id === p.id);
    if (!latest || operations(latest).archived) throw new Error("This proposal is no longer editable.");
    const existing = operations(latest).versions.find(({ id }) => id === version.id);
    if (existing?.share && versionAvailable(existing)) return existing.share.url;
    if (!existing) {
      const next = appendSavedVersion(latest, version);
      if (!await persistSavedVersionChange(next, `Saved Version ${version.number}`)) throw new Error("Could not save this version. Try saving the proposal first.");
    }
    const published = await publishVersion(p, existing ?? version);
    applyPublishedVersion(published);
    return published.share!.url;
  };
  const previewVersion = (v: FrozenVersion) => {
    setSelectedVersion(v);
    setClientView(true);
    setPanel("preview");
  };
  const saveVersionResponse = async (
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
      selectedVersion.response ||
      (qVersionControls && o.archived)
    )
      return;
    if (selectedVersion.commercial?.optionPricing && response.status === "Accepted" &&
      !selectedVersion.document.tiers?.some(({ id }) => id === response.tierId)) {
      setOperationError("Choose a priced option from this customer version.");
      return;
    }
    try {
      if (selectedVersion.share)
        response = await proposalRequest(
          `${selectedVersion.share.token}/response`,
          { ...response, termsAgreed: response.status === "Accepted" },
        );
    } catch (e) {
      setOperationError(String(e));
      return;
    }
    const next = { ...selectedVersion, response };
    if (s) {
      updateSavedVersions(`Version ${next.number}: ${response.status}`, (versions) =>
        versions.map((version) => version.id === next.id && !version.response ? { ...version, response } : version));
      setSelectedVersion((current) => current?.id === next.id ? { ...current, response } : current);
      return;
    }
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
  useEffect(() => {
    const sync = async () => {
      try {
        const responses = await syncResponses(p.id);
        setRecords((rows) =>
          rows.map((record) => {
            if (record.id !== p.id) return record;
            const current = operations(record);
            let changed = false;
            const events = [...current.events];
            const versions = current.versions.map((v) => {
              const response = responses[v.id];
              if (!response || v.response) return v;
              changed = true;
              events.push(event(`Version ${v.number}: ${response.status}`, "", nVersion ? response.name : undefined));
              return { ...v, response };
            });
            return changed
              ? { ...record, operations: { ...current, versions, events } }
              : record;
          }),
        );
      } catch {
        /* Local editing remains available while server is offline. */
      }
    };
    void sync();
    addEventListener("focus", sync);
    const timer = setInterval(sync, 15000);
    return () => {
      removeEventListener("focus", sync);
      clearInterval(timer);
    };
  }, [p.id]);
  const saveTemplate = () => {
    if (recovered || conflict) {
      setOperationError("Resolve storage recovery before saving a template.");
      return;
    }
    const next = [...templates, structuredClone(p)];
    try {
      localStorage.setItem(templateStorage, JSON.stringify(next));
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
    pushRoute(proposal.id, section, null);
    setSelectedVersion(null);
    if (s) setRevisionId(null);
    setActiveId(proposal.id);
    setSettingsView("general");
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
    setDayCoverOpen(false);
    setDayEditorSection(undefined);
    setPanel(null);
    setClientView(false);
  };
  const closeTripRequirements = () => {
    setRouteDirty(false);
    closePanel();
    requestAnimationFrame(() => {
      const trigger = requirementsTrigger.current;
      (trigger?.isConnected ? trigger : document.querySelector<HTMLElement>("#q-edit-trip-requirements, #n-edit-trip-requirements"))?.focus({ preventScroll: true });
    });
  };
  const leaveSavedVersion = () => {
    setSelectedVersion(null);
    closePanel();
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-proposal-version-trigger]")?.focus());
  };
  const selectWorkspaceVersion = (version?: FrozenVersion, next: OperationTab = section) => {
    if (s && (!version || version.commercial?.proposal)) {
      guardCosting(() => {
        if (panel !== "preview" && version?.id === workspaceVersion?.id && next === section) return;
        pushRoute(activeId, next, version?.id ?? null);
        setSection(next);
        setRevisionId(version?.id ?? null);
        setSelectedVersion(null);
        setGFinder(null);
        setGStayId(null);
        setCostingService(null);
        setCostingStayDay(undefined);
        setRoomReview(null);
        setCatalog(null);
        setPreviewLink({ id: null, value: null, trip: null });
        closePanel();
        if (next !== section)
          requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-proposal-version-trigger]")?.focus());
      });
    } else if (version) {
      previewVersion(version);
    } else if (panel === "preview") leaveSavedVersion();
  };
  const renderVersionControl = (selected = workspaceVersion) => (
    <ProposalVersionSwitcher versions={o.versions} selected={selected} archived={o.archived} workspace={s}
      onSaveVersion={s && panel !== "preview" ? () => createVersion(false) : undefined}
      saveVersionDisabled={o.archived ? "Restore the proposal to save a version." : recovered || conflict || saveError
        ? "Resolve the workspace save issue first." : builderShare.blocked}
      onSelect={selectWorkspaceVersion} />
  );
  const closeRouteEditor = () => {
    setPanel(null);
    setRouteDirty(false);
    requestAnimationFrame(() =>
      document.getElementById("proposal-edit-route")?.focus(),
    );
  };
  const start = (selected: TravelQuery) => {
    if (isRouteFirst() && window.parent !== window) {
      window.parent.postMessage({ type: intakeMessage }, location.origin);
      return;
    }
    if (isVariantAK() && import.meta.env.BASE_URL === "/itinerary/") {
      const variation = isVariantAM() ? "v6-C" : isVariantAL() ? "v5-L" : "v5-K";
      const intake = new URL(`/lab/t/itinerary-builder/${variation}`, location.origin);
      intake.searchParams.set("returnTo", location.pathname + location.search);
      intake.searchParams.set("frame", "1");
      const theme = new URLSearchParams(location.search).get("theme");
      if (theme) intake.searchParams.set("theme", theme);
      location.assign(intake);
      return;
    }
    setQuery(selected);
    setTemplateSource(false);
    setPanel("choose");
    setCreating(true);
    // V4 · H: no chooser; the New proposal page asks what it starts from (blank, package or past proposal).
    if (round4 && isVariantH()) {
      const pending = pendingCreation(selected.id);
      const fresh = newOperationalProposal(selected);
      const proposal = pending || (selected.destination.trim() ? fresh : { ...fresh, title: "" });
      // Reopening resumes the same draft (the page keeps its form under this proposal's id).
      try { localStorage.setItem(creationKey(selected.id), JSON.stringify(proposal)); } catch { /* the page warns when its own draft cannot be saved */ }
      setDraft(proposal);
      setPanel("setup");
    }
  };
  const startBlank = () => start({
    ...queries[0], id: "", client: "", initials: "", destination: "", start: new Date().toISOString().slice(0, 10), budget: 0, note: "",
  });
  const beginSetup = (proposal: OperationalProposal, isNew = true) => {
    if (!isNew && isVariantAG()) requirementsTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (isNew && v4Variant === "B" && /^unnamed caller$/i.test(proposal.client.trim())) {
      const trip = details(proposal);
      proposal = { ...proposal, client: "", l: { ...trip,
        travellers: trip.travellers.map((person) => /^unnamed caller$/i.test(person.name.trim()) ? { ...person, name: "" } : person),
        preferences: trip.preferences.replace(/ with unnamed caller(?=\.)/gi, ""),
      } };
    }
    if (isNew) {
      try {
        localStorage.setItem(creationKey(query.id), JSON.stringify(proposal));
      } catch {
        setOperationError(
          "The new requirements draft could not be saved. Free browser storage before leaving.",
        );
        return;
      }
    }
    setDraft(proposal);
    setCreating(isNew);
    setPanel("setup");
  };
  const manageOptions = () => {
    beginSetup(p, false);
    requestAnimationFrame(() => document.getElementById("v4b-options")?.scrollIntoView({ block: "start" }));
  };
  const saveRequirements = (next: OperationalProposal) => {
    if (isRouteFirst() && !creating && (next.start !== p.start
      || JSON.stringify(next.requestedRoute ?? p.route) !== JSON.stringify(p.requestedRoute ?? p.route))) {
      setOperationError("To change dates or stops, use Route in the itinerary.");
      return;
    }
    const saved: OperationalProposal = {
      ...next,
      ...(!creating && manuallyAuthoredRoute && { route: p.route }),
      ...(isVariantO() && { commercialOptions: next.commercialOptions ?? {} }),
      queryId: creating ? query.id || undefined : p.queryId,
      operations: creating
        ? {
            ...operations(next),
            events: [
              ...operations(draft).events,
              event("Created proposal requirements", "", nVersion ? currentUser.name : undefined),
            ],
          }
        : operations(next),
    };
    if (recovered || conflict) {
      setOperationError(
        "Resolve storage recovery before creating a proposal.",
      );
      return;
    }
    if (creating) {
      setRecords((rows) => [saved, ...rows]);
      localStorage.removeItem(creationKey(query.id));
      localStorage.removeItem(`${uiStorage}.editing.new`);
    } else {
      if (round4 && isVariantAG()) {
        const { days, ...requirements } = saved;
        update(days === p.days ? requirements : { ...requirements, days }, "Saved trip requirements", false);
        closeTripRequirements();
        return;
      }
      update(saved, "Saved trip details");
      if (round4 && isVariantQ()) {
        closePanel();
        selectSection("Overview");
        requestAnimationFrame(() => document.getElementById("q-edit-trip-requirements")?.focus({ preventScroll: true }));
        return;
      }
    }
    setSection(round4 ? "Overview" : "Itinerary");
    open(saved);
  };
  const editDay = (d: PlannerDay, openCover = false) => {
    if (round4) {
      dayEditorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dayEditorClosing.current = false;
    }
    setDayEditorSection(undefined);
    setDayCoverOpen(openCover);
    setDayId(d.id);
    setDayPosition(p.days.findIndex((day) => day.id === d.id));
    setDayDraft(structuredClone(d));
    setPanel("day");
  };
  const openV4Day = (trigger: HTMLButtonElement, day?: PlannerDay) => {
    if (day) editDay(day);
    else {
      setDayEditorSection(undefined);
      setDayCoverOpen(false);
      setDayId(null);
      const location = p.days.at(-1)?.location || p.destination;
      setDayDraft({ ...newDay(location), title: location });
      setPanel("day");
    }
    dayEditorTrigger.current = trigger;
    dayEditorClosing.current = false;
  };
  const copyDay = (day: PlannerDay) => {
    if (simple) {
      update(copyLDay(p, day), "Copied itinerary day");
      return;
    }
    const index = p.days.findIndex(({ id }) => id === day.id);
    const copy = {
      ...structuredClone(day),
      id: uid(),
      services: day.services.map((service) => ({ ...service, id: uid() })),
    };
    const rates = { ...o.rates };
    const facts = { ...o.facts };
    day.services.forEach((service, i) => {
      const id = copy.services[i].id;
      const fact = factsFor(p, service, index + 1);
      rates[id] = rateState(p, service);
      facts[id] = { ...fact, startDay: fact.startDay + 1, endDay: fact.endDay + 1, confirmation: "To confirm" };
    });
    update({
      days: [...p.days.slice(0, index + 1), copy, ...p.days.slice(index + 1)],
      operations: { ...o, rates, facts, ratesReviewed: false },
    }, "Copied itinerary day");
  };
  const removeV4Day = (day: PlannerDay) => setConfirmation({
    title: "Remove this day?",
    description: p.days.length === 1
      ? "This removes the day’s story, cover and services, leaving a blank day. Saved customer versions stay unchanged."
      : "This removes the day’s story, cover and services. Following dates shift earlier. Saved customer versions stay unchanged.",
    confirmLabel: "Remove day",
    cancelLabel: "Keep day",
    useConfirmDialog: true,
    run: () => {
      const patch = withoutDay(p, day.id);
      update(patch, "Removed itinerary day", false);
      const index = p.days.findIndex(({ id }) => id === day.id);
      const next = patch.days?.[Math.min(index, (patch.days?.length ?? 1) - 1)];
      if (next) requestAnimationFrame(() => document.getElementById(`v4-edit-day-${next.id}`)?.focus());
    },
  });
  const editService = (d: PlannerDay, s: Service, startRate = false, source = p) => {
    setServiceTargetDay(d.id);
    setServiceCopy(false);
    setServicePosition(
      orderedServices(d.services, d.serviceOrder).findIndex(
        (x) => x.id === s.id,
      ),
    );
    setServiceOrder(d.serviceOrder || "chronological");
    setServiceRate(rateState(source, s));
    setServiceFacts(
      factsFor(source, s, source.days.findIndex((day) => day.id === d.id) + 1),
    );
    setServiceEdit({ dayId: d.id, service: structuredClone(s), rate: r ? undefined : v4RateFor(source, s) });
    setServiceEditTab(startRate && !r ? "rate" : "details");
    setServiceEditError("");
  };
  const refreshServiceRate = (service: Service) => {
    const rate = v4RateFor(p, service);
    if (!rate) return;
    const next = resolveV4Rate(p, service, supply, rate, { refresh: true });
    if (next && next !== rate)
      update({
        operations: {
          ...o, ratesReviewed: false, rateQuotes: { ...o.rateQuotes, [service.id]: next },
        },
      }, `Refreshed rate card for ${service.title}`);
  };
  const addService = (offering: Service) => {
    // V4 · G: a rate-card hotel from "Add a service" opens Find a stay for that hotel instead of adding a bare line.
    const gHotel = gVersion && catalog ? gCards.find(({ id }) => offering.id === `g-hotel:${id}`) : undefined;
    if (gHotel && catalog) {
      setGFinder({ dayId: catalog.dayId, destination: gHotel.hotel.city, focusCardId: gHotel.id });
      setCatalog(null);
      return;
    }
    if (!catalog) return;
    const replaced = (v4Variant === "B" || r) && catalog.replaceId
      ? p.days.find(({ id }) => id === catalog.dayId)?.services.find(({ id }) => id === catalog.replaceId)
      : undefined;
    let current = p;
    if (catalog.replaceId)
      current = {
        ...p,
        days: p.days.map((d) => ({
          ...d,
          services: d.services.filter((s) => s.id !== catalog.replaceId),
        })),
      };
    update(
      addInventoryLine(current, replaced ? { ...offering, tierIds: replaced.tierIds, tierGroup: replaced.tierGroup } : offering,
        catalog.dayId, { preserveVendor: round4, quoteOnly: r }),
      catalog.replaceId
        ? r ? "Replaced vendor service" : "Replaced vendor service and rate"
        : "Added vendor service",
      false,
    );
    setExpanded((value) => new Set([...value, catalog.dayId]));
    setCatalog(null);
    toast(round4 && !offering.inventoryItemId ? "Service added. Enter the quote in Costing." : "Vendor service added", { tone: "success" });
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
        (s) => !s.title.trim() || !s.description.trim() ||
          (round4 ? !s.optional && rateState(p, s) === "Unpriced" : s.price <= 0),
      ),
    ) && (round4
      ? "Give every service a title and description, and price each included service."
      : "Give every service a title, description, and price above zero."),
    (round4 ? breakdown.total : amountFor(p)) <= 0 && "Set a proposal price.",
    !hasProposalBookingTerms(p) && (isVariantAG()
      ? "Add payment and cancellation terms in Proposal content."
      : "Add payment and cancellation terms."),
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
  const OverviewView = round4 ? V4Overview : LOverview;
  const CostingView = round4 ? V4Costing : LCosting;
  const ActivityView = refined ? RefinedActivity : Activity;
  const downloadPreview = async () => {
    try {
      const { downloadCustomerDocument } = await import("./operations-export");
      await downloadCustomerDocument(customerDocument(p), "reference");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not download the itinerary.", { tone: "danger" });
    }
  };
  const routeEditor =
    section === "Itinerary" && refined && isTrip && panel === "route" ? (
      <RouteEditor
        key={p.id}
        p={p}
        modal={uiVersion === "k" || uiVersion === "l"}
        disabled={o.archived || recovered || conflict || saveError}
        onDirtyChange={setRouteDirty}
        onCancel={closeRouteEditor}
        onSave={(patch) => {
          update(round4 && isVariantQ() ? { ...patch, requestedRoute: patch.route ?? null } : patch, "Updated route and dates", false);
          closeRouteEditor();
        }}
      />
    ) : null;


  const hasAlert = recovered || operationError || conflict || saveError;
  const alerts = hasAlert ? <>
    {recovered ? (
      <div className="pf-alert" role="alert">
        Saved proposal data couldn’t be read. You can download the original data before replacing it.
        <Button
          onClick={() => {
            const raw = usesDraftDatabase ? lastStored.current : localStorage.getItem(storageKey);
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
          Use sample and replace saved data
        </Button>
      </div>
    ) : null}
    {operationError ? (
      <div className={round4 ? "v4-next-step" : "pf-alert"} role="alert">
        {operationError}
        {round4
          ? <DSButton variant="tertiary" size="sm" onClick={() => setOperationError("")}>Dismiss</DSButton>
          : <Button size="sm" onClick={() => setOperationError("")}>Dismiss</Button>}
      </div>
    ) : null}
    {conflict ? (
      <div className="pf-alert" role="alert">
        Another tab changed this proposal workspace. Saving is paused to protect both copies.
        <Button onClick={exportInternal}>
          Download my internal backup
        </Button>
        <Button
          onClick={async () => {
            let raw: string | null;
            try {
              raw = usesDraftDatabase ? await readRouteFirstDraft(storageKey) : localStorage.getItem(storageKey);
            } catch {
              setOperationError("The browser couldn’t load the saved copy. Try again.");
              return;
            }
            const next = loadOperations(s ? supply : undefined, raw);
            if (next.recovered) {
              setOperationError(
                "The other saved copy is invalid; recover it before continuing.",
              );
              return;
            }
            lastStored.current = raw;
            draftConflict.current = false;
            setRecords(next.records);
            setConflict(false);
            setSaveError(null);
            setPanel(null);
          }}
        >
          Load saved copy
        </Button>
      </div>
    ) : null}
    {saveError ? (
      <div className="pf-alert" role="alert">
        {saveFailure === "space"
          ? "There isn’t enough browser storage to save the proposal. Your latest changes are still in this tab."
          : "This browser couldn’t save the proposal. Your latest changes are still in this tab."}
        <Button onClick={exportInternal}>Download internal backup</Button>
        <Button onClick={() => setRetrySave((v) => v + 1)}>
          Retry save
        </Button>
      </div>
    ) : null}
  </> : undefined;
  const builderShare = (() => {
    const shared = o.versions.slice().reverse().find((version) => version.share && !version.revoked && !version.supersededBy);
    const draft = new URL(location.href);
    draft.searchParams.set("customerPreview", "1");
    draft.searchParams.set("previewLayout", previewLayout);
    draft.searchParams.set("staff", "1");
    const eligible = isVariantO() ? shareableCommercialOptionIds(p) : [];
    const eligibleNames = (p.tiers ?? []).filter(({ id }) => eligible.includes(id)).map(({ name }) => name);
    return {
      link: shared?.share?.url,
      linkLabel: shared ? `Version ${shared.number}` : undefined,
      blocked: readiness(p)[0],
      versionDescription: eligibleNames.length && eligibleNames.length < (p.tiers?.length ?? 0)
        ? `Includes ${eligibleNames.join(", ")}. Finish costing the other options to include them.` : undefined,
      onCreateVersion: () => {
        createVersion(!isVariantO());
        if (nTrip) selectSection("Settings", s ? "sharing" : "versions");
        else selectSection("Overview");
      },
      onVersions: () => {
        if (nTrip) selectSection("Settings", s ? "sharing" : "versions");
        else selectSection("Overview");
      },
      draftLink: draft.href,
    };
  })();
  const fullPreviewHref = (() => {
    const url = new URL(location.href);
    url.searchParams.set("customerPreview", "1");
    url.searchParams.set("previewLayout", previewLayout);
    url.searchParams.set("staff", "1");
    return url.href;
  })();
  const recordMenu: import("../../../src/index").MenuItem[] = [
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
      onSelect: () => round4 ? beginSetup(p, false) : selectSection("Settings"),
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
    ];
  // V4 · M: one tab row. Overview, Costing and Activity open inside the builder, under its tabs (designer 2026-11-28).
  const mRecordBuilder = round4 && isVariantM() && isTrip && isMRecordSection(section);
  const costingInsideBuilder = mRecordBuilder && section === "Costing" && journeyLayout === "editable-worksheet" && isVariantO();
  // V4 · M ⋯ (designer 2026-11-28): every share action lives here; nothing a tab already gives (Costing, Overview's
  // travellers, the customer view, Activity) is repeated.
  // Revised 2026-11-28: Share and Preview are buttons beside ⋯ again, so ⋯ keeps only the record's own actions.
  const mRecordMenu: import("@paryatech/ui").MenuItem[] = [
    ...(isRouteFirst() && (p.id === journeySample || (isVariantAK() && p.id === acrossRajasthanFamilyTripId))
      ? [{ id: "new-proposal", label: "New proposal", icon: "plus" as const, onSelect: () => guardCosting(startBlank) }]
      : []),
    recordMenu.find(({ id }) => id === "details")!,
    ...(s ? [] : [{ id: "version", label: "Create customer version", icon: "file-check" as const, disabled: o.archived || Boolean(builderShare.blocked),
      description: builderShare.blocked ?? builderShare.versionDescription ?? "Freeze this draft so it can be shared", onSelect: builderShare.onCreateVersion }]),
    { type: "separator", id: "record-group" },
    recordMenu.find(({ id }) => id === "template")!,
    { ...recordMenu.find(({ id }) => id === "archive")!,
      ...(nTrip ? { disabled: recovered || conflict || saveError, onSelect: () => archiveProposal() } : {}) },
  ];
  const mShareMenu: import("@paryatech/ui").MenuItem[] = [
    { id: "link", label: "Copy customer link", icon: "link", disabled: !builderShare.link, description: builderShare.link ? builderShare.linkLabel : "Create a customer version first (⋯)",
      onSelect: () => void navigator.clipboard?.writeText(builderShare.link!) },
    { id: "draft", label: "Copy draft preview link", icon: "copy", description: "For your team; opens this draft", onSelect: () => void navigator.clipboard?.writeText(builderShare.draftLink) },
    { id: "versions", label: "Customer versions", icon: "history", navigates: true, onSelect: builderShare.onVersions },
  ];
  const mActions = isVariantM() ? <MHeaderActions previewHref={fullPreviewHref}
    onPreview={r ? () => selectSection("Preview") : undefined}
    save={s ? { onClick: saveWorkspace, disabled: o.archived || recovered || conflict } : undefined}
    share={s || r && section === "Preview" ? undefined : mShareMenu} /> : undefined;
  const mHistoryButtons = isVariantM() ? <MHistoryButtons canUndo={mHistory.canUndo} canRedo={mHistory.canRedo} onUndo={mHistory.undo} onRedo={mHistory.redo}
    disabled={o.archived || recovered || conflict || saveError} /> : undefined;
  const readOnly = recovered || conflict || saveError;
  const versionAwaitingResponse = selectedVersion && versionAvailable(selectedVersion) && !selectedVersion.response &&
    (!qVersionControls || !o.archived && !readOnly) ? selectedVersion : null;
  const openItinerary = () => {
    setItineraryRequest((count) => count + 1);
    selectSection("Itinerary");
  };
  const addAnotherStay = (serviceId: string) => {
    const day = p.days.find(({ services }) => services.some(({ id }) => id === serviceId));
    if (!day) return;
    setCostingStayDay({ proposalId: p.id, dayId: day.id });
    openItinerary();
  };
  const archiveProposal = () => {
    if (readOnly) return;
    const save = () => update({ operations: { ...o, archived: !o.archived } },
      o.archived ? "Restored proposal" : "Archived proposal");
    if (o.archived) save();
    else setConfirmation({
      title: "Archive this proposal?",
      description: "Archiving makes the working proposal read-only until it is restored.",
      confirmLabel: "Archive proposal",
      cancelLabel: "Keep proposal",
      useConfirmDialog: true,
      run: save,
    });
  };
  const revokeVersion = (version: FrozenVersion) => {
    setConfirmation({
      title: `Revoke version ${version.number}?`,
      description: "This customer version will stop accepting responses. Its content and history remain.",
      confirmLabel: "Revoke version",
      useConfirmDialog: s,
      run: async () => {
        try {
          await revokePublished(version);
          const revoke = (versions: FrozenVersion[]) => versions.map((old) =>
            old.id === version.id ? { ...old, revoked: new Date().toISOString() } : old);
          if (s) updateSavedVersions(`Revoked version ${version.number}`, revoke);
          else update({ operations: { ...o, versions: revoke(o.versions) } }, `Revoked version ${version.number}`);
        } catch (error) {
          setOperationError(error instanceof Error ? error.message : "Could not revoke this version.");
        }
      },
    });
  };
  const openDraftBooking = (version: FrozenVersion) => {
    try {
      const booking = createDraftBooking(p, version);
      setModuleName("Bookings");
      setPanel("module");
      toast(`Draft booking ${booking.id} ready`, { tone: "success" });
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Could not create this draft booking.");
    }
  };
  const copyVersionLink = async (version: FrozenVersion) => {
    if (!version.share) return;
    try {
      await navigator.clipboard.writeText(version.share.url);
      toast("Customer link copied", { tone: "success" });
    } catch {
      setOperationError("Could not copy the customer link. Check your clipboard permissions.");
    }
  };
  const renderLegacyOverview = (versionsOnly = false) => (
    <OverviewView versionsOnly={versionsOnly} readOnly={versionsOnly && readOnly}
      p={p}
      onDetails={() => beginSetup(p, false)}
      onTab={(next) => next === "Itinerary" && versionsOnly ? openItinerary() : selectSection(next)}
      onFreeze={createVersion}
      onFixRate={round4 ? (service) => {
        setCostingService(service.id);
        selectSection("Costing");
      } : undefined}
      onPreview={previewVersion}
      onRevise={() => {
        const next = { ...p, operations: { ...o, archived: false } };
        update(next, "Started a new working revision");
        if (versionsOnly) openItinerary();
        else selectSection("Itinerary");
      }}
      onRevoke={revokeVersion}
      onArchive={() =>
        update(
          { operations: { ...o, archived: !o.archived } },
          o.archived ? "Restored proposal" : "Archived proposal",
        )
      }
      onPlan={() => {
        try {
          update(
            round4 ? applyV4BaliPlan(p, supply) : applyBaliPlan(p),
            "Added Bali services from sample vendor inventory",
            false,
          );
        } catch (e) {
          setOperationError(String(e));
        }
      }}
      onPublish={async (v) => {
        try {
          const next = await publishVersion(p, v);
          applyPublishedVersion(next);
          if (!s || activeWorkspace.current === workspaceId) previewVersion(next);
          await navigator.clipboard.writeText(next.share!.url);
          toast("Customer link published and copied", {
            tone: "success",
          });
        } catch (e) {
          setOperationError(String(e));
        }
      }}
      onBooking={openDraftBooking}
      onTemplate={saveTemplate}
    />
  );
  const renderRecord = (children: ReactNode) => round4 ? (
    <V4RecordPage
      proposal={p}
      section={section}
      pending={unpricedServices(p).length}
      banner={workspaceVersion ? <>{alerts}<div className="v4-next-step">
        <span>Editing from <strong>Version {workspaceVersion.number}</strong>. Changes are saved in a separate draft.</span>
      </div></> : alerts}
      disabled={o.archived || recovered || conflict || saveError}
      onSection={selectSection}
      onEdit={() => beginSetup(p, false)}
      onAssign={(owner) => update({ operations: { ...o, owner } }, `Assigned to ${owner}`)}
      onAssignMembers={qVersionControls ? (names) => update(
        { operations: { ...o, ...proposalAssignment(o.owner, names) } },
        names.length ? `Assigned to ${names.join(", ")}` : "Cleared proposal assignees",
      ) : undefined}
      versionControl={qVersionControls ? renderVersionControl() : undefined}
      menu={isVariantM() ? mRecordMenu : recordMenu}
      actions={mActions}
      builder={isVariantJ() && isTrip && (section === "Itinerary" || mRecordBuilder)}
    >{children}</V4RecordPage>
  ) : (
    <>
    {refined ? (
      <RefinedHeader
        resolvedQuote={breakdown}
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
        items={recordMenu}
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
      {children}
    </>
  );

  const requirementsOpen = round4 && panel === "setup";
  const v4DayOpen = round4 && panel === "day" && dayDraft;
  const v4DayPage = Boolean(v4DayOpen && (narrowDayEditor || dayCoverOpen || dayEditorSection));
  const restoreDayTrigger = () => {
    const trigger = dayEditorTrigger.current;
    const connected = trigger?.isConnected ? trigger : trigger?.id ? document.getElementById(trigger.id) : null;
    connected?.focus();
    dayEditorTrigger.current = null;
  };
  const closeV4Day = () => {
    dayEditorClosing.current = true;
    closePanel();
    if (v4DayPage) requestAnimationFrame(restoreDayTrigger);
  };
  const dayEditorTitle = dayId ? `Edit day ${dayIndex + 1}` : "Add a day";
  const visibleDayServices = useRef<string[] | null>(null);
  const editVisibleDay = (day: PlannerDay, trigger: HTMLButtonElement) => {
    visibleDayServices.current = day.services.map(({ id }) => id);
    openV4Day(trigger, day);
  };
  const addVisibleDay = (trigger: HTMLButtonElement) => {
    visibleDayServices.current = null;
    openV4Day(trigger);
  };
  const dayContent = (day: PlannerDay, page = false) => <DayContentFields
    key={day.id}
    rateHint="Priced for your trip when saved"
    day={day}
    activities={inventoryOfferings().filter((service) => service.type === "Experience").map((service) => ({
      service, source: "Sample vendor inventory", rate: "Unpriced" as const,
    }))}
    openCover={dayCoverOpen || (page && dayEditorSection === "cover")}
    openHighlights={page && dayEditorSection === "highlights"}
    focusableSections={page}
    onImage={(image) => setDayDraft((current) => current && ({ ...current, image }))}
    onAdd={(activity) => setDayDraft((current) => current && ({
      ...current, services: [...current.services, { ...structuredClone(activity.service), id: uid() }],
    }))}
    onRemove={(id) => setDayDraft((current) => current && ({
      ...current, services: current.services.filter((service) => service.id !== id),
    }))}
  />;
  const dayEditor = v4DayOpen && <V4DayEditor
    title={dayEditorTitle}
    date={dateAt(p.start, dayId ? dayPosition : p.days.length)}
    day={v4DayOpen} editing={Boolean(dayId)} fullPage={v4DayPage} section={dayEditorSection}
    content={v4DayPage ? dayContent(v4DayOpen, true) : null}
    onExpand={setDayEditorSection}
    onChange={(patch) => setDayDraft((current) => current && ({ ...current, ...patch }))}
    onClose={closeV4Day}
    onCloseAutoFocus={(event) => {
      if (!dayEditorTrigger.current && dayEditorClosing.current) return;
      event.preventDefault();
      if (dayEditorClosing.current) restoreDayTrigger();
    }}
    onSave={() => {
      const visible = visibleDayServices.current;
      const hidden = p.days.find(({ id }) => id === dayId)?.services.filter(({ id }) => visible && !visible.includes(id)) ?? [];
      const day = hidden.length ? { ...v4DayOpen, services: [...v4DayOpen.services, ...hidden] } : v4DayOpen;
      update(commitLDay(p, day, dayId, dayPosition), "Saved itinerary day");
      closeV4Day();
    }}
  />;
  const hEditDay = hVersion && activeId && hDay ? hDay.fresh ?? p.days.find(({ id }) => id === hDay.dayId) : undefined;
  const hDayIndex = hDay?.fresh ? p.days.length : p.days.findIndex(({ id }) => id === hEditDay?.id);
  const saveHDay = (day: PlannerDay) => {
    update(commitLDay(p, day, hDay?.fresh ? null : day.id, hDayIndex), hDay?.fresh ? "Added itinerary day" : "Saved itinerary day");
    setHDay(null);
  };
  const hDayEditor = hEditDay && <HDayEditor key={hEditDay.id + (hDay?.block ? "+line" : "")} proposal={p} day={hEditDay}
    index={hDayIndex} isNew={Boolean(hDay?.fresh)} addLine={hDay?.block}
    activities={inventoryOfferings().filter((service) => service.type === "Experience")}
    disabled={o.archived || recovered || conflict || saveError}
    onCancel={() => setHDay(null)}
    onSave={(day) => {
      saveHDay(day);
      requestAnimationFrame(() => document.getElementById(`h-day-${day.id}`)?.scrollIntoView({ block: "start" }));
    }}
    onSaveAndFindStay={(day) => { saveHDay(day); setGFinder({ dayId: day.id }); }} />;
  const participants = serviceEdit && round4 && v4Variant === "B" && <ServiceParticipants
    proposal={p} service={serviceEdit.service}
    ids={serviceEdit.participantIds ?? (editRate?.options?.kind === "activity" ? editRate.options.participantIds : undefined)
      ?? p.l?.selections[serviceEdit.service.id]?.participantIds ?? []}
    roomIds={editRate?.options?.kind === "stay" ? editRate.options.roomIds : undefined}
    price={editPin?.result.status === "priced" ? editPin.result.sellEstimate ?? undefined : undefined}
    onRooms={() => setRoomReview({ proposalId: p.id, dayId: serviceTargetDay, service: serviceEdit.service })}
    onChange={(participantIds) => setServiceEdit((current) => {
      if (!current) return current;
      const rate = current.rate;
      return {
        ...current, participantIds,
        rate: rate?.options?.kind === "activity" ? { ...rate, options: { ...rate.options, participantIds } } : rate,
      };
    })}
  />;
  const savedOpenRecords = records.filter((record) => openIds.includes(record.id))
    .map((record) => ({ id: record.id, title: record.title, reference: record.queryId || undefined }));
  if (requirementsOpen && creating) savedOpenRecords.push({ id: draft.id, title: "New proposal", reference: query.id || undefined });

  const renderCosting = (headerActions?: ReactNode) => <OCosting key={workspaceId} p={p} supply={supply}
    disabled={o.archived || recovered || conflict || saveError}
    initialServiceId={costingService ?? undefined} onPatch={update} onItinerary={openItinerary}
    directCosting={journeyRail} worksheet={isWorksheetLayout(journeyLayout)} compactWorksheet={journeyLayout === "editable-worksheet"}
    headerActions={headerActions}
    onEditJourneyService={isRouteFirst() && !journeyRail ? (serviceId) => {
      setJourneyServiceEdit({ proposalId: p.id, serviceId });
      selectSection("Itinerary");
    } : undefined}
    onAddAnotherStay={r && isTrip ? addAnotherStay : undefined} onDirtyChange={s ? setCostingDirty : undefined}
    roomRateNavigationGuard={isVariantAI() ? roomRateNavigationGuard : undefined} />;

  return (
    <AppShell
      proposal={round4 ? p : undefined}
      sidebarCollapsed={collapseSidebarForPlace ? sidebarCollapsed : undefined}
      onSidebarCollapsedChange={collapseSidebarForPlace ? setSidebarCollapsed : undefined}
      activeNavId={activeId || tab === "Proposals" ? "itinerary-proposals" : filter === "All queries" ? "queries" : `itinerary-${filter}`}
      onNavigate={navigate}
      records={savedOpenRecords}
      activeRecordId={requirementsOpen && creating ? draft.id : activeId}
      onOpenRecord={(id) => { const record = records.find((r) => r.id === id); if (record) open(record); }}
      onCloseRecord={(id) => {
        if (requirementsOpen && creating && id === draft.id) closePanel();
        else setOpenIds((ids) => ids.filter((value) => value !== id));
      }}
      onSearch={() => { goToList(); requestAnimationFrame(() => (document.getElementById(inputId) || document.querySelector<HTMLElement>('[aria-label="Query controls"] input'))?.focus()); }}
      breadcrumbs={[
        { label: "Sales" },
        ...(refined && (activeId || tab === "Proposals")
          ? [
              ...(round4 ? [{ label: "Queries", href: `${location.pathname}?${versionQuery}` }] : []),
              {
                label: "Proposals",
                href: `${location.pathname}?${versionQuery}&view=proposals`,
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
              { label: "Queries", href: `${location.pathname}?${versionQuery}` },
            ]),
        ...(requirementsOpen ? [{ label: creating ? "New proposal" : isVariantQ() ? "Edit trip requirements" : "Edit trip details" }]
          : activeId ? (round4 ? (isVariantJ() && !records.some((r) => r.id === activeId) ? [] : [{ label: p.title }]) : [{ label: activeQuery.id }, { label: "Proposal" }]) : []),
        ...(v4DayPage ? [{ label: dayEditorTitle }] : []),
        ...(savedVersionPage ? [{ label: "Customer preview" }] : []),
        ...(hEditDay ? [{ label: hDay?.fresh ? "New day" : `Day ${hDayIndex + 1}` }] : []),
        ...(gVersion && activeId && gFinder ? [{ label: gFinder.replaceId ? "Find another stay" : "Find a stay" }]
          : gVersion && activeId && gStayId && p.gStays?.[gStayId] ? [{ label: p.gStays[gStayId].offer.hotel.name }] : []),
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
      {!serviceEditorPage && !savedVersionPage && <div
        data-round={round4 ? "4" : undefined}
        className={round4 ? "v4-proposal" : `pf-workspace pg-shell${refined ? " pi-shell" : ""}${uiVersion === "j" ? " pj-shell" : ""}${uiVersion === "k" || uiVersion === "l" ? " pk-shell" : ""}${iLayout && activeId && section === "Preview" ? " pi-presentation-workspace" : ""}`}
      >
        {(!round4 || !activeId) && alerts}
        {hDayEditor ? hDayEditor : gVersion && activeId && gFinder ? (
          <StayFinderPage key={gFinder.dayId + (gFinder.replaceId ?? "")} proposal={p} dayId={gFinder.dayId} replaceId={gFinder.replaceId}
            destination={gFinder.destination} focusCardId={gFinder.focusCardId}
            rateCards={gCards} onCancel={() => setGFinder(null)}
            onSave={(next, message, serviceId) => {
              update(next, message, false);
              setGFinder(null);
              if (serviceId) {
                setExpanded((value) => new Set([...value, gFinder.dayId]));
                toast(message, { tone: "success" });
              }
            }} />
        ) : gVersion && activeId && gStayId ? (
          <GStayPage key={gStayId} proposal={p} serviceId={gStayId} disabled={o.archived || recovered || conflict || saveError}
            onBack={() => setGStayId(null)}
            onFindAnother={() => {
              const record = p.gStays?.[gStayId];
              setGStayId(null);
              if (record) setGFinder({ dayId: record.requirement.dayId, replaceId: gStayId });
            }}
            onRemove={() => setConfirmation({
              title: `Remove ${p.gStays?.[gStayId]?.offer.hotel.name ?? "this stay"}?`,
              description: "This removes the stay, its room allocation and the hotel's status. The saved requirement stays for the next search.",
              confirmLabel: "Remove stay",
              cancelLabel: "Keep stay",
              run: () => {
                const day = p.days.find(({ services }) => services.some(({ id }) => id === gStayId));
                update(removeGStay(day ? { ...p, ...withoutService(p, day.id, gStayId) } : p, gStayId), "Removed stay");
                setGStayId(null);
              },
            })}
            onSave={(next, message) => update(next, message, false)} />
        ) : v4DayPage ? dayEditor : requirementsOpen && !creating && isVariantAG() ? (
          <TripRequirements key={draft.id} proposal={draft} familyIntake={isVariantAH()} onDirtyChange={setRouteDirty}
            onCancel={() => guardCosting(closeTripRequirements)} onSave={saveRequirements} />
        ) : requirementsOpen && ((creating && isVariantL()) || isVariantQ()) ? (
          <V4LNewProposal key={draft.id} initial={draft} editing={!creating} packages={templates.length ? templates : [samplePackage]} pastProposals={records}
            customers={[...new Set([...queries.map(({ client }) => client), ...records.map(({ client }) => client)].map((name) => name.trim()).filter(Boolean))]}
            copy={(source, kind) => copyProposal(source, query, kind)}
            onDirtyChange={guardHistory && !creating ? setRouteDirty : undefined}
            onCancel={closePanel} onCreate={saveRequirements} />
        ) : requirementsOpen && creating && isVariantK() ? (
          <V4KNewProposal key={draft.id} initial={draft} packages={templates.length ? templates : [samplePackage]} pastProposals={records}
            customers={[...new Set([...queries.map(({ client }) => client), ...records.map(({ client }) => client)].map((name) => name.trim()).filter(Boolean))]}
            copy={(source, kind) => copyProposal(source, query, kind)}
            onCancel={closePanel} onCreate={saveRequirements} />
        ) : requirementsOpen && creating && isVariantH() ? (
          <V4HNewProposal key={draft.id} initial={draft} packages={templates.length ? templates : [samplePackage]} pastProposals={records}
            customers={[...new Set([...queries.map(({ client }) => client), ...records.map(({ client }) => client)].map((name) => name.trim()).filter(Boolean))]}
            copy={(source, kind) => copyProposal(source, query, kind)}
            onCancel={closePanel} onCreate={saveRequirements} />
        ) : requirementsOpen ? (
          <V4TripRequirements key={draft.id} initial={draft} creating={creating} onCancel={closePanel} onSave={saveRequirements} />
        ) : !activeId && refined && tab === "Queries" ? (
          <QueryPipeline
            round4={round4}
            category={filter}
            onCategory={setFilter}
            inputId={inputId}
            onStart={start}
            onLatest={() => open(records[0])}
            onProposals={round4 ? () => navigate("proposals") : () => {
              setTab("Proposals");
              setFilter("All queries");
            }}
          />
        ) : !activeId && round4 ? (
          <V4ProposalsList records={records} onOpen={open} onCreate={startBlank} />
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
        ) : !records.some((r) => r.id === activeId) && isVariantJ() ? (
          <EmptyState variant="error" icon="search" title="Proposal not found" headingLevel={2}
            description="This proposal may have been removed, or it was made in another browser. No other proposal was opened."
            action={<DSButton variant="primary" leadingIcon="arrow-left" onClick={goToList}>Back to proposals</DSButton>} />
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
          renderRecord(<>
            <MRecordSlot on={mRecordBuilder}>
            {section === "Overview" && (nTrip ? (
              <NOverview proposal={p} disabled={readOnly || o.archived}
                onItinerary={openItinerary} onCosting={() => selectSection("Costing")}
                onEditRequirements={() => beginSetup(p, false)} />
            ) : renderLegacyOverview())}
            {section === "Costing" && isVariantO() ? !costingInsideBuilder && renderCosting() : section === "Costing" && refined ? (
              <CostingView
                key={`${p.id}-${costingService || "all"}`}
                p={p}
                initialServiceId={costingService}
                onEditRateCard={round4 ? (s) => editService(p.days.find((day) => day.services.includes(s))!, s, true) : undefined}
                onPatch={update}
                onTab={selectSection}
                onDirtyChange={setCostingDirty}
                onManageOptions={round4 && v4Variant === "B" ? manageOptions : undefined}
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
            {section === "Settings" && !nTrip ? (
              <LSettings
                key={p.id}
                p={p}
                onPatch={update}
                onBack={refined ? () => selectSection("Overview") : undefined}
              />
            ) : null}
            {section === "Activity" ? (
              nVersion ? <NActivity key={workspaceId} proposal={p} disabled={readOnly || o.archived} />
                : round4 ? <V4Activity key={p.id} proposal={p} /> : uiVersion === "j" ? (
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
              round4 ? (
                <V4Preview
                  key={workspaceId}
                  source={p}
                  proposal={r && selectedVersion ? customerDocument(p, previewLayout) : customerPreview}
                  complete={breakdown.complete}
                  layout={previewLayout}
                  onLayout={(value) => {
                    const url = new URL(location.href);
                    url.searchParams.delete("previewLayout");
                    url.searchParams.delete("trip");
                    history.replaceState(history.state, "", url);
                    setPreviewLink({ id: activeId, value: null, trip: null });
                    update({ customerLayout: value }, "Changed customer template", false);
                  }}
                  planner={tripPlanner ? { name: tripPlanner.name, phone: plannerContact?.phone ?? "", email: plannerContact?.email ?? "" } : undefined}
                  disabled={o.archived || recovered || conflict || saveError}
                  waitForDraftSave={usesDraftDatabase ? () => draftWriteQueue.current : undefined}
                  onShare={r && !s ? () => createVersion() : undefined}
                  share={s ? {
                    prepare: () => {
                      const issue = readiness(p)[0];
                      return issue ? { issue } : { version: prepareVersion().version };
                    },
                    publish: shareFromPreview,
                  } : undefined}
                  onSaveCover={(coverEditor) => update({ coverEditor }, "Updated customer cover", false)}
                  onSave={(contact) => update({ ...(tripPlanner ? {
                    l: { ...details(p), plannerContact: { ...contact, assignedTo: tripPlanner.name } },
                  } : {}) }, "Updated proposal presentation")}
                />
              ) : iLayout ? (
                <ProposalPreviewPage
                  p={p}
                  document={customerDocument(p)}
                  complete={breakdown.complete}
                  suggestions={previewSuggestions}
                  onCover={() => setMedia({ kind: "cover" })}
                  onIntroduction={(value) => update({ intro: value })}
                  onVersions={() => selectSection("Overview")}
                  onDownload={downloadPreview}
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
            </MRecordSlot>
            {section === "Itinerary" &&
            refined &&
            isTrip &&
            panel === "route" &&
            uiVersion !== "k" &&
            uiVersion !== "l" ? (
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
            ) : (section === "Itinerary" || mRecordBuilder) && round4 && isVariantJ() && isTrip ? (
              <BuilderForVersion
                key={workspaceId}
                onOpenPlacePanel={collapseSidebarForPlace ? () => setSidebarCollapsed(true) : undefined}
                record={isVariantM() ? { section, onSection: selectSection } : undefined}
                onBeforeOptionChange={isWorksheetLayout(journeyLayout) && section === "Costing" ? guardCosting : undefined}
                renderCosting={costingInsideBuilder ? renderCosting : undefined}
                history={mHistoryButtons}
                itineraryRequest={nTrip ? itineraryRequest : undefined}
                editJourneyServiceId={journeyServiceEdit?.proposalId === p.id ? journeyServiceEdit.serviceId : undefined}
                onEditJourneyServiceOpened={() => setJourneyServiceEdit(undefined)}
                addStayDayId={costingStayDay?.proposalId === p.id ? costingStayDay.dayId : undefined}
                onAddStayOpened={() => setCostingStayDay(undefined)}
                settings={nTrip ? {
                  render: (openTerms, cover) => (
                    <NSettings key={workspaceId} proposal={p} disabled={readOnly || o.archived}
                      view={settingsView} onNavigate={setSettingsView}
                      cover={cover} versions={s ? <SettingsVersions versions={o.versions} disabled={readOnly || o.archived}
                        onOpen={(version) => selectWorkspaceVersion(version, "Overview")} onDuplicate={duplicateVersion} onDelete={deleteVersion}
                        onReview={previewVersion} onCopyLink={copyVersionLink} onRevoke={revokeVersion} onBooking={openDraftBooking} />
                        : settingsView === "versions" ? renderLegacyOverview(true) : undefined}
                      onSaveGeneral={({ title, owner, assignees }) => update({
                        title,
                        operations: { ...o, ...(assignees ? proposalAssignment(o.owner, assignees) : { owner }) },
                      }, "Updated proposal details")}
                      onEditRequirements={() => beginSetup(p, false)} onTerms={openTerms}
                      onSaveExpiry={(expiryDays) => update({ operations: { ...o, expiryDays } }, "Updated quote validity")}
                      canRestore={!readOnly} onArchive={archiveProposal} />
                  ),
                } : undefined}
                p={p}
                disabled={o.archived || recovered || conflict || saveError}
                layout={previewLayout}
                activities={inventoryOfferings().filter((service) => service.type === "Experience")}
                onPatch={update}
                onAdd={(type, dayId) => setCatalog({ dayId, type })}
                onFindStay={(dayId) => { if (!r) setGFinder({ dayId }); }}
                onEdit={(day, service) => !r && p.gStays?.[service.id] ? setGStayId(service.id) : editService(day, service)}
                onEditFork={(source, day, service) => editService(day, service, false, source)}
                commercialSupply={isVariantO() ? supply : undefined}
                onOpenCostingService={(id) => { setCostingService(id); selectSection("Costing"); }}
                onRemove={(d, s) => setConfirmation({
                  title: `Remove ${s.title}?`,
                  description: isVariantO() && (!isVariantAL() || isOptionArrangement(s))
                    ? "This removes the service and its draft pricing from the selected option."
                    : "This removes the service and its draft pricing from the itinerary. Saved customer versions keep their original content.",
                  confirmLabel: "Remove service",
                  cancelLabel: "Keep service",
                  run: () => update(!isVariantAL() && isRouteFirst() && (s.type === "Place" || s.type === "Experience")
                    ? withoutService(p, d.id, s.id)
                    : isVariantO()
                    ? removeOptionService(p, d.id, s.id, new URLSearchParams(location.search).get("tier"))
                    : withoutService(p, d.id, s.id), `Removed service: ${s.title}`),
                })}
                onCopyDay={copyDay}
                onMoveDay={(day, position) => update(commitLDay(p, p.days.find(({ id }) => id === day.id) ?? day, day.id, position), "Moved itinerary day")}
                onRemoveDay={removeV4Day}
                onEditTravellers={() => beginSetup(p, false)}
                routeFirst={isRouteFirst()}
                onCosting={() => selectSection("Costing")}
                onLayout={(value) => {
                  const url = new URL(location.href);
                  url.searchParams.delete("previewLayout");
                  url.searchParams.delete("trip");
                  history.replaceState(history.state, "", url);
                  setPreviewLink({ id: activeId, value: null, trip: null });
                  update({ customerLayout: value }, "Changed customer template", false);
                }}
                share={builderShare}
                fullPreviewHref={fullPreviewHref}
              />
            ) : section === "Itinerary" && hVersion && isTrip ? (
              <HItinerary
                key={p.id}
                p={p}
                disabled={o.archived || recovered || conflict || saveError}
                onEditDay={(day, options) => setHDay({ dayId: day.id, block: options?.block })}
                onCopyDay={copyDay}
                onMoveDay={(day, position) => update(commitLDay(p, p.days.find(({ id }) => id === day.id) ?? day, day.id, position), "Moved itinerary day")}
                onRemoveDay={removeV4Day}
                onAddDay={() => setHDay({ dayId: null, fresh: { ...newDay(p.days.at(-1)?.location || p.destination), title: "" } })}
                onAdd={(type, dayId) => type === "Stay" ? setGFinder({ dayId }) : setCatalog({ dayId, type })}
                onAddHotel={(dayId) => setGFinder({ dayId })}
                onEdit={(day, service) => p.gStays?.[service.id] ? setGStayId(service.id) : editService(day, service)}
                onEditFork={(source, day, service) => editService(day, service, false, source)}
                onRefreshRate={refreshServiceRate}
                onImage={(d, s) => setMedia({ kind: "service", dayId: d.id, serviceId: s.id })}
                onRemove={(d, s) => setConfirmation({
                  title: `Remove ${s.title}?`,
                  description: "This removes the service and its draft pricing from the itinerary. Saved customer versions keep their original content.",
                  confirmLabel: "Remove service",
                  cancelLabel: "Keep service",
                  run: () => update(withoutService(p, d.id, s.id), `Removed service: ${s.title}`),
                })}
                onPatch={update}
                onManageOptions={manageOptions}
                onEditTrip={() => beginSetup(p, false)}
                onCosting={() => selectSection("Costing")}
                onTemplate={() => selectSection("Preview")}
                onCustomerView={() => {
                  const url = new URL(location.href);
                  url.searchParams.set("customerPreview", "1");
                  url.searchParams.set("previewLayout", previewLayout);
                  url.searchParams.set("staff", "1");
                  window.open(url.href, "_blank", "noopener,noreferrer");
                }}
              />
            ) : section === "Itinerary" && round4 && isTrip ? (
              <V4Itinerary
                key={p.id}
                p={p}
                disabled={o.archived || recovered || conflict || saveError}
                onDay={editVisibleDay}
                onCopyDay={copyDay}
                onMoveDay={(day, position) => update(commitLDay(p, p.days.find(({ id }) => id === day.id) ?? day, day.id, position), "Moved itinerary day")}
                onRemoveDay={removeV4Day}
                onTitle={(day, title) =>
                  updateDay(day.id, { title }, "Updated day title")
                }
                onAddDay={addVisibleDay}
                onAdd={(type, dayId) => gVersion && type === "Stay" ? setGFinder({ dayId }) : setCatalog({ dayId, type })}
                onEdit={(day, service) => gVersion && p.gStays?.[service.id] ? setGStayId(service.id) : editService(day, service)}
                onPatch={update}
                onManage={manageOptions}
                onEditFork={(source, day, service) => editService(day, service, false, source)}
                onRefreshRate={refreshServiceRate}
                onImage={(d, s) =>
                  setMedia({ kind: "service", dayId: d.id, serviceId: s.id })
                }
                onRemove={(d, s) =>
                  setConfirmation({
                    title: `Remove ${s.title}?`,
                    description:
                      "This removes the service and its draft pricing from the itinerary. Saved customer versions keep their original content.",
                    confirmLabel: "Remove service",
                    cancelLabel: "Keep service",
                    run: () =>
                      update(
                        withoutService(p, d.id, s.id),
                        `Removed service: ${s.title}`,
                      ),
                  })
                }
              />
            ) : section === "Itinerary" && simple ? (
              <LSimpleItinerary
                key={p.id}
                p={p}
                disabled={o.archived || recovered || conflict || saveError}
                onRoute={() => setPanel("route")}
                onDay={editDay}
                onTitle={(day, title) =>
                  updateDay(day.id, { title }, "Updated day title")
                }
                onAddDay={() => {
                  setDayId(null);
                  setDayDraft(newDay(p.days.at(-1)?.location || p.destination));
                  setPanel("day");
                }}
                onAdd={(type, dayId) => setCatalog({ dayId, type })}
                onEdit={editService}
                onRate={(s) => {
                  setCostingService(s.id);
                  selectSection("Costing");
                }}
                onRemove={(d, s) =>
                  setConfirmation({
                    title: "Remove this arrangement?",
                    description: `${s.title} will be removed from this draft. Saved customer versions stay unchanged.`,
                    confirmLabel: "Remove arrangement",
                    run: () =>
                      update(
                        withoutService(p, d.id, s.id),
                        "Removed travel arrangement",
                      ),
                  })
                }
                onCosting={() => {
                  setCostingService(null);
                  selectSection("Costing");
                }}
                onPreview={() => selectSection("Preview")}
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
                        <DayMarker number={index + 1} />
                        <div className="pf-day-main">
                          <BannerDayOverview
                            image={iLayout ? d.image : undefined}
                            overlay={uiVersion === "k" || uiVersion === "l"}
                            dayNumber={index + 1}
                          >
                            <DayOverview
                              row={variant === "g"}
                              heading={
                                <div>
                                  <span>{dayDate(p, index)}</span>
                                  {uiVersion === "k" || uiVersion === "l" ? (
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
                                  {orderedServices(
                                    d.services,
                                    d.serviceOrder,
                                  ).map((s) => (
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
                                orderedServices(d.services, d.serviceOrder).map(
                                  (s) => (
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
                                            s.vendorName ||
                                            "Vendor not assigned"
                                          }
                                        >
                                          <Icon name="building" />
                                          {s.vendorName ||
                                            "Vendor not assigned"}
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
                                  ),
                                )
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
            </>,
          )
        )}
      </div>}

      {panel === "choose" && round4 ? (
        <V4CreateChooser query={query} onClose={closePanel} onChoice={(choice) => {
          if (choice === "scratch") {
            const pending = pendingCreation(query.id);
            const proposal = query.id === "QRY-L-BALI" ? initialOperationalProposal() : newOperationalProposal(query);
            beginSetup(pending || (query.destination.trim() ? proposal : { ...proposal, title: "" }));
          } else { setTemplateSource(choice === "template"); setPanel("templates"); }
        }} />
      ) : panel === "choose" ? (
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
              onClick={() =>
                beginSetup(
                  pendingCreation(query.id) || newOperationalProposal(query),
                )
              }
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
      {routeEditor && (uiVersion === "k" || uiVersion === "l") ? (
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
      {panel === "setup" && !round4 ? (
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
            assignee={round4}
            onCancel={closePanel}
            onSave={saveRequirements}
          />
        </FolioDialog>
      ) : null}
      {!v4DayPage && dayEditor}
      {!round4 && panel === "day" && dayDraft ? (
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
                  commitLDay(p, dayDraft, dayId, dayPosition),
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
            {refined ? dayContent(dayDraft) : (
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
                    copyDay(dayDraft);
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
                  disabled={!simple && uiVersion !== "j" && p.days.length === 1}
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
                        if (uiVersion === "j" || simple)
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
          vendorContext={round4 ? { proposal: p, supply, dayId: catalog.dayId, replaceId: catalog.replaceId } : undefined}
          allowedTypes={
            catalog.replaceId
              ? [catalog.type]
              : isTrip
                ? undefined
                : kindsFor(p)
          }
          draftKey={`parya.l.custom.${p.id}.${catalog.dayId}${catalog.replaceId ? `.replace.${catalog.replaceId}` : ""}`}
          onChoose={addService}
          onReviewRooms={round4 && !r && !o.archived && !recovered && !conflict && !saveError ? (service) => {
            setRoomReview({ proposalId: p.id, dayId: catalog.dayId, catalog: { ...catalog, type: "Stay" }, service });
            setCatalog(null);
          } : undefined}
          onClose={() => setCatalog(null)}
        />
      ) : null}
      {roomReview?.proposalId === p.id && (
        <RoomsModal
          context={{ proposal: p, supply, dayId: roomReview.dayId }}
          service={roomReview.service}
          onClose={() => {
            if (roomReview.catalog) setCatalog(roomReview.catalog);
            setRoomReview(null);
          }}
          onSave={(patch) => {
            update(patch, "Saved room assignments");
            if (roomReview.catalog) setCatalog(roomReview.catalog);
            setRoomReview(null);
          }}
        />
      )}
      {serviceEdit ? (
        <EditDialog
          title="Edit service"
          description={round4 ? serviceEdit.service.title : "Edit customer details. Rates and traveller participation are managed in Costing."}
          onClose={() => setServiceEdit(null)}
          footer={round4 ? (
            <div className="v4-service-footer">
              <Menu trigger={<DSIconButton icon="more-vertical" variant="ghost" label="More actions" />} items={[
                {
                  id: "replace", label: "Replace vendor service", icon: "refresh",
                  onSelect: () => {
                    setCatalog({ dayId: serviceEdit.dayId, type: serviceEdit.service.type, replaceId: serviceEdit.service.id });
                    setServiceEdit(null);
                  },
                },
                ...(!editRate ? [{
                  id: "costing", label: r ? "Open in Costing" : "Edit rate in Costing", icon: "receipt" as const,
                  onSelect: () => {
                    setCostingService(serviceEdit.service.id);
                    setServiceEdit(null);
                    selectSection("Costing");
                  },
                }] : []),
                {
                  id: "remove", label: "Remove service", icon: "trash", destructive: true,
                  onSelect: () => setConfirmation({
                    title: "Remove this service?",
                    description: serviceEdit.service.title + " will be removed from this draft.",
                    confirmLabel: "Remove service",
                    useConfirmDialog: true,
                    run: () => {
                      update(withoutService(p, serviceEdit.dayId, serviceEdit.service.id), "Removed service");
                      setServiceEdit(null);
                    },
                  }),
                },
              ]} />
              <div className="v4-inline-actions">
                <DSButton onClick={() => setServiceEdit(null)}>Cancel</DSButton>
                <DSButton variant="primary" type="submit" form={serviceFormId}>Save service</DSButton>
              </div>
            </div>
          ) : undefined}
        >
          <form
            data-variant={round4 && v4Variant === "B" ? "B" : undefined}
            className={round4 ? "v4-service-form" : "pf-day-form"}
            id={round4 ? serviceFormId : undefined}
            noValidate={round4 || undefined}
            onSubmit={(e) => {
              e.preventDefault();
              if (servicePatch) {
                if (!serviceEdit.service.title.trim() || !serviceEdit.service.description.trim()) {
                  setServiceEditTab("details");
                  setServiceEditError("Enter a service title and customer description.");
                  return;
                }
                // V4 · E: rooms moved to another hotel on the same nights are saved on that hotel too.
                const otherRooms = serviceEdit.roomPlans
                  ? withRoomPlans({ ...p, operations: o }, serviceEdit.roomPlans).operations?.rateQuotes : undefined;
                update({
                  ...servicePatch,
                  ...(editRate ? { operations: {
                    ...o, rateQuotes: { ...o.rateQuotes, ...otherRooms, [serviceEdit.service.id]: editRate },
                  } } : {}),
                }, r ? "Updated service details" : "Updated service details and pricing");
                setServiceEdit(null);
                return;
              }
              const day = p.days.find((d) => d.id === serviceEdit.dayId)!;
              const services = orderedServices(
                day.services,
                day.serviceOrder,
              ).filter((s) => s.id !== serviceEdit.service.id);
              services.splice(servicePosition, 0, serviceEdit.service);
              updateDay(
                serviceEdit.dayId,
                {
                  services: orderedServices(services, serviceOrder),
                  serviceOrder,
                },
                "Updated service details",
              );
              setServiceEdit(null);
            }}
          >
            {editRate && <TabBar variant="secondary" aria-label="Service editor" value={serviceEditTab} onValueChange={setServiceEditTab}
              items={[{ value: "details", label: "Service details" }, { value: "rate", label: "Rate card" },
                ...(roomsTab ? [{ value: "rooms", label: "Rooms" }] : [])]} />}
            {roomsTab && serviceEditTab === "rooms" && editRooms ? (
              <StayRoomsEditor proposal={{ ...p, ...servicePatch }} service={serviceEdit.service} supply={supply} plans={editRooms}
                onChange={(roomPlans) => setServiceEdit((current) => {
                  if (!current) return current;
                  const options = current.rate?.options?.kind === "stay" ? current.rate.options : { kind: "stay" as const };
                  return { ...current, roomPlans, rate: { ...current.rate, options: { ...options, roomPlan: roomPlans[current.service.id] ?? [] } } };
                })} />
            ) : showRateEditor ? (
              <V4RateEditor
                rate={editRate}
                serviceType={serviceEdit.service.type}
                participants={participants}
                card={editCard || undefined}
                testHref={editTestHref}
                onTest={hasTestDraft && editTestHref && editPin ? () => rememberTestDraft(editTestHref, editPin) : undefined}
                vendorName={supply.vendors.find(({ id }) => id === editCard?.vendorId)?.name}
                fixHref={(reason) => rateCardFixHref(activateV4Rates(p, supply), serviceEdit.service, editRate, reason)}
                options={editRate.options}
                cards={applicableV4Cards({ ...p, ...servicePatch }, serviceEdit.service, supply, editRate.options)}
                travellers={details(p).travellers}
                rooms={roomsTab ? [] : details(p).rooms}
                onCard={(cardLinkId) => setServiceEdit({ ...serviceEdit, rate: { ...serviceEdit.rate, cardLinkId, options: undefined } })}
                setOptions={(options) => setServiceEdit({ ...serviceEdit, rate: { ...serviceEdit.rate, options } })}
                updated={v4RateCardUpdated(p, editRate)}
                canUseCard={editRate.mode === "manual" && !!resolveV4Rate({ ...p, ...servicePatch }, serviceEdit.service, supply, { ...editRate, mode: "card" })}
                onUseCard={() => setServiceEdit({ ...serviceEdit, rate: { ...serviceEdit.rate, mode: "card" } })}
                onRefresh={() => setServiceEdit({
                  ...serviceEdit,
                  rate: resolveV4Rate({ ...p, ...servicePatch }, serviceEdit.service, supply, serviceEdit.rate, { refresh: true }),
                })}
                onManual={() => {
                  setCostingService(serviceEdit.service.id);
                  setServiceEdit(null);
                  selectSection("Costing");
                }}
              />
            ) : round4 ? (
              <>
                {serviceEditError && <p role="alert">{serviceEditError}</p>}
                <DSTextField
                  label="Service title"
                  required
                  value={serviceEdit.service.title}
                  error={serviceEditError && !serviceEdit.service.title.trim() ? "Enter a service title." : undefined}
                  onValueChange={(title) => setServiceEdit({ ...serviceEdit, service: { ...serviceEdit.service, title } })}
                />
                <TextArea
                  label="Customer description"
                  required
                  rows={2}
                  value={serviceEdit.service.description}
                  error={serviceEditError && !serviceEdit.service.description.trim() ? "Enter a customer description." : undefined}
                  onValueChange={(description) => setServiceEdit({ ...serviceEdit, service: { ...serviceEdit.service, description } })}
                />
                <DSFormGrid columns={2}>
                  <TimeField
                    label="Service time"
                    value={serviceEdit.service.time}
                    onValueChange={(time) => setServiceEdit({ ...serviceEdit, service: { ...serviceEdit.service, time } })}
                  />
                  <SelectField
                    label="Service day"
                    value={serviceTargetDay}
                    options={p.days.map(({ id, location }, index) => ({
                      value: id, label: "Day " + (index + 1) + (location ? " · " + location : ""),
                    }))}
                    onValueChange={(id) => {
                      const day = p.days.find((candidate) => candidate.id === id);
                      if (!day) return;
                      setServiceTargetDay(id);
                      setServiceOrder(day.serviceOrder || "chronological");
                      setServicePosition(day.services.filter((service) => service.id !== serviceEdit.service.id).length);
                    }}
                  />
                  <SelectField
                    label="Day service order"
                    value={serviceOrder}
                    options={[{ value: "chronological", label: "By time" }, { value: "manual", label: "Custom order" }]}
                    onValueChange={(value) => setServiceOrder(value === "manual" ? "manual" : "chronological")}
                  />
                  {serviceOrder === "manual" && (
                    <SelectField
                      label="Position in day"
                      value={String(servicePosition)}
                      options={(p.days.find(({ id }) => id === serviceTargetDay)?.services ?? [])
                        .filter(({ id }) => id !== serviceEdit.service.id)
                        .concat(serviceEdit.service)
                        .map((_, index) => ({ value: String(index), label: "Position " + (index + 1) }))}
                      onValueChange={(value) => setServicePosition(Number(value))}
                    />
                  )}
                </DSFormGrid>
                {participants}
                <DSCheckbox
                  label="Optional service"
                  checked={!!serviceEdit.service.optional}
                  onCheckedChange={(optional) => setServiceEdit({ ...serviceEdit, service: { ...serviceEdit.service, optional } })}
                />
              </>
            ) : <>
            {serviceEditError && <p role="alert">{serviceEditError}</p>}
            <Field label="Service title">
              <input
                required
                value={serviceEdit.service.title}
                onChange={(e) =>
                  setServiceEdit({
                    ...serviceEdit,
                    service: { ...serviceEdit.service, title: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="Customer description">
              <textarea
                required
                value={serviceEdit.service.description}
                onChange={(e) =>
                  setServiceEdit({
                    ...serviceEdit,
                    service: {
                      ...serviceEdit.service,
                      description: e.target.value,
                    },
                  })
                }
              />
            </Field>
            <Field label="Service time">
              <input
                type="time"
                value={serviceEdit.service.time}
                onChange={(e) =>
                  setServiceEdit({
                    ...serviceEdit,
                    service: { ...serviceEdit.service, time: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="Day service order">
              <select
                value={serviceOrder}
                onChange={(e) =>
                  setServiceOrder(e.target.value as "chronological" | "manual")
                }
              >
                <option value="chronological">By time</option>
                <option value="manual">Custom order</option>
              </select>
            </Field>
            {serviceOrder === "manual" ? (
              <Field label="Position in day">
                <select
                  value={servicePosition}
                  onChange={(e) => setServicePosition(Number(e.target.value))}
                >
                  {p.days
                    .find((d) => d.id === (round4 ? serviceTargetDay : serviceEdit.dayId))!
                    .services.filter((service) => !round4 || service.id !== serviceEdit.service.id)
                    .concat(round4 ? [serviceEdit.service] : []).map((s, index) => (
                      <option key={s.id} value={index}>
                        Position {index + 1}
                      </option>
                    ))}
                </select>
              </Field>
            ) : null}
            <label>
              <input
                type="checkbox"
                checked={!!serviceEdit.service.optional}
                onChange={(e) =>
                  setServiceEdit({
                    ...serviceEdit,
                    service: {
                      ...serviceEdit.service,
                      optional: e.target.checked,
                    },
                  })
                }
              />{" "}
              Optional service
            </label>
            <div className="pl-actions">
              <Button
                onClick={() => {
                  setCatalog({
                    dayId: serviceEdit.dayId,
                    type: serviceEdit.service.type,
                    replaceId: serviceEdit.service.id,
                  });
                  setServiceEdit(null);
                }}
              >
                Replace vendor service
              </Button>
              {!editRate && <Button
                onClick={() => {
                  setCostingService(serviceEdit.service.id);
                  setServiceEdit(null);
                  selectSection("Costing");
                }}
              >
                Edit rate in Costing
              </Button>}
              <Button
                variant="danger"
                onClick={() => {
                  const editing = serviceEdit;
                  setConfirmation({
                    title: "Remove this service?",
                    description: `${editing.service.title} will be removed from this draft. Saved customer versions stay unchanged.`,
                    confirmLabel: "Remove service",
                    run: () => {
                      update(
                        withoutService(p, editing.dayId, editing.service.id),
                        "Removed service",
                      );
                      setServiceEdit(null);
                    },
                  });
                }}
              >
                Remove service
              </Button>
              {!round4 && <Button variant="primary" type="submit">
                Save service
              </Button>}
            </div>
            </>}
          </form>
        </EditDialog>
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
      {panel === "preview" && optionResponse && (
        <FolioDialog title={requestChanges ? "Request changes" : `Accept ${decisionOption!.name}?`}
          description={requestChanges ? "Your request applies to this proposal version."
            : `Version ${selectedVersion!.number} · ${money(decisionOption!.quote.total)}`}
          onClose={closeOptionResponse}>
          <OptionResponseForm key={requestChanges ? "change" : decisionOptionId}
            requestChanges={requestChanges} terms={decisionOption?.customerTerms?.terms ?? customerPreview.terms}
            followsPaymentSchedule={decisionOption?.customerTerms?.followsPaymentSchedule}
            onCancel={closeOptionResponse}
            onSave={async (name, note) => {
              await saveVersionResponse({
                status: requestChanges ? "Changes requested" : "Accepted",
                name, note, at: new Date().toISOString(), tierId: decisionOption?.id,
              });
              closeOptionResponse();
            }} />
        </FolioDialog>
      )}
      {panel === "preview" && (!optionResponse || savedVersionPage) && (
        <PreviewSurface
          title={
            qVersionControls && selectedVersion
              ? "Customer preview"
              : selectedVersion
              ? `Customer version ${selectedVersion.number}`
              : clientView
                ? "Draft client preview"
                : "Prepare the client proposal"
          }
          description={historicalPreviewDescription ?? (acceptedOption ? `${p.client} · ${acceptedOption.name} · ${money(acceptedOption.quote.total)}`
            : selectedVersion?.commercial?.optionPricing && (selectedVersion.document.tiers?.length ?? 0) > 1
              ? `${p.client} · ${selectedVersion.document.tiers!.length} proposal options`
              : `${p.client} · ${money(breakdown.total)} total for all travelers`)}
          headerActions={savedVersionPage ? renderVersionControl(selectedVersion ?? undefined) : undefined}
          mobile={savedVersionPage && previewDevice === "mobile"}
          onClose={closePanel}
          className={`pf-preview-dialog ${clientView ? "pf-preview-client" : ""}${iLayout ? ` pi-client-preview-dialog${previewDevice === "mobile" ? " is-mobile-preview" : ""}` : ""}`}
          footer={
            <>
              <Button
                onClick={() =>
                  savedVersionPage
                    ? leaveSavedVersion()
                    : iLayout
                    ? closePanel()
                    : clientView
                      ? setClientView(false)
                      : closePanel()
                }
              >
                {savedVersionPage ? "Back to proposal" : clientView ? "Back to presentation" : "Close"}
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
                            document.querySelector<HTMLElement>(".pf-client-paper .fcp-root, .pf-client-paper > [data-layout]"),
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
          {savedVersionPage && alerts}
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
              {!savedVersionPage && <span>Responsive client presentation</span>}
            </div>
          ) : null}
          {selectedVersion ? (
            <div className="ph-frozen-banner">
              {!qVersionControls && <>Version {selectedVersion.number} |{" "}
              {selectedVersion.revoked
                ? "Revoked"
                : selectedVersion.supersededBy
                  ? "Superseded / Revised"
                  : !versionAvailable(selectedVersion)
                    ? "Expired"
                    : selectedVersion.response?.status ||
                      "Awaiting local response"}{" "} | </>}
              {qVersionControls ? "Expires" : "expires"} {dateLabel(selectedVersion.expires.slice(0, 10))}. This
              version is immutable.{" "}
              {selectedVersion.share ? (
                <a
                  href={selectedVersion.share.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open published customer link
                </a>
              ) : (!qVersionControls || !o.archived && !readOnly && versionAvailable(selectedVersion) && !selectedVersion.response) ? (
                <Button
                  variant={r ? "primary" : "secondary"}
                  size="sm"
                  onClick={async () => {
                    try {
                      const next = await publishVersion(p, selectedVersion);
                      applyPublishedVersion(next);
                    } catch (e) {
                      setOperationError(String(e));
                    }
                  }}
                >
                  Publish customer link
                </Button>
              ) : null}
              {versionAwaitingResponse?.commercial?.optionPricing &&
                <Button size="sm" variant="tertiary" onClick={() => setRequestChanges(true)}>Request changes</Button>}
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
                  Publish a frozen version to create a customer link on this
                  server. Email delivery is handled separately.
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
              {customerPreview.customerLayout ? (
                <CustomerProposalPreview proposal={customerPreview} complete
                  key={qVersionControls ? selectedVersion?.id ?? "draft" : undefined}
                  layout={customerPreview.customerLayout}
                  acceptedTierId={selectedVersion?.response?.tierId}
                  onAcceptOption={versionAwaitingResponse?.commercial?.optionPricing
                    ? ({ tier }) => {
                        setDecisionOptionId(tier?.id ?? versionAwaitingResponse.document.tiers?.[0]?.id);
                        setDecision("Accepted");
                      }
                    : undefined}
                  onAccept={versionAwaitingResponse
                    ? () => setDecision("Accepted")
                    : undefined}
                />
              ) : iLayout ? (
                <ReferencePresentation
                  key={`${p.id}-${selectedVersion?.id || "draft"}`}
                  shareUrl={selectedVersion?.share?.url}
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
                    versionAwaitingResponse
                      ? setDecision
                      : undefined
                  }
                  onRequestChanges={
                    versionAwaitingResponse
                      ? () => setRequestChanges(true)
                      : undefined
                  }
                />
              ) : (
                <OperationsDocument
                  key={qVersionControls ? selectedVersion?.id ?? "draft" : undefined}
                  p={customerPreview}
                  priceComplete={!!selectedVersion || breakdown.complete}
                  compact={!clientView}
                  viewport="mobile"
                  onDecision={
                    versionAwaitingResponse
                      ? setDecision
                      : undefined
                  }
                  onRequestChanges={
                    versionAwaitingResponse
                      ? () => setRequestChanges(true)
                      : undefined
                  }
                />
              )}
            </div>
          </div>
        </PreviewSurface>
      )}
      <DecisionDialog
        decision={optionResponse ? null : decision}
        p={customerPreview}
        showTerms
        onClose={() => setDecision(null)}
        onSave={(result) => {
          void saveVersionResponse(result);
          setDecision(null);
        }}
      />
      {confirmation?.useConfirmDialog ? (
        <ConfirmDialog
          open
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel={confirmation.confirmLabel || "Remove"}
          cancelLabel={confirmation.cancelLabel}
          onCloseAutoFocus={confirmation.returnFocus ? (event) => {
            event.preventDefault();
            const focus = confirmation.returnFocus;
            requestAnimationFrame(() => focus?.()?.focus());
          } : undefined}
          onOpenChange={(open) => { if (!open) setConfirmation(null); }}
          onConfirm={() => {
            confirmation.run();
            setConfirmation(null);
          }}
        />
      ) : confirmation ? (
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
          className="pf-setup-dialog"
        >
          {moduleName === "Bookings" ? (
            <LBookings />
          ) : moduleName.toLowerCase().includes("vendor") ? (
            <LInventory />
          ) : (
            <>
              <p>
                This local proposal workspace is scoped to Queries. The
                platform's {moduleName.toLowerCase()} module is not connected
                here.
              </p>
              <Button onClick={closePanel}>Return to Queries</Button>
            </>
          )}
        </FolioDialog>
      ) : null}
      {requestChanges && !optionResponse ? (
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

function OptionResponseForm({ requestChanges, terms, followsPaymentSchedule, onCancel, onSave }: {
  requestChanges: boolean;
  terms: string;
  followsPaymentSchedule?: boolean;
  onCancel: () => void;
  onSave: (name: string, note: string) => Promise<void>;
}) {
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  return <form className="pf-day-form" onSubmit={async (event) => {
    event.preventDefault();
    if (saving || (!requestChanges && !consent)) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") ?? "").trim();
    const note = String(fields.get("note") ?? "").trim();
    if (!name || (requestChanges && !note)) return;
    setSaving(true);
    try { await onSave(name, note); }
    finally { setSaving(false); }
  }}>
    <DSTextField label="Your full name" name="name" required autoFocus />
    <TextArea label={requestChanges ? "What would you like to change?" : "Message"} name="note"
      required={requestChanges} optional={!requestChanges} rows={3} />
    {!requestChanges && <>
      <details className="pe-acceptance-terms"><summary>Review payment and cancellation terms</summary>
        {followsPaymentSchedule && <p>Payment timing follows the schedule for this option.</p>}
        <p>{terms}</p>
      </details>
      <DSCheckbox checked={consent} onCheckedChange={setConsent} label="I have reviewed the price and terms for this option." />
    </>}
    <div className="pd-actions">
      <DSButton onClick={onCancel} disabled={saving}>Back to proposal</DSButton>
      <DSButton type="submit" variant="primary" loading={saving} disabled={!requestChanges && !consent}>
        {requestChanges ? "Save change request" : "Confirm acceptance"}
      </DSButton>
    </div>
  </form>;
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
