import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AppShell,
  Button,
  Icon,
  IconButton,
  OpenRecordsList,
  toast,
  useTheme,
  type IconName,
  type SidebarProps,
} from "../../../src/index";
import { SidebarV2, type V2NavItem } from "./vendor/sidebar-v2";
import "./vendor/sidebar-v2.css";
import {
  SetupForm,
  ServiceInspector,
  DecisionDialog,
} from "./direction-studio";
import { ServicePicker } from "./service-picker";
import { MediaInventory } from "./media-inventory";
import { MobileProposal } from "./mobile-proposal";
import {
  dayDate,
  images,
  money,
  serviceTypes,
  storageKey,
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
  loadPlanner,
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

type Panel =
  | null
  | "choose"
  | "templates"
  | "setup"
  | "day"
  | "pricing"
  | "preview"
  | "module";
type EditService = { dayId: string; service: Service };
const defaults = {
  customerType: "Individual",
  email: "",
  phone: "",
  departureCity: "",
  destinationType: "International",
  preferences: "",
} as NonNullable<PlannerProposal["requirements"]>;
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

export default function FolioStudio({
  versionSwitcher,
  variant = "f",
}: {
  versionSwitcher: ReactNode;
  variant?: "f" | "g";
}) {
  const [records, setRecords] = useState<PlannerProposal[]>(loadPlanner);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState<TravelQuery>(queries[0]);
  const [panel, setPanel] = useState<Panel>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All queries");
  const [tab, setTab] = useState("Queries");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<PlannerProposal>(() =>
    blankProposal(queries[0]),
  );
  const [requirements, setRequirements] = useState(defaults);
  const [creating, setCreating] = useState(true);
  const [dayDraft, setDayDraft] = useState<PlannerDay | null>(null);
  const [dayId, setDayId] = useState<string | null>(null);
  const [serviceEdit, setServiceEdit] = useState<EditService | null>(null);
  const [catalog, setCatalog] = useState<{
    dayId: string;
    type: string;
  } | null>(null);
  const [media, setMedia] = useState<{
    kind: "cover" | "day" | "service";
    dayId?: string;
    serviceId?: string;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    run: () => void;
  } | null>(null);
  const [decision, setDecision] = useState<"Accepted" | "Declined" | null>(
    null,
  );
  const [saveError, setSaveError] = useState(false);
  const [moduleName, setModuleName] = useState("");
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [clientView, setClientView] = useState(false);
  const [requestChanges, setRequestChanges] = useState(false);
  const [exporting, setExporting] = useState(false);
  const p = records.find((r) => r.id === activeId) || records[0];
  const inputId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const breakdown = quoteBreakdown(p);
  const serviceCount = p.days.reduce((sum, d) => sum + d.services.length, 0);
  const optionalCount = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.optional).length;
  const dayIndex = Math.max(
    0,
    p.days.findIndex((d) => d.id === dayId),
  );
  const isTrip = kindFor(p) === "Trip";
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [records]);
  useEffect(() => {
    heading.current?.focus();
  }, [activeId]);
  const update = (patch: Partial<PlannerProposal>) => {
    setRecords((rows) =>
      rows.map((r) =>
        r.id === p.id
          ? {
              ...r,
              ...patch,
              decision: undefined,
              revision: undefined,
              status: "Draft",
              updated: new Date().toISOString(),
            }
          : r,
      ),
    );
  };
  const updateDay = (id: string, patch: Partial<PlannerDay>) =>
    update({ days: p.days.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const open = (proposal: PlannerProposal) => {
    setActiveId(proposal.id);
    setQuery(
      queries.find((q) => q.id === proposal.queryId) ||
        queries.find((q) => q.client === proposal.client) ||
        queries[0],
    );
    setOpenIds((ids) =>
      ids.includes(proposal.id) ? ids : [...ids, proposal.id],
    );
    setPanel(null);
    setClientView(false);
  };
  const closePanel = () => {
    setPanel(null);
    setClientView(false);
  };
  const start = (selected: TravelQuery) => {
    setQuery(selected);
    setPanel("choose");
    setCreating(true);
  };
  const beginSetup = (proposal: PlannerProposal, isNew = true) => {
    setDraft(proposal);
    setRequirements(proposal.requirements || defaults);
    setCreating(isNew);
    setPanel("setup");
  };
  const editDay = (d: PlannerDay) => {
    setDayId(d.id);
    setDayDraft(structuredClone(d));
    setPanel("day");
  };
  const editService = (d: PlannerDay, s: Service) => {
    setServiceEdit({ dayId: d.id, service: structuredClone(s) });
  };
  const addService = (offering: Service) => {
    if (!catalog) return;
    const target = p.days.find((d) => d.id === catalog.dayId);
    if (!target) return;
    const item = { ...offering, id: uid() };
    updateDay(target.id, { services: [...target.services, item] });
    setExpanded((value) => new Set([...value, target.id]));
    setCatalog(null);
    toast("Service added to the day", { tone: "success" });
  };
  const saveService = (service: Service) => {
    if (!serviceEdit) return;
    updateDay(serviceEdit.dayId, {
      services: p.days
        .find((d) => d.id === serviceEdit.dayId)!
        .services.map((s) => (s.id === service.id ? service : s)),
    });
    setServiceEdit(null);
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
  const nativeGroups = (
    navigate: (id: string) => void,
  ): { id: string; label: string; items: V2NavItem[] }[] =>
    [
      {
        id: "workspace",
        label: "Workspace",
        items: [
          { id: "home", label: "Home", icon: "home" },
          { id: "tasks", label: "Tasks", icon: "tasks" },
        ],
      },
      {
        id: "sales",
        label: "Sales",
        items: [
          {
            id: "queries",
            label: "Queries",
            icon: "queries",
            count: queries.length,
            defaultExpanded: false,
            children: [
              { id: "Trip", label: "Trip", icon: "route" },
              { id: "Flight", label: "Flight", icon: "plane" },
              { id: "Stay", label: "Accommodation", icon: "bed" },
              { id: "Visa", label: "Visa", icon: "passport" },
              { id: "Ferry", label: "Cruise", icon: "ship" },
              { id: "Transfer", label: "Transport", icon: "car" },
            ],
          },
          { id: "bookings", label: "Bookings", icon: "bookings" },
        ],
      },
      {
        id: "crm",
        label: "CRM",
        items: [
          { id: "customers", label: "Customers", icon: "customers" },
          { id: "vendors", label: "Vendors", icon: "vendors" },
        ],
      },
      {
        id: "operations",
        label: "Operations",
        items: [
          { id: "finance", label: "Finance", icon: "finance" },
          { id: "insights", label: "Insights", icon: "reports" },
          { id: "settings", label: "Settings", icon: "settings" },
          { id: "supply", label: "Supply", icon: "packages" },
        ],
      },
    ].map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        icon: item.icon as IconName,
        onSelect: () => navigate(item.id),
        children: item.children?.map((child) => ({
          ...child,
          icon: child.icon as IconName,
          onSelect: () => navigate(child.id),
        })),
      })),
    }));
  const navigate = (id: string) => {
    if (
      id === "queries" ||
      ["Trip", "Flight", "Stay", "Visa", "Transfer", "Ferry"].includes(id)
    ) {
      setActiveId(null);
      setFilter(id === "queries" ? "All queries" : id);
      setTab("Queries");
      setPanel(null);
    } else {
      setModuleName(id.charAt(0).toUpperCase() + id.slice(1));
      setPanel("module");
    }
  };
  const renderSidebar = (props: SidebarProps) => (
    <div
      className="pf-native-sidebar"
      data-collapsed={props.collapsed || undefined}
    >
      <SidebarV2
        navGroups={nativeGroups((id) => {
          navigate(id);
          props.onNavigate(id);
        })}
        activeNavId="queries"
        collapsed={props.collapsed}
        onCollapsedChange={props.onCollapsedChange}
        workspaceMenu={[
          {
            id: "agency",
            label: "Wanderlust Travel",
            onSelect: () => toast("Wanderlust Travel workspace selected"),
          },
        ]}
        openRecords={
          <OpenRecordsList
            records={records
              .filter((r) => openIds.includes(r.id))
              .map((r) => ({
                id: r.id,
                title: r.title,
                code: r.queryId || "Proposal",
                icon: "queries" as IconName,
              }))}
            activeId={activeId}
            collapsed={props.collapsed}
            onSelect={(id) => open(records.find((r) => r.id === id)!)}
            onClose={(id) =>
              setOpenIds((ids) => ids.filter((value) => value !== id))
            }
          />
        }
      />
    </div>
  );
  const matches = (client: string, destination: string, kind: string) =>
    `${client} ${destination}`.toLowerCase().includes(search.toLowerCase()) &&
    (filter === "All queries" || filter === kind);
  const activeQuery = queries.find((q) => q.id === p.queryId) || query;

  return (
    <AppShell
      className={`pf-shell${variant === "g" ? " pg-shell" : ""}`}
      height="100dvh"
      navGroups={[]}
      activeNavId="queries"
      onNavigate={() => {}}
      renderSidebar={renderSidebar}
      breadcrumbs={[
        { label: "Sales" },
        { label: "Queries", href: `/proposal.html?version=${variant}` },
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
              setActiveId(null);
              requestAnimationFrame(() =>
                document.getElementById(inputId)?.focus(),
              );
            }}
          />
          {versionSwitcher}
        </div>
      }
    >
      <div className="pf-workspace">
        {saveError ? (
          <div className="pf-alert" role="alert">
            Browser storage is full. Your latest changes are not saved. Remove
            uploaded media or free space before leaving.
          </div>
        ) : null}
        {!activeId ? (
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
                onClick={() => start(queries[0])}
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
                      matches(
                        `${r.title} ${r.client}`,
                        r.destination,
                        kindFor(r),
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
                          {r.decision?.status ||
                            (r.revision ? "Changes requested" : r.status)}
                        </span>
                        <div className="pf-query-budget">
                          <strong>{money(amountFor(r))}</strong>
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
                      kindFor(r),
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
        ) : (
          <>
            <header className="pf-proposal-heading">
              <IconButton
                icon="arrow-left"
                aria-label="Back to Queries"
                onClick={() => setActiveId(null)}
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
                  <Icon name={saveError ? "alert-circle" : "check-circle"} />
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
            <nav className="pf-workflow" aria-label="Proposal workflow">
              <button type="button" onClick={() => beginSetup(p, false)}>
                <span>1</span>Trip details
                <Icon name="check" />
              </button>
              <button type="button" aria-current="step">
                <span>2</span>
                {isTrip ? "Itinerary" : "Services"}
              </button>
              <button type="button" onClick={() => setPanel("pricing")}>
                <span>3</span>Pricing
              </button>
              <button
                type="button"
                onClick={() => {
                  setClientView(false);
                  setPanel("preview");
                }}
              >
                <span>4</span>Preview
              </button>
              <span className="pf-workflow-meta">
                {modeFor(p)} · {p.travelers} travelers ·{" "}
                {isTrip ? `${p.days.length} days` : kindFor(p)}
              </span>
            </nav>
            <div className="pf-builder-heading">
              <div>
                <h2>
                  {isTrip ? "Build the journey" : "Your service arrangements"}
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
                      setCatalog({ dayId: p.days[0].id, type: kindFor(p) });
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
            <div className="pf-editor-grid">
              <section
                className="pf-itinerary"
                aria-label="Day by day itinerary"
              >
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
                      <DayOverview
                        row={variant === "g"}
                        heading={
                          <div>
                            <span>{dayDate(p, index)}</span>
                            <h3>{d.location || "Add a place"}</h3>
                            <p>{d.title || "Give this day a title"}</p>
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
                                    .reduce((sum, s) => sum + s.price, 0),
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
                              <button
                                type="button"
                                className="pf-service-tile"
                                key={s.id}
                                aria-label={`Edit service: ${s.title} ${s.time} · ${s.type}`}
                                onClick={() => editService(d, s)}
                              >
                                <span data-type={s.type}>
                                  <Icon name={serviceIcon(s.type)} size="lg" />
                                  {s.vendorName ? (
                                    <i title="Vendor attached">
                                      <Icon name="briefcase" size="xs" />
                                    </i>
                                  ) : null}
                                </span>
                                <strong>{s.title}</strong>{" "}
                                <small aria-hidden="true">
                                  {s.time} · {s.type}
                                </small>
                              </button>
                            ))}
                            <button
                              type="button"
                              className="pf-add-service"
                              aria-label={`Add service to day ${index + 1}`}
                              onClick={() =>
                                setCatalog({
                                  dayId: d.id,
                                  type: isTrip ? "All types" : kindFor(p),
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
                      {variant === "f" || d.services.length ? (
                        <div className="pf-day-bottom">
                          <span>
                            {d.services.length}{" "}
                            {d.services.length === 1 ? "service" : "services"}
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
                      {expanded.has(d.id) &&
                      (variant === "f" || d.services.length > 0) ? (
                        <div id={`services-${d.id}`} className="pf-vendor-list">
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
                                    <strong>{money(s.price)}</strong>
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
                                  setCatalog({ dayId: d.id, type: "All types" })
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
                      : kindFor(p)}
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
                  <strong>{money(amountFor(p))}</strong>
                  <small>For all {p.travelers} travelers</small>
                </div>
                <Button
                  leadingIcon="sliders"
                  onClick={() => setPanel("pricing")}
                >
                  Edit pricing & terms
                </Button>
                <div className="pf-summary-note">
                  <Icon name="shield-check" />
                  <p>
                    Internal costs and markup stay with your team. Your client
                    sees the final quote and its inclusions.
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
            </div>
            <footer className="pf-workspace-footer">
              <span>
                <Icon name="info" />
                Example inventory · rates and availability require confirmation
              </span>
              <div>
                <Button
                  leadingIcon="arrow-left"
                  onClick={() => setActiveId(null)}
                >
                  Back to query
                </Button>
                <Button
                  variant="primary"
                  trailingIcon="arrow-right"
                  onClick={() => setPanel("pricing")}
                >
                  Continue to pricing
                </Button>
              </div>
            </footer>
          </>
        )}
      </div>

      {panel === "choose" ? (
        <FolioDialog
          title="Create a proposal"
          description={`${query.id} · ${query.client} · ${query.destination}`}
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
              onClick={() => beginSetup(blankProposal(query))}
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
            <button type="button" onClick={() => setPanel("templates")}>
              <span>
                <Icon name="copy" size="lg" />
              </span>
              <strong>Use an existing proposal</strong>
              <p>
                Choose a previous itinerary, then adapt its dates and details.
              </p>
              <small>
                Start with a template <Icon name="arrow-right" />
              </small>
            </button>
          </div>
        </FolioDialog>
      ) : null}
      {panel === "templates" ? (
        <TemplatePicker
          records={records}
          onClose={closePanel}
          onChoose={(template) => {
            const copy = structuredClone(template);
            copy.id = uid();
            copy.client = query.client;
            copy.queryId = query.id;
            copy.start = query.start;
            copy.travelers = query.travelers;
            copy.decision = undefined;
            copy.revision = undefined;
            copy.requirements = { ...defaults };
            copy.status = "Draft";
            copy.title = `${template.title} for ${query.client}`;
            copy.days = copy.days.map((d) => ({
              ...d,
              id: uid(),
              services: d.services.map((s) => ({ ...s, id: uid() })),
            }));
            copy.pricing = undefined;
            beginSetup(copy);
          }}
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
            additionalFields={
              <section className="pf-extra-requirements">
                <h2>Customer & travel preferences</h2>
                <div className="pd-field-grid">
                  <Field label="Customer type">
                    <select
                      value={requirements.customerType}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          customerType: e.target.value as typeof r.customerType,
                        }))
                      }
                    >
                      <option>Individual</option>
                      <option>Company</option>
                    </select>
                  </Field>
                  <Field label="Departure city">
                    <input
                      value={requirements.departureCity}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          departureCity: e.target.value,
                        }))
                      }
                    />
                  </Field>
                  <Field label="Client email">
                    <input
                      type="email"
                      value={requirements.email}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          email: e.target.value,
                        }))
                      }
                    />
                  </Field>
                  <Field label="Client phone">
                    <input
                      type="tel"
                      value={requirements.phone}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          phone: e.target.value,
                        }))
                      }
                    />
                  </Field>
                  <Field label="Travel area">
                    <select
                      value={requirements.destinationType}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          destinationType: e.target
                            .value as typeof r.destinationType,
                        }))
                      }
                    >
                      <option>Domestic</option>
                      <option>International</option>
                    </select>
                  </Field>
                  <Field label="Preferences / special requests">
                    <textarea
                      rows={2}
                      value={requirements.preferences}
                      onChange={(e) =>
                        setRequirements((r) => ({
                          ...r,
                          preferences: e.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>
              </section>
            }
            onSave={(next) => {
              const saved = { ...next, requirements, queryId: query.id };
              if (creating) setRecords((rows) => [saved, ...rows]);
              else update(saved);
              open(saved);
            }}
          />
        </FolioDialog>
      ) : null}
      {panel === "day" && dayDraft ? (
        <FolioDialog
          title={dayId ? `Edit day ${dayIndex + 1}` : "Add a day"}
          description="Set the place, image, and the story of this day. Services are managed on the itinerary."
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
              if (dayId) updateDay(dayId, dayDraft);
              else update({ days: [...p.days, dayDraft] });
              closePanel();
            }}
          >
            <div className="pd-field-grid">
              <Field label="Date">
                <input
                  type="date"
                  readOnly
                  value={dateAt(p.start, dayId ? dayIndex : p.days.length)}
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
            {dayId ? (
              <div className="pf-day-actions">
                <Button
                  leadingIcon="arrow-up"
                  disabled={dayIndex === 0}
                  onClick={() => {
                    const list = [...p.days];
                    [list[dayIndex - 1], list[dayIndex]] = [
                      list[dayIndex],
                      list[dayIndex - 1],
                    ];
                    update({ days: list });
                  }}
                >
                  Move earlier
                </Button>
                <Button
                  leadingIcon="arrow-down"
                  disabled={dayIndex === p.days.length - 1}
                  onClick={() => {
                    const list = [...p.days];
                    [list[dayIndex + 1], list[dayIndex]] = [
                      list[dayIndex],
                      list[dayIndex + 1],
                    ];
                    update({ days: list });
                  }}
                >
                  Move later
                </Button>
                <Button
                  variant="danger"
                  leadingIcon="trash"
                  disabled={p.days.length === 1}
                  onClick={() =>
                    setConfirmation({
                      title: "Remove this day?",
                      description:
                        "Its services will be removed and following dates will shift earlier.",
                      run: () => {
                        update({ days: p.days.filter((d) => d.id !== dayId) });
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
          day={Math.max(
            0,
            p.days.findIndex((d) => d.id === catalog.dayId),
          )}
          location={p.days.find((d) => d.id === catalog.dayId)?.location || ""}
          initialType={catalog.type}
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
          <ServiceInspector
            sectioned
            key={serviceEdit.service.id + serviceEdit.service.image}
            formId="pf-service-form"
            service={serviceEdit.service}
            dayIndex={p.days.findIndex((d) => d.id === serviceEdit.dayId)}
            position={p.days
              .find((d) => d.id === serviceEdit.dayId)!
              .services.findIndex((s) => s.id === serviceEdit.service.id)}
            totalServices={
              p.days.find((d) => d.id === serviceEdit.dayId)!.services.length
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
            onMove={(offset) => {
              const d = p.days.find((d) => d.id === serviceEdit.dayId)!;
              const list = [...d.services];
              const from = list.findIndex(
                (s) => s.id === serviceEdit.service.id,
              );
              [list[from], list[from + offset]] = [
                list[from + offset],
                list[from],
              ];
              updateDay(d.id, { services: list });
            }}
            onRemove={() =>
              setConfirmation({
                title: "Remove this service?",
                description: serviceEdit.service.title,
                run: () => {
                  updateDay(serviceEdit.dayId, {
                    services: p.days
                      .find((d) => d.id === serviceEdit.dayId)!
                      .services.filter((s) => s.id !== serviceEdit.service.id),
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
          title="Choose an image"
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
                : media.kind === "day"
                  ? "Day image"
                  : "Service image"
            }
            value={
              media.kind === "cover"
                ? p.cover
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
          p={p}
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
          title={clientView ? "Client preview" : "Prepare the client proposal"}
          description={`${p.client} · ${money(amountFor(p))} total for all travelers`}
          onClose={closePanel}
          className={`pf-preview-dialog ${clientView ? "pf-preview-client" : ""}`}
          footer={
            <>
              <Button
                onClick={() =>
                  clientView ? setClientView(false) : closePanel()
                }
              >
                {clientView ? "Back to presentation" : "Close"}
              </Button>
              <div>
                {clientView ? (
                  <Button
                    leadingIcon="download"
                    disabled={exporting}
                    onClick={async () => {
                      setExporting(true);
                      try {
                        const { downloadCustomerDocument } =
                          await import("./folio-export");
                        await downloadCustomerDocument(p);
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
                  <Button leadingIcon="print" onClick={() => window.print()}>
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
              <MobileProposal
                p={p}
                compact={!clientView}
                onDecision={setDecision}
                onRequestChanges={() => setRequestChanges(true)}
              />
            </div>
          </div>
        </FolioDialog>
      ) : null}
      <DecisionDialog
        decision={decision}
        p={p}
        showTerms
        onClose={() => setDecision(null)}
        onSave={(result) => {
          setRecords((rows) =>
            rows.map((row) =>
              row.id === p.id
                ? {
                    ...row,
                    decision: result,
                    revision: undefined,
                    updated: new Date().toISOString(),
                  }
                : row,
            ),
          );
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
              <Button onClick={() => setConfirmation(null)}>Keep it</Button>
              <Button
                variant="danger"
                onClick={() => {
                  confirmation.run();
                  setConfirmation(null);
                }}
              >
                Remove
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
              setRecords((rows) =>
                rows.map((row) =>
                  row.id === p.id
                    ? {
                        ...row,
                        revision: { name, note, at: new Date().toISOString() },
                        decision: undefined,
                        updated: new Date().toISOString(),
                      }
                    : row,
                ),
              );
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
}: {
  records: PlannerProposal[];
  onChoose: (p: PlannerProposal) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const visible = records.filter((p) =>
    `${p.title} ${p.destination}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <FolioDialog
      title="Use an existing proposal"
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
                        Day {s.day} · {money(s.price)}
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
