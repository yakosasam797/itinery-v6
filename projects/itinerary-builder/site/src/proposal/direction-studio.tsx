import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AppShell,
  Button,
  Icon,
  IconButton,
  Modal,
  Toaster,
  toast,
  type IconName,
} from "../../../src/index";
import { BudgetBrowser } from "./budget-browser";
import { serviceCatalog } from "./catalog";
import { MediaInventory } from "./media-inventory";
import { ServicePicker } from "./service-picker";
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
  type EditMode,
  type PlannerDay,
  type PlannerProposal,
  type ProposalKind,
  type TravelQuery,
} from "./direction-model";
import "./direction.css";
import "./elevation.css";

const kindIcons: Record<ProposalKind, IconName> = {
  Trip: "route",
  Visa: "passport",
  Flight: "plane",
  Stay: "bed",
  Transfer: "car",
};
const serviceIcon = (type: string): IconName =>
  type === "Visa"
    ? "passport"
    : serviceTypes.find((s) => s.name === type)?.icon || "ticket";
const requestKinds: ProposalKind[] = [
  "Trip",
  "Visa",
  "Flight",
  "Stay",
  "Transfer",
];
const allTypes = [
  { name: "Visa", icon: "passport" as IconName, hint: "Visa processing" },
  ...serviceTypes,
];
const sectionNames = ["Setup", "Itinerary", "Pricing", "Preview"] as const;
type Section = (typeof sectionNames)[number];
type MediaTarget = "cover" | number | { day: number; serviceId: string };
const field = (label: string, children: ReactNode, hint?: string) => (
  <label className="pd-field">
    <span>{label}</span>
    {children}
    {hint ? <small>{hint}</small> : null}
  </label>
);

export default function DirectionStudio({
  versionSwitcher,
  variant = "d",
}: {
  versionSwitcher: ReactNode;
  variant?: "d" | "e";
}) {
  const isE = variant === "e";
  const [records, setRecords] = useState<PlannerProposal[]>(loadPlanner);
  const [activeId, setActiveId] = useState(() =>
    new URLSearchParams(location.search).get("proposal"),
  );
  const [screen, setScreen] = useState<
    "inbox" | "create" | "editor" | "media" | "client"
  >(() =>
    new URLSearchParams(location.search).get("proposal") ? "client" : "inbox",
  );
  const [section, setSection] = useState<Section>("Itinerary");
  const [listTab, setListTab] = useState("Queries");
  const [draft, setDraft] = useState<PlannerProposal>(() => blankProposal());
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<{ day: number; type: string } | null>(
    null,
  );
  const [mediaTarget, setMediaTarget] = useState<MediaTarget>("cover");
  const [saveError, setSaveError] = useState(false);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);
  const [decision, setDecision] = useState<"Accepted" | "Declined" | null>(
    null,
  );
  const [reviewError, setReviewError] = useState<string[]>([]);
  const [clientWidth, setClientWidth] = useState(false);
  const [visaOpen, setVisaOpen] = useState(false);
  const [mobileDetails, setMobileDetails] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const p = records.find((r) => r.id === activeId) || records[0];
  const dayIndex = Math.min(selectedDay, p.days.length - 1);
  const day = p.days[dayIndex];
  const selected = day.services.find((s) => s.id === selectedService);
  const isTrip = kindFor(p) === "Trip";
  const mode = modeFor(p);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [records]);
  useEffect(() => {
    titleRef.current?.focus();
  }, [screen]);
  const update = (patch: Partial<PlannerProposal>) => {
    setReviewError([]);
    setRecords((rows) =>
      rows.map((row) =>
        row.id === p.id
          ? {
              ...row,
              ...patch,
              status: "Draft",
              decision: undefined,
              updated: new Date().toISOString(),
            }
          : row,
      ),
    );
  };
  const updateDay = (index: number, patch: Partial<PlannerDay>) =>
    update({
      days: p.days.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    });
  const open = (proposal: PlannerProposal) => {
    setActiveId(proposal.id);
    setSection("Itinerary");
    setSelectedDay(0);
    setSelectedService(null);
    setScreen("editor");
    setReviewError([]);
  };
  const create = (query?: TravelQuery) => {
    setDraft(blankProposal(query));
    setScreen("create");
  };
  const chooseDay = (index: number) => {
    setSelectedDay(index);
    setSelectedService(null);
  };
  const focusInspector = () => {
    if (isE) {
      setMobileDetails(true);
      requestAnimationFrame(() => {
        const inspector = document.querySelector<HTMLElement>(".pd-inspector");
        if (inspector) {
          inspector.scrollTop = 0;
          inspector
            .querySelector<HTMLInputElement>("input")
            ?.focus({ preventScroll: true });
        }
      });
      return;
    }
    if (window.matchMedia("(max-width: 700px)").matches) {
      requestAnimationFrame(() =>
        document
          .querySelector(".pd-inspector")
          ?.scrollIntoView({ block: "start" }),
      );
    }
  };
  const addService = (service: Service) => {
    if (!catalog) return;
    const item = { ...service, id: uid() };
    updateDay(catalog.day, {
      services: [...p.days[catalog.day].services, item],
    });
    setSelectedDay(catalog.day);
    setSelectedService(item.id);
    setCatalog(null);
    focusInspector();
    toast("Service added to proposal", { tone: "success" });
  };
  const addCustom = () => {
    const type = isTrip ? "Experience" : kindFor(p);
    const item: Service = {
      id: uid(),
      type,
      title: `New ${type.toLowerCase()} service`,
      description: "",
      time: "09:00",
      price: 0,
      cost: 0,
      image: "",
      layout: "image-left",
      internalNote: "",
      optional: false,
    };
    updateDay(dayIndex, { services: [...day.services, item] });
    setSelectedService(item.id);
    focusInspector();
  };
  const browseServices = (index: number, type: string) => {
    chooseDay(index);
    if (isE) {
      setCatalog({ day: index, type });
      return;
    }
    if (type === "Visa") {
      setVisaOpen(true);
      return;
    }
    setCatalog({ day: index, type });
  };
  const requestMedia = (target: MediaTarget) => {
    setMediaTarget(target);
    setScreen("media");
  };
  const problems = () =>
    [
      !p.title.trim() && "Add a proposal title in Setup.",
      !p.client.trim() && "Add a client name in Setup.",
      isTrip && !p.cover && "Choose a cover image.",
      isTrip &&
        p.days.some((d) => !d.location.trim() || !imageFor(d)) &&
        "Add a place and image for every day.",
      (!isTrip || mode === "Advanced") &&
        !p.days.some((d) => d.services.length) &&
        "Add at least one service.",
      p.days.some((d) =>
        d.services.some(
          (s) => !s.title.trim() || s.price <= 0 || !s.description.trim(),
        ),
      ) && "Give each service a title, description, and price above zero.",
      amountFor(p) <= 0 && "Set the proposal price in Pricing.",
      !p.terms.trim() && "Add payment and cancellation terms in Pricing.",
    ].filter(Boolean) as string[];
  const clientReview = () => {
    const missing = problems();
    if (missing.length) {
      setReviewError(missing);
      return;
    }
    setReviewError([]);
    setScreen("client");
  };
  const nav = (id: string) => {
    setScreen("inbox");
    setListTab(id === "proposals" ? "Proposals" : "Queries");
  };
  const amount = amountFor(p);
  const serviceCount = p.days.reduce((sum, d) => sum + d.services.length, 0);

  if (screen === "client") {
    const requestedId = new URLSearchParams(location.search).get("proposal");
    const unavailable =
      requestedId && !records.some((r) => r.id === requestedId);
    return (
      <div className={`pd-client-root ${isE ? "pe-client-root" : ""}`}>
        <div className="pd-client-tools">
          <Button
            leadingIcon="arrow-left"
            onClick={() => {
              const url = new URL(location.href);
              url.searchParams.delete("proposal");
              history.replaceState(null, "", url);
              setScreen("editor");
            }}
          >
            Back to workspace
          </Button>
          {versionSwitcher}
          <span className="pd-client-label">
            Client view <small>Local preview</small>
          </span>
          <div className="pd-actions">
            <IconButton
              icon="devices"
              aria-label="Toggle phone preview"
              aria-pressed={clientWidth}
              onClick={() => setClientWidth((v) => !v)}
            />
            <Button leadingIcon="print" onClick={() => window.print()}>
              Print / PDF
            </Button>
          </div>
        </div>
        {unavailable ? (
          <div className="pd-empty">
            <Icon name="file-text" />
            <h1>Proposal unavailable</h1>
            <p>
              This preview is saved in the browser where it was created. Open
              the original workspace to review it.
            </p>
          </div>
        ) : (
          <div className={`pd-client-page ${clientWidth ? "pd-phone" : ""}`}>
            {isE ? (
              <MobileProposal p={p} onDecision={setDecision} />
            ) : (
              <ClientProposal p={p} onDecision={setDecision} />
            )}
          </div>
        )}
        <DecisionDialog
          decision={decision}
          showTerms={isE}
          p={p}
          onClose={() => setDecision(null)}
          onSave={(result) => {
            setRecords((rows) =>
              rows.map((row) =>
                row.id === p.id
                  ? {
                      ...row,
                      decision: result,
                      updated: new Date().toISOString(),
                    }
                  : row,
              ),
            );
            setDecision(null);
          }}
        />
        <Toaster />
      </div>
    );
  }
  return (
    <AppShell
      key={variant}
      className={`pd-shell ${isE ? "pe-shell" : ""}`}
      height="100dvh"
      defaultCollapsed={!isE}
      brand={
        isE ? (
          <div className="pe-sidebar-brand">
            <div>
              <Icon name="map-pinned" size="xl" />
              <span>
                <strong>Paryatech</strong>
                <small>Travel workspace</small>
              </span>
            </div>
            <button
              type="button"
              className="pe-sidebar-search"
              onClick={() => {
                nav("queries");
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLInputElement>(
                      '[aria-label="Search requests"]',
                    )
                    ?.focus(),
                );
              }}
            >
              <Icon name="search" />
              Search workspace
              <Icon name="chevron-right" />
            </button>
          </div>
        ) : undefined
      }
      brandMark={<Icon name="map-pinned" size="xl" />}
      brandLabel="Parya travel workspace"
      navGroups={[
        {
          id: "work",
          label: isE ? "Workspace" : undefined,
          items: [
            { id: "queries", label: "Queries", icon: "queries" },
            { id: "proposals", label: "Proposals", icon: "file-text" },
          ],
        },
      ]}
      activeNavId={
        screen === "inbox" && listTab === "Queries" ? "queries" : "proposals"
      }
      onNavigate={nav}
      sidebarFooter={
        isE ? (
          <div className="pe-sidebar-footer">
            <span className="pd-avatar">W</span>
            <div>
              <strong>Wanderlust Travel</strong>
              <small>Agency workspace</small>
            </div>
          </div>
        ) : undefined
      }
      breadcrumbs={[{ label: "Workspace" }, { label: "Proposals" }]}
      topbarActions={
        <div className="pd-top-actions">
          {versionSwitcher}
          <span className="pd-agency">
            <span>W</span> Wanderlust Travel
          </span>
        </div>
      }
    >
      <div
        className={`pd-app ${isE ? `pe-screen-${screen} pe-stage-${section.toLowerCase()} ${mobileDetails ? "pe-show-details" : ""}` : ""}`}
      >
        <div className="pd-local-note">
          <span>
            <Icon name="circle-dashed" /> Proposal workspace
          </span>
          <span>
            Example queries & vendor inventory <b>•</b> Saved in this browser
          </span>
        </div>
        {saveError ? (
          <div className="pd-error" role="alert">
            Browser storage is full. Your latest changes have not been saved.
            Free some browser storage before closing this page.
          </div>
        ) : null}
        {screen === "inbox" ? (
          <QueryInbox
            records={records}
            tab={listTab}
            onTab={setListTab}
            onCreate={create}
            onOpen={open}
            titleRef={titleRef}
          />
        ) : null}
        {screen === "create" ? (
          <SetupForm
            viewport={isE}
            key={draft.id}
            initial={draft}
            creating
            onCancel={() => setScreen("inbox")}
            onSave={(next) => {
              setRecords((rows) => [next, ...rows]);
              open(next);
              toast("Proposal created. Build your itinerary next.", {
                tone: "success",
              });
            }}
          />
        ) : null}
        {screen === "editor" || screen === "media" ? (
          <>
            <header className="pd-proposal-heading">
              <div className="pd-proposal-ident">
                <IconButton
                  icon="arrow-left"
                  aria-label="Back to all queries"
                  onClick={() => setScreen("inbox")}
                />
                <div>
                  <p>
                    {p.queryId || "New request"}{" "}
                    <span>/ {kindFor(p)} proposal</span>
                  </p>
                  <h1 ref={titleRef} tabIndex={-1}>
                    {p.title}
                  </h1>
                </div>
                <span className="pd-status">
                  {p.decision?.status || p.status}
                </span>
              </div>
              <div className="pd-actions">
                <span className="pd-saved">
                  <Icon name={saveError ? "alert-circle" : "check-circle"} />
                  {saveError ? "Unsaved" : "Saved locally"}
                </span>
                <Button
                  variant="primary"
                  leadingIcon="eye"
                  onClick={() => {
                    setSection("Preview");
                    setScreen("editor");
                  }}
                >
                  Preview proposal
                </Button>
              </div>
            </header>
            <nav className="pd-toolbar" aria-label="Proposal stages">
              <div className="pd-stage-list">
                {sectionNames.map((name, index) => (
                  <button
                    key={name}
                    type="button"
                    aria-current={section === name ? "step" : undefined}
                    onClick={() => {
                      setSection(name);
                      setScreen("editor");
                      setReviewError([]);
                    }}
                  >
                    <span>{index + 1}</span>
                    {name === "Itinerary" && !isTrip ? "Services" : name}
                  </button>
                ))}
              </div>
              <span className="pd-toolbar-meta">
                {p.travelers} travelers <b>•</b>{" "}
                {isTrip ? `${p.days.length} days` : kindFor(p)} <b>•</b>{" "}
                {money(amount)}
              </span>
            </nav>
            {screen === "media" ? (
              <section className="pd-media-page">
                <Button
                  leadingIcon="arrow-left"
                  onClick={() => setScreen("editor")}
                >
                  Back to {section.toLowerCase()}
                </Button>
                <h2>
                  {typeof mediaTarget === "object"
                    ? "Service image"
                    : mediaTarget === "cover"
                      ? "Proposal cover"
                      : `Day ${mediaTarget + 1} image`}
                </h2>
                <MediaInventory
                  label={
                    typeof mediaTarget === "object"
                      ? "Service image"
                      : mediaTarget === "cover"
                        ? "Cover image"
                        : "Day image"
                  }
                  value={
                    typeof mediaTarget === "object"
                      ? p.days[mediaTarget.day].services.find(
                          (s) => s.id === mediaTarget.serviceId,
                        )?.image || ""
                      : mediaTarget === "cover"
                        ? p.cover
                        : p.days[mediaTarget].image || ""
                  }
                  onChange={(image) => {
                    if (typeof mediaTarget === "object")
                      updateDay(mediaTarget.day, {
                        services: p.days[mediaTarget.day].services.map((s) =>
                          s.id === mediaTarget.serviceId ? { ...s, image } : s,
                        ),
                      });
                    else if (mediaTarget === "cover") update({ cover: image });
                    else updateDay(mediaTarget, { image });
                  }}
                />
                <Button variant="primary" onClick={() => setScreen("editor")}>
                  Done
                </Button>
              </section>
            ) : null}
            {screen === "editor" && section === "Setup" ? (
              <SetupForm
                viewport={isE}
                key={p.id}
                initial={p}
                onCancel={() => setSection("Itinerary")}
                onSave={(next) => {
                  update(next);
                  setSelectedDay(0);
                  setSelectedService(null);
                  setSection("Itinerary");
                }}
              />
            ) : null}
            {screen === "editor" && section === "Itinerary" ? (
              <>
                <div className="pd-builder-bar">
                  <div>
                    <h2>{isTrip ? "Build the journey" : "Add the services"}</h2>
                    <p>
                      {isTrip
                        ? `${dateLabel(p.start)} — ${dateLabel(dateAt(p.start, p.days.length - 1))}`
                        : `${p.client} · ${p.destination}`}
                    </p>
                  </div>
                  <div className="pd-actions">
                    {isTrip && !isE ? (
                      <ModeSwitch
                        value={mode}
                        onChange={(editMode) => {
                          update({ editMode });
                          setSelectedService(null);
                        }}
                      />
                    ) : null}
                    <Button
                      leadingIcon="plus"
                      onClick={() => {
                        if (!isTrip) {
                          browseServices(0, kindFor(p));
                          return;
                        }
                        if (p.days.length >= 60) {
                          toast("This proposal supports up to 60 days.");
                          return;
                        }
                        update({
                          days: [
                            ...p.days,
                            newDay(p.destination.split(",")[0]),
                          ],
                        });
                        chooseDay(p.days.length);
                      }}
                    >
                      Add {isTrip ? "day" : "service"}
                    </Button>
                  </div>
                </div>
                <div className="pd-workbench">
                  <section
                    className="pd-timeline"
                    aria-label="Day by day itinerary"
                  >
                    {isTrip && mode === "Simple" ? (
                      <div className="pd-mode-explainer">
                        <Icon name="image" />
                        <span>
                          A date, a place, a picture. Keep each day simple.
                        </span>
                      </div>
                    ) : (
                      <div className="pd-mode-explainer">
                        <Icon name="route" />
                        <span>
                          {isTrip
                            ? "Your whole trip, one day at a time. Select a service to edit its details."
                            : "Add a vendor offering, or enter your own service details."}
                        </span>
                      </div>
                    )}
                    {p.days.map((d, i) => (
                      <div
                        className={`pd-day-row ${dayIndex === i ? "is-selected" : ""}`}
                        key={d.id}
                      >
                        <button
                          type="button"
                          className="pd-day-marker"
                          aria-pressed={dayIndex === i}
                          onClick={() => {
                            chooseDay(i);
                            focusInspector();
                          }}
                        >
                          <span className="pd-sr-only">Select </span>
                          <span>{isTrip ? "Day" : "Item"} </span>{" "}
                          <strong>{i + 1}</strong>
                        </button>
                        <div className="pd-day-content">
                          <div className="pd-day-top">
                            <button
                              type="button"
                              onClick={() => {
                                chooseDay(i);
                                focusInspector();
                              }}
                            >
                              <strong>
                                {isTrip
                                  ? d.location || "Add a place"
                                  : kindFor(p)}
                              </strong>
                              <span>
                                {dayDate(p, i)}
                                {isTrip && d.title ? ` · ${d.title}` : ""}
                              </span>
                            </button>
                            <span>
                              {mode === "Advanced" || !isTrip
                                ? money(
                                    d.services
                                      .filter((s) => !s.optional)
                                      .reduce((sum, s) => sum + s.price, 0),
                                  )
                                : null}
                            </span>
                          </div>
                          {mode === "Simple" && isTrip ? (
                            <button
                              type="button"
                              className="pd-simple-day"
                              onClick={() => {
                                chooseDay(i);
                                focusInspector();
                              }}
                            >
                              <span className="pd-sr-only">
                                Edit day {i + 1}:{" "}
                              </span>
                              {imageFor(d) ? (
                                <img
                                  src={imageFor(d)}
                                  alt={d.location || "Day image"}
                                />
                              ) : (
                                <div className="pd-no-image">
                                  <Icon name="image" />
                                  <span>Add a day image</span>
                                </div>
                              )}
                              <span>
                                {d.title || "Your day, at a glance"}
                                <small>
                                  {d.location || "Choose a destination"}
                                </small>
                                <Icon name="pencil" />
                              </span>
                            </button>
                          ) : (
                            <div className="pd-service-track">
                              {d.services.map((s) => (
                                <button
                                  className={`pd-service-node ${s.id === selectedService && i === dayIndex ? "is-active" : ""}`}
                                  type="button"
                                  key={s.id}
                                  onClick={() => {
                                    setSelectedDay(i);
                                    setSelectedService(s.id);
                                    focusInspector();
                                  }}
                                  aria-pressed={
                                    s.id === selectedService && i === dayIndex
                                  }
                                >
                                  <span
                                    className="pd-node-circle"
                                    data-type={s.type}
                                  >
                                    <Icon
                                      name={serviceIcon(s.type)}
                                      size="xl"
                                    />
                                    {s.vendorId ? (
                                      <span
                                        title="Vendor attached"
                                        className="pd-vendor-dot"
                                      >
                                        <Icon name="briefcase" size="xs" />
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="pd-sr-only">Edit </span>
                                  <strong>{s.title}</strong>{" "}
                                  <small>
                                    {s.time}
                                    {s.optional
                                      ? " · Optional"
                                      : ` · ${s.type}`}
                                  </small>
                                </button>
                              ))}
                              <button
                                type="button"
                                className="pd-add-node"
                                aria-label={`Add service to day ${i + 1}`}
                                onClick={() => {
                                  browseServices(
                                    i,
                                    isTrip ? "All types" : kindFor(p),
                                  );
                                }}
                              >
                                <span>
                                  <Icon name="plus" size="lg" />
                                </span>
                                <strong>Add service</strong>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {isTrip ? (
                      <button
                        type="button"
                        className="pd-add-day-bottom"
                        onClick={() => {
                          if (p.days.length >= 60) return;
                          update({
                            days: [
                              ...p.days,
                              newDay(p.destination.split(",")[0]),
                            ],
                          });
                          chooseDay(p.days.length);
                        }}
                        disabled={p.days.length >= 60}
                      >
                        <Icon name="plus" /> Add another day{" "}
                        <span>{dateLabel(dateAt(p.start, p.days.length))}</span>
                      </button>
                    ) : null}
                  </section>
                  <aside
                    className="pd-inspector"
                    aria-label={selected ? "Service details" : "Day details"}
                  >
                    {isE ? (
                      <div className="pe-detail-mobile-back">
                        <Button
                          leadingIcon="arrow-left"
                          onClick={() => setMobileDetails(false)}
                        >
                          Back to itinerary
                        </Button>
                      </div>
                    ) : null}
                    {selected ? (
                      <ServiceInspector
                        key={selected.id}
                        service={selected}
                        dayIndex={dayIndex}
                        totalServices={day.services.length}
                        position={day.services.findIndex(
                          (s) => s.id === selected.id,
                        )}
                        onSave={(service) => {
                          updateDay(dayIndex, {
                            services: day.services.map((s) =>
                              s.id === service.id ? service : s,
                            ),
                          });
                        }}
                        onBack={() => setSelectedService(null)}
                        onMedia={() =>
                          requestMedia({
                            day: dayIndex,
                            serviceId: selected.id,
                          })
                        }
                        onMove={(offset) => {
                          const list = [...day.services];
                          const from = list.findIndex(
                            (s) => s.id === selected.id,
                          );
                          const to = from + offset;
                          if (to < 0 || to >= list.length) return;
                          [list[from], list[to]] = [list[to], list[from]];
                          updateDay(dayIndex, { services: list });
                        }}
                        onRemove={() =>
                          setConfirm({
                            title: "Remove this service?",
                            description: `${selected.title} will be removed from day ${dayIndex + 1}.`,
                            action: () => {
                              updateDay(dayIndex, {
                                services: day.services.filter(
                                  (s) => s.id !== selected.id,
                                ),
                              });
                              setSelectedService(null);
                            },
                          })
                        }
                      />
                    ) : (
                      <>
                        <div className="pd-inspector-head">
                          <span>
                            <Icon
                              name={
                                isTrip ? "map-pin" : serviceIcon(kindFor(p))
                              }
                            />
                            {isTrip
                              ? `Day ${dayIndex + 1} details`
                              : "Service proposal"}
                          </span>
                          <small>{dayDate(p, dayIndex)}</small>
                        </div>
                        <div className="pd-inspector-body">
                          {field(
                            "Place",
                            <input
                              value={day.location}
                              onChange={(e) =>
                                updateDay(dayIndex, {
                                  location: e.target.value,
                                })
                              }
                              placeholder="e.g. Ubud, Bali"
                            />,
                          )}
                          {field(
                            "Day title (optional)",
                            <input
                              value={day.title}
                              onChange={(e) =>
                                updateDay(dayIndex, { title: e.target.value })
                              }
                              placeholder="A warm island welcome"
                            />,
                          )}
                          <div className="pd-image-chooser">
                            <span>Day image</span>
                            <button
                              type="button"
                              onClick={() => requestMedia(dayIndex)}
                            >
                              {imageFor(day) ? (
                                <img
                                  src={imageFor(day)}
                                  alt={day.location || "Selected day image"}
                                />
                              ) : (
                                <div>
                                  <Icon name="image" />
                                  Choose an image
                                </div>
                              )}
                              <span>
                                <Icon name="pencil" /> Change image
                              </span>
                            </button>
                          </div>
                          {mode === "Advanced" || !isTrip ? (
                            <>
                              {field(
                                "Day description",
                                <textarea
                                  rows={3}
                                  value={day.description}
                                  onChange={(e) =>
                                    updateDay(dayIndex, {
                                      description: e.target.value,
                                    })
                                  }
                                  placeholder="What should the traveler know?"
                                />,
                              )}
                              {!isE ? (
                                <Button
                                  leadingIcon="plus"
                                  variant="primary"
                                  onClick={() =>
                                    browseServices(
                                      dayIndex,
                                      isTrip ? "All types" : kindFor(p),
                                    )
                                  }
                                >
                                  Add vendor service
                                </Button>
                              ) : null}
                              {!isE ? (
                                <Button
                                  leadingIcon="pencil"
                                  onClick={addCustom}
                                >
                                  Add custom service
                                </Button>
                              ) : null}
                            </>
                          ) : (
                            <p className="pd-inspector-tip">
                              <Icon name="info" />
                              {isE
                                ? "Need hotels, transfers, or activities? Choose Advanced in Setup. Your day details will stay."
                                : "Need hotels, transfers, or activities? Switch to Advanced. Your day details will stay."}
                            </p>
                          )}
                          {isTrip ? (
                            <div className="pd-day-tools">
                              <IconButton
                                icon="arrow-up"
                                aria-label="Move day earlier"
                                disabled={dayIndex === 0}
                                onClick={() => {
                                  const days = [...p.days];
                                  [days[dayIndex - 1], days[dayIndex]] = [
                                    days[dayIndex],
                                    days[dayIndex - 1],
                                  ];
                                  update({ days });
                                  chooseDay(dayIndex - 1);
                                }}
                              />
                              <IconButton
                                icon="arrow-down"
                                aria-label="Move day later"
                                disabled={dayIndex === p.days.length - 1}
                                onClick={() => {
                                  const days = [...p.days];
                                  [days[dayIndex + 1], days[dayIndex]] = [
                                    days[dayIndex],
                                    days[dayIndex + 1],
                                  ];
                                  update({ days });
                                  chooseDay(dayIndex + 1);
                                }}
                              />
                              <Button
                                leadingIcon="trash"
                                disabled={p.days.length === 1}
                                onClick={() =>
                                  setConfirm({
                                    title: `Remove day ${dayIndex + 1}?`,
                                    description:
                                      "This will also remove the day's services. The following days will move one date earlier.",
                                    action: () => {
                                      update({
                                        days: p.days.filter(
                                          (_, i) => i !== dayIndex,
                                        ),
                                      });
                                      chooseDay(Math.max(0, dayIndex - 1));
                                    },
                                  })
                                }
                              >
                                Remove day
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </>
                    )}
                    <div className="pd-inspector-summary">
                      <span>
                        {p.travelers} travelers · {p.groups || 1} group
                        {(p.groups || 1) > 1 ? "s" : ""}
                      </span>
                      <strong>{money(amount)}</strong>
                      <small>Proposal total</small>
                    </div>
                  </aside>
                </div>
                <footer className="pd-builder-footer">
                  <span>
                    <Icon name="shield-check" />
                    Supplier availability is confirmed separately.
                  </span>
                  <Button
                    variant="primary"
                    trailingIcon="arrow-right"
                    onClick={() => setSection("Pricing")}
                  >
                    Continue to pricing
                  </Button>
                </footer>
              </>
            ) : null}
            {screen === "editor" && section === "Pricing" ? (
              <Pricing
                viewport={isE}
                key={p.id}
                p={p}
                onSave={(patch) => {
                  update(patch);
                  setSection("Preview");
                }}
              />
            ) : null}
            {screen === "editor" && section === "Preview" ? (
              <section className="pd-review-stage">
                <div className="pd-review-settings">
                  <h2>Make it theirs.</h2>
                  <p>
                    Review what your client will see before they make a
                    decision.
                  </p>
                  <button
                    type="button"
                    className="pd-cover-button"
                    onClick={() => requestMedia("cover")}
                  >
                    {p.cover ? (
                      <img src={p.cover} alt="Proposal cover" />
                    ) : (
                      <span>
                        <Icon name="image" />
                        Choose a cover image
                      </span>
                    )}
                    <span>
                      <Icon name="pencil" />
                      Change cover
                    </span>
                  </button>
                  {field(
                    "Introduction",
                    <textarea
                      value={p.intro}
                      rows={5}
                      onChange={(e) => update({ intro: e.target.value })}
                      placeholder="A personal note about the trip…"
                    />,
                  )}
                  <div className="pd-review-facts">
                    <span>
                      <Icon name="users" />
                      {p.client}
                    </span>
                    <span>
                      <Icon name="calendar" />
                      {dateLabel(p.start)}
                    </span>
                    <span>
                      <Icon name="route" />
                      {isTrip ? `${p.days.length} days` : kindFor(p)}
                      {serviceCount > 0 ? ` / ${serviceCount} services` : ""}
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    leadingIcon="eye"
                    onClick={clientReview}
                  >
                    Open client preview
                  </Button>
                  <p className="pd-subtle">
                    Accept and decline are saved locally in this demo. No
                    proposal is sent or published.
                  </p>
                  {reviewError.length ? (
                    <div className="pd-error" role="alert">
                      <strong>Before client review</strong>
                      <ul>
                        {reviewError.map((error) => (
                          <li key={error}>{error}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {p.decision ? (
                    <div className="pd-response">
                      <Icon
                        name={
                          p.decision.status === "Accepted"
                            ? "check-circle"
                            : "x-circle"
                        }
                      />
                      <strong>
                        {p.decision.status} by {p.decision.name}
                      </strong>
                      <p>{p.decision.note || "No comment added."}</p>
                      <small>
                        Local response ·{" "}
                        {new Date(p.decision.at).toLocaleString("en-IN")}
                      </small>
                    </div>
                  ) : null}
                </div>
                <div className="pd-preview-paper">
                  {isE ? (
                    <MobileProposal p={p} compact />
                  ) : (
                    <ClientProposal p={p} compact />
                  )}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </div>
      {catalog && isE ? (
        <ServicePicker
          day={catalog.day}
          location={p.days[catalog.day].location}
          initialType={catalog.type}
          onChoose={addService}
          onClose={() => setCatalog(null)}
        />
      ) : catalog ? (
        <BudgetBrowser
          services={serviceCatalog}
          initialType={catalog.type}
          initialBudget="All budgets"
          onChoose={addService}
          onClose={() => setCatalog(null)}
        />
      ) : null}
      <Modal
        open={visaOpen}
        onOpenChange={setVisaOpen}
        title="Add a visa service"
        description="Visa supplier inventory isn't connected in this demo. Enter your supplier, processing time, documents, and price directly."
        footer={
          <>
            <Button onClick={() => setVisaOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                addCustom();
                setVisaOpen(false);
              }}
            >
              Add custom visa service
            </Button>
          </>
        }
      >
        <p>
          Visa requirements and availability must be confirmed with your
          supplier before quoting.
        </p>
      </Modal>
      <Modal
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.title || "Confirm removal"}
        description={confirm?.description}
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                confirm?.action();
                setConfirm(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p>This change will update the saved draft.</p>
      </Modal>
    </AppShell>
  );
}

function ModeSwitch({
  value,
  onChange,
}: {
  value: EditMode;
  onChange: (mode: EditMode) => void;
}) {
  return (
    <div
      className="pd-mode-switch"
      role="group"
      aria-label="Itinerary detail level"
    >
      {(["Simple", "Advanced"] as const).map((mode) => (
        <button
          type="button"
          key={mode}
          aria-pressed={mode === value}
          onClick={() => onChange(mode)}
        >
          <Icon name={mode === "Simple" ? "image" : "route"} />
          {mode}
        </button>
      ))}
    </div>
  );
}

function QueryInbox({
  records,
  tab,
  onTab,
  onCreate,
  onOpen,
  titleRef,
}: {
  records: PlannerProposal[];
  tab: string;
  onTab: (tab: string) => void;
  onCreate: (query?: TravelQuery) => void;
  onOpen: (p: PlannerProposal) => void;
  titleRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All requests");
  const [page, setPage] = useState(0);
  const pending = queries.filter(
    (q) => !records.some((r) => r.queryId === q.id),
  );
  const match = (client: string, destination: string, kind: string) =>
    `${client} ${destination}`.toLowerCase().includes(search.toLowerCase()) &&
    (filter === "All requests" ||
      (filter === "Trips" ? kind === "Trip" : kind !== "Trip"));
  const visibleQueries = pending.filter((q) =>
    match(`${q.id} ${q.client}`, q.destination, q.kind),
  );
  const proposals = records
    .filter((p) => match(`${p.title} ${p.client}`, p.destination, kindFor(p)))
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const visibleProposals = proposals.slice(page * 8, page * 8 + 8);
  const featured = records[0];
  return (
    <section className="pd-inbox">
      <header className="pd-inbox-heading">
        <div>
          <p>Your next great journey starts here.</p>
          <h1 ref={titleRef} tabIndex={-1}>
            Create proposal
          </h1>
          <span>Turn a travel query into a trip worth looking forward to.</span>
        </div>
        <Button variant="primary" leadingIcon="plus" onClick={() => onCreate()}>
          Create new proposal
        </Button>
      </header>
      <div className="pd-entry-grid">
        <div className="pd-start-note">
          <div className="pd-start-icon">
            <Icon name="route" size="xl" />
          </div>
          <div>
            <h2>One trip. Every detail connected.</h2>
            <p>
              Build a complete journey, or quote just a flight, visa, stay, or
              transfer.
            </p>
            <div className="pd-process">
              <span>Query</span>
              <Icon name="chevron-right" />
              <span>Proposal</span>
              <Icon name="chevron-right" />
              <span>Client decision</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="pd-continue"
          onClick={() => onOpen(featured)}
        >
          <img src={featured.cover || images.cover} alt="" />
          <span>
            <small>Continue editing</small>
            <strong>{featured.title}</strong>
            <span>{featured.client}</span>
          </span>
          <Icon name="arrow-right" />
        </button>
      </div>
      <div className="pd-queue">
        <div className="pd-queue-top">
          <nav aria-label="Request lists">
            {["Queries", "Proposals"].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={name === tab}
                onClick={() => {
                  onTab(name);
                  setPage(0);
                }}
              >
                {name}
                <span>
                  {name === "Queries" ? pending.length : records.length}
                </span>
              </button>
            ))}
          </nav>
          <span className="pd-queue-caption">
            {tab === "Queries"
              ? "Queries awaiting a proposal"
              : "Your saved proposal workspace"}
          </span>
        </div>
        <div className="pd-list-tools">
          <label className="pd-search">
            <Icon name="search" />
            <input
              aria-label="Search requests"
              placeholder="Search client, destination, or reference…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="pd-filter">
            <Icon name="filter" />
            <select
              aria-label="Filter request type"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option>All requests</option>
              <option>Trips</option>
              <option>Individual services</option>
            </select>
          </label>
          <span>
            {tab === "Queries" ? visibleQueries.length : proposals.length}{" "}
            results
          </span>
        </div>
        <div className="pd-table-wrap">
          <table className="pd-query-table">
            <thead>
              <tr>
                <th>Client & request</th>
                <th>Destination</th>
                <th>Travel details</th>
                <th>{tab === "Queries" ? "Budget" : "Proposal total"}</th>
                <th>Status</th>
                <th>
                  <span className="pd-sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tab === "Queries"
                ? visibleQueries.map((q) => (
                    <tr key={q.id}>
                      <td>
                        <div className="pd-client-cell">
                          <span className="pd-initials">{q.initials}</span>
                          <div>
                            <strong>{q.client}</strong>
                            <small>
                              {q.id} · {q.received}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>{q.destination}</strong>
                        <small>
                          <Icon name={kindIcons[q.kind]} />
                          {q.kind === "Trip"
                            ? "Complete trip"
                            : `${q.kind} only`}
                        </small>
                      </td>
                      <td>
                        <strong>{dateLabel(q.start)}</strong>
                        <small>
                          {q.travelers} traveler{q.travelers > 1 ? "s" : ""}
                          {q.kind === "Trip" ? ` · ${q.nights} nights` : ""}
                        </small>
                      </td>
                      <td>
                        <strong>{money(q.budget)}</strong>
                        <small>For all travelers</small>
                      </td>
                      <td>
                        <span className="pd-status pd-status-new">
                          New query
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pd-row-action"
                          aria-label={`Create proposal for ${q.client}`}
                          onClick={() => onCreate(q)}
                        >
                          Create proposal <Icon name="arrow-right" />
                        </button>
                      </td>
                    </tr>
                  ))
                : visibleProposals.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="pd-client-cell">
                          <span className="pd-initials">
                            <Icon name={kindIcons[kindFor(row)]} />
                          </span>
                          <div>
                            <strong>{row.client}</strong>
                            <small>{row.title}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>{row.destination}</strong>
                        <small>{kindFor(row)}</small>
                      </td>
                      <td>
                        <strong>{dateLabel(row.start)}</strong>
                        <small>
                          {row.travelers} travelers
                          {kindFor(row) === "Trip"
                            ? ` · ${row.days.length} days`
                            : ""}
                        </small>
                      </td>
                      <td>
                        <strong>{money(amountFor(row))}</strong>
                        <small>For all travelers</small>
                      </td>
                      <td>
                        <span className="pd-status">
                          {row.decision?.status || row.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pd-row-action"
                          aria-label={`Open ${row.title}`}
                          onClick={() => onOpen(row)}
                        >
                          Open proposal <Icon name="arrow-right" />
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {(tab === "Queries" ? visibleQueries.length : proposals.length) ===
        0 ? (
          <div className="pd-empty">
            <Icon name="search" />
            <h3>
              {search || filter !== "All requests"
                ? "No matching requests"
                : "You're all caught up"}
            </h3>
            <p>
              {search || filter !== "All requests"
                ? "Try another search or clear your filters."
                : "Create a proposal from scratch whenever you're ready."}
            </p>
            <Button
              onClick={() => {
                setSearch("");
                setFilter("All requests");
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : null}
        <footer className="pd-queue-footer">
          <span>
            <Icon name="info" />
            Example queries. CRM connection comes later.
          </span>
          {tab === "Proposals" && proposals.length > 8 ? (
            <div className="pd-actions">
              <Button
                disabled={page === 0}
                onClick={() => setPage((n) => n - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page + 1} of {Math.ceil(proposals.length / 8)}
              </span>
              <Button
                disabled={(page + 1) * 8 >= proposals.length}
                onClick={() => setPage((n) => n + 1)}
              >
                Next
              </Button>
            </div>
          ) : (
            <span>Start with a query, or create from scratch.</span>
          )}
        </footer>
      </div>
    </section>
  );
}

export function SetupForm({
  initial,
  creating = false,
  onSave,
  onCancel,
  viewport = false,
  modal = false,
  additionalFields,
}: {
  initial: PlannerProposal;
  creating?: boolean;
  onSave: (p: PlannerProposal) => void;
  onCancel: () => void;
  viewport?: boolean;
  modal?: boolean;
  additionalFields?: ReactNode;
}) {
  const [draft, setDraft] = useState(initial);
  const [end, setEnd] = useState(
    dateAt(initial.start, initial.days.length - 1),
  );
  const [error, setError] = useState("");
  const [trim, setTrim] = useState<PlannerProposal | null>(null);
  const patch = (value: Partial<PlannerProposal>) =>
    setDraft((p) => ({ ...p, ...value }));
  const kind = kindFor(draft);
  const adults = draft.travelers - (draft.children || 0) - (draft.infants || 0);
  const save = (event: FormEvent) => {
    event.preventDefault();
    const length =
      kind === "Trip"
        ? Math.round(
            (new Date(`${end}T12:00:00Z`).getTime() -
              new Date(`${draft.start}T12:00:00Z`).getTime()) /
              86400000,
          ) + 1
        : 1;
    if (!Number.isInteger(length) || length < 1 || length > 60) {
      setError("Choose a return date on or after departure, within 60 days.");
      return;
    }
    if ((draft.groups || 1) > draft.travelers) {
      setError(
        "The number of travel groups cannot exceed the number of travelers.",
      );
      return;
    }
    if (draft.travelers > 100) {
      setError("This proposal supports up to 100 travelers across all groups.");
      return;
    }
    const next = {
      ...draft,
      title: draft.title.trim(),
      client: draft.client.trim(),
      destination: draft.destination.trim(),
      days: Array.from(
        { length },
        (_, i) => draft.days[i] || newDay(draft.destination.split(",")[0]),
      ),
      updated: new Date().toISOString(),
    };
    if (!next.title || !next.client || !next.destination) {
      setError("Enter a title, client, and destination.");
      return;
    }
    if (!creating && length < initial.days.length) {
      setTrim(next);
      return;
    }
    onSave(next);
  };
  const actions = (
    <div className="pd-form-footer">
      <Button onClick={onCancel}>Cancel</Button>
      <Button type="submit" variant="primary" trailingIcon="arrow-right">
        {creating ? "Create proposal" : "Save trip details"}
      </Button>
    </div>
  );
  return (
    <form className="pd-setup-page" onSubmit={save}>
      {!modal ? (
        <div className="pd-setup-intro">
          <Button leadingIcon="arrow-left" onClick={onCancel}>
            {creating ? "All queries" : "Back to itinerary"}
          </Button>
          <h1>{creating ? "Create new proposal" : "Trip details"}</h1>
          <p>
            {creating
              ? "Start with the basics. You'll shape the details next."
              : "Keep the essentials in one place."}
          </p>
        </div>
      ) : null}
      <div className="pd-setup-layout">
        <div className="pd-setup-fields">
          <section>
            <div className="pd-section-title">
              <Icon name="file-plus" />
              <div>
                <h2>What are we planning?</h2>
                <p>A full itinerary or a single service.</p>
              </div>
            </div>
            <div
              className="pd-kind-picker"
              role="group"
              aria-label="Proposal type"
            >
              {requestKinds.map((item) => (
                <button
                  type="button"
                  key={item}
                  disabled={!creating && item !== kind}
                  aria-pressed={item === kind}
                  onClick={() =>
                    patch({
                      kind: item,
                      editMode: item === "Trip" ? "Simple" : "Advanced",
                    })
                  }
                >
                  <Icon name={kindIcons[item]} size="lg" />
                  <strong>{item}</strong>
                  <small>
                    {item === "Trip" ? "Multiple services" : "Service only"}
                  </small>
                  {kind === item ? <Icon name="check-circle" /> : null}
                </button>
              ))}
            </div>
          </section>
          <section>
            <div className="pd-section-title">
              <Icon name="users" />
              <div>
                <h2>The people & the plan</h2>
                <p>
                  {draft.queryId
                    ? `Pre-filled from ${draft.queryId}. Adjust anything below.`
                    : "Who is this proposal for?"}
                </p>
              </div>
            </div>
            <div className="pd-field-grid">
              {field(
                "Proposal title",
                <input
                  required
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder={
                    kind === "Trip"
                      ? "e.g. Five days of island time"
                      : `${kind} booking proposal`
                  }
                />,
              )}
              {field(
                "Client / lead traveler",
                <input
                  required
                  maxLength={120}
                  value={draft.client}
                  onChange={(e) => patch({ client: e.target.value })}
                  placeholder="Full name or company"
                />,
              )}
              {field(
                "Destination / route",
                <input
                  required
                  maxLength={160}
                  value={draft.destination}
                  onChange={(e) => patch({ destination: e.target.value })}
                  placeholder="e.g. Bali, Indonesia"
                />,
              )}
              {field(
                kind === "Trip" ? "Departure date" : "Service date",
                <input
                  required
                  type="date"
                  value={draft.start}
                  onChange={(e) => {
                    patch({ start: e.target.value });
                    if (e.target.value > end) setEnd(e.target.value);
                  }}
                />,
              )}
              {kind === "Trip"
                ? field(
                    "Return date",
                    <input
                      required
                      type="date"
                      min={draft.start}
                      max={dateAt(draft.start, 59)}
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />,
                  )
                : null}
            </div>
            <div className="pd-traveler-fields">
              {field(
                "Adults",
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  value={adults}
                  onChange={(e) =>
                    patch({
                      travelers:
                        Number(e.target.value) +
                        (draft.children || 0) +
                        (draft.infants || 0),
                    })
                  }
                />,
              )}
              {field(
                "Children",
                <input
                  required
                  type="number"
                  min={0}
                  max={99}
                  value={draft.children || 0}
                  onChange={(e) =>
                    patch({
                      children: Number(e.target.value),
                      travelers:
                        adults + Number(e.target.value) + (draft.infants || 0),
                    })
                  }
                />,
              )}
              {field(
                "Infants",
                <input
                  required
                  type="number"
                  min={0}
                  max={99}
                  value={draft.infants || 0}
                  onChange={(e) =>
                    patch({
                      infants: Number(e.target.value),
                      travelers:
                        adults + (draft.children || 0) + Number(e.target.value),
                    })
                  }
                />,
              )}
              {field(
                "Travel groups",
                <input
                  required
                  type="number"
                  min={1}
                  max={draft.travelers}
                  value={draft.groups || 1}
                  onChange={(e) => patch({ groups: Number(e.target.value) })}
                />,
              )}
              {kind === "Trip"
                ? field(
                    "Rooms",
                    <input
                      required
                      type="number"
                      min={1}
                      max={100}
                      value={draft.rooms || 1}
                      onChange={(e) => patch({ rooms: Number(e.target.value) })}
                    />,
                  )
                : null}
            </div>
          </section>
          {additionalFields}
          {kind === "Trip" ? (
            <section>
              <div className="pd-section-title">
                <Icon name="sliders" />
                <div>
                  <h2>How much detail do you need?</h2>
                  <p>You can switch later without losing your work.</p>
                </div>
              </div>
              <div className="pd-detail-options">
                {(["Simple", "Advanced"] as const).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    aria-pressed={modeFor(draft) === mode}
                    onClick={() => patch({ editMode: mode })}
                  >
                    <div
                      className={`pd-mode-illustration ${mode === "Advanced" ? "is-advanced" : ""}`}
                    >
                      {mode === "Simple" ? (
                        <>
                          <Icon name="image" size="xl" />
                          <span />
                        </>
                      ) : (
                        <>
                          <Icon name="plane" />
                          <i />
                          <Icon name="bed" />
                          <i />
                          <Icon name="compass" />
                        </>
                      )}
                    </div>
                    <strong>
                      {mode} itinerary{" "}
                      <Icon
                        name={
                          modeFor(draft) === mode
                            ? "check-circle"
                            : "circle-dashed"
                        }
                      />
                    </strong>
                    <span>
                      {mode === "Simple"
                        ? "A date, place, and image for every day."
                        : "Hotels, transport, experiences, and vendors, day by day."}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {error ? (
            <p className="pd-error" role="alert">
              {error}
            </p>
          ) : null}
          {!viewport ? actions : null}
        </div>
        <aside
          className="pd-setup-aside"
          tabIndex={viewport ? 0 : undefined}
          aria-label="Journey planning guide"
        >
          <div className="pd-route-art">
            <div className="pd-art-orbit" />
            <Icon name={kindIcons[kind]} size="xl" />
            <span className="pd-art-pin">
              <Icon name="map-pin" size="lg" />
            </span>
          </div>
          <h2>
            {kind === "Trip"
              ? "Room for the whole journey."
              : `Just the ${kind.toLowerCase()}. All the essentials.`}
          </h2>
          <p>
            {kind === "Trip"
              ? "Start with your travelers and dates. Then bring each day to life, at the level of detail that works for you."
              : "Add the service, vendor, price, and terms. Your client gets a focused proposal they can accept or decline."}
          </p>
          <ol>
            <li className="is-current">Basic details</li>
            <li>{kind === "Trip" ? "Build the itinerary" : "Add services"}</li>
            <li>Set pricing & terms</li>
            <li>Preview & client decision</li>
          </ol>
          {draft.queryId ? (
            <blockquote>
              <Icon name="message" />
              <p>{queries.find((q) => q.id === draft.queryId)?.note}</p>
              <cite>From the client's query</cite>
            </blockquote>
          ) : null}
        </aside>
      </div>
      {viewport ? actions : null}
      <Modal
        open={!!trim}
        onOpenChange={(open) => {
          if (!open) setTrim(null);
        }}
        title="Shorten this itinerary?"
        description={`${initial.days.length - (trim?.days.length || 0)} day(s) and their services will be removed from the end of the trip.`}
        footer={
          <>
            <Button onClick={() => setTrim(null)}>Keep existing dates</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (trim) onSave(trim);
              }}
            >
              Shorten itinerary
            </Button>
          </>
        }
      >
        <p>Review the services on those days before continuing.</p>
      </Modal>
    </form>
  );
}

export function ServiceInspector({
  service,
  dayIndex,
  position,
  totalServices,
  onSave,
  onBack,
  onMove,
  onRemove,
  onMedia,
  onDraftChange,
  formId,
  sectioned = false,
}: {
  service: Service;
  dayIndex: number;
  position: number;
  totalServices: number;
  onSave: (s: Service) => void;
  onBack: () => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
  onMedia: () => void;
  onDraftChange?: (service: Service) => void;
  formId?: string;
  sectioned?: boolean;
}) {
  const [draft, setDraft] = useState(service);
  const change = (patch: Partial<Service>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (onDraftChange) onDraftChange(next);
    else onSave(next);
  };
  return (
    <form
      id={formId}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
        toast("Service saved", { tone: "success" });
      }}
    >
      <div className="pd-inspector-head">
        <button type="button" onClick={onBack}>
          <Icon name="arrow-left" /> Day {dayIndex + 1}
        </button>
        <span>
          <Icon name={serviceIcon(service.type)} />
          {service.type}
        </span>
      </div>
      <div className="pd-inspector-body">
        <h3 className={sectioned ? "pd-service-section" : undefined}>
          Service details
        </h3>
        {!sectioned && service.vendorName ? (
          <p className="pd-vendor-label">
            <Icon name="briefcase" />
            {service.vendorName}
            <small>Example vendor · availability unconfirmed</small>
          </p>
        ) : !sectioned ? (
          <p className="pd-subtle">Custom service. Add your supplier below.</p>
        ) : null}
        {field(
          "Service title",
          <input
            required
            value={draft.title}
            onChange={(e) => change({ title: e.target.value })}
          />,
        )}
        {field(
          "Service type",
          <select
            value={draft.type}
            onChange={(e) => change({ type: e.target.value })}
          >
            {allTypes.map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
          </select>,
        )}
        {field(
          "Vendor / supplier",
          <input
            value={draft.vendorName || ""}
            onChange={(e) =>
              change({
                vendorName: e.target.value,
                vendorId: undefined,
                inventoryItemId: undefined,
              })
            }
            placeholder="Supplier name"
          />,
        )}
        {field(
          "Time",
          <input
            type="time"
            required
            value={draft.time}
            onChange={(e) => change({ time: e.target.value })}
          />,
        )}
        {field(
          "Client description",
          <textarea
            rows={3}
            required
            value={draft.description}
            onChange={(e) => change({ description: e.target.value })}
            placeholder={
              draft.type === "Visa"
                ? "Visa type, processing time, documents, and validity…"
                : "What's included in this service?"
            }
          />,
        )}
        {sectioned ? (
          <h3 className="pd-service-section">Pricing & team notes</h3>
        ) : null}
        <div className="pd-field-grid">
          {field(
            "Client price (INR)",
            <input
              required
              type="number"
              min={0}
              max={99999999}
              step={1}
              value={draft.price}
              onChange={(e) => change({ price: Number(e.target.value) })}
            />,
          )}
          {field(
            "Internal cost (INR)",
            <input
              required
              type="number"
              min={0}
              max={99999999}
              step={1}
              value={draft.cost}
              onChange={(e) => change({ cost: Number(e.target.value) })}
            />,
          )}
        </div>
        {field(
          "Internal operations note",
          <textarea
            rows={2}
            value={draft.internalNote}
            onChange={(e) => change({ internalNote: e.target.value })}
            placeholder="Only visible to your team"
          />,
        )}
        <label className="pd-check">
          <input
            type="checkbox"
            checked={draft.optional}
            onChange={(e) => change({ optional: e.target.checked })}
          />
          Optional service <small>Excluded from the total</small>
        </label>
        {sectioned ? (
          <h3 className="pd-service-section">Client presentation</h3>
        ) : null}
        <div className="pd-service-presentation">
          <span>Client layout</span>
          <div
            className="pd-layout-options"
            role="group"
            aria-label="Client service layout"
          >
            {(
              [
                ["image-left", "Image & text"],
                ["full-image", "Full image"],
                ["text", "Text only"],
              ] as const
            ).map(([layout, label]) => (
              <button
                key={layout}
                type="button"
                aria-pressed={draft.layout === layout}
                onClick={() => change({ layout })}
              >
                <span className={`pd-layout-mini ${layout}`}>
                  <i />
                  <b />
                </span>
                {label}
              </button>
            ))}
          </div>
          <Button leadingIcon="image" onClick={onMedia}>
            {draft.image ? "Change service image" : "Add service image"}
          </Button>
        </div>
        <Button variant="primary" type="submit" leadingIcon="check">
          Save service
        </Button>
        <div className="pd-day-tools">
          <IconButton
            icon="arrow-left"
            aria-label="Move service earlier"
            disabled={position === 0}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon="arrow-right"
            aria-label="Move service later"
            disabled={position === totalServices - 1}
            onClick={() => onMove(1)}
          />
          <Button leadingIcon="trash" onClick={onRemove}>
            Remove
          </Button>
        </div>
      </div>
    </form>
  );
}

function Pricing({
  p,
  onSave,
  viewport = false,
}: {
  p: PlannerProposal;
  onSave: (patch: Partial<PlannerProposal>) => void;
  viewport?: boolean;
}) {
  const [price, setPrice] = useState(p.quotedPrice?.toString() || "");
  const [terms, setTerms] = useState(p.terms);
  const [inclusions, setInclusions] = useState(p.inclusions);
  const [exclusions, setExclusions] = useState(p.exclusions);
  const services = p.days.flatMap((d, i) =>
    d.services.map((s) => ({ ...s, day: i + 1 })),
  );
  const clientTotal = price === "" ? total(p) : Number(price);
  const cost = services
    .filter((s) => !s.optional)
    .reduce((sum, s) => sum + s.cost, 0);
  const actions = (
    <div className="pd-form-footer">
      <span>
        <Icon name="lock" />
        Costs and margin are internal.
      </span>
      <Button type="submit" variant="primary" trailingIcon="arrow-right">
        Save & preview
      </Button>
    </div>
  );
  return (
    <form
      className="pd-pricing"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          quotedPrice: price === "" ? undefined : Number(price),
          terms,
          inclusions,
          exclusions,
        });
      }}
    >
      <div className="pd-pricing-main">
        <h2>A clear price. No surprises.</h2>
        <p>Set one total for all travelers, with clear inclusions and terms.</p>
        {services.length ? (
          <div className="pd-table-wrap">
            <table className="pd-pricing-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Internal cost</th>
                  <th>Client price</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Icon name={serviceIcon(s.type)} />
                      <span>
                        {s.title}
                        <small>
                          Day {s.day}
                          {s.optional ? " · Optional, excluded" : ""}
                        </small>
                      </span>
                    </td>
                    <td>{money(s.cost)}</td>
                    <td>{money(s.price)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Included services</td>
                  <td>{money(cost)}</td>
                  <td>{money(total(p))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="pd-pricing-empty">
            <Icon name="rupee" />
            <p>Simple itinerary? Set your package price on the right.</p>
          </div>
        )}
        <div className="pd-field-grid">
          {field(
            "Inclusions",
            <textarea
              rows={5}
              value={inclusions}
              onChange={(e) => setInclusions(e.target.value)}
              placeholder="One inclusion per line"
            />,
          )}
          {field(
            "Exclusions",
            <textarea
              rows={5}
              value={exclusions}
              onChange={(e) => setExclusions(e.target.value)}
              placeholder="One exclusion per line"
            />,
          )}
        </div>
        {field(
          "Payment & cancellation terms",
          <textarea
            required
            rows={5}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
          />,
        )}
        {!viewport ? actions : null}
      </div>
      <aside className="pd-price-summary">
        <Icon name="receipt" size="xl" />
        <h3>Proposal total</h3>
        <strong>{money(clientTotal)}</strong>
        <p>
          For {p.travelers} traveler{p.travelers > 1 ? "s" : ""}
        </p>
        {field(
          "Package price (INR)",
          <input
            type="number"
            min={1}
            max={99999999}
            step={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder={String(total(p))}
          />,
          "Leave blank to use the included service total.",
        )}
        <dl>
          <div>
            <dt>Internal cost</dt>
            <dd>{money(cost)}</dd>
          </div>
          <div>
            <dt>Estimated margin</dt>
            <dd>{money(clientTotal - cost)}</dd>
          </div>
        </dl>
        <p className="pd-subtle">
          Prices are for the full proposal in INR. Include applicable taxes and
          fees in your quote.
        </p>
      </aside>
      {viewport ? actions : null}
    </form>
  );
}

function ClientProposal({
  p,
  compact = false,
  onDecision,
}: {
  p: PlannerProposal;
  compact?: boolean;
  onDecision?: (decision: "Accepted" | "Declined") => void;
}) {
  const trip = kindFor(p) === "Trip";
  const detailed = modeFor(p) === "Advanced" || !trip;
  return (
    <article className={`pd-customer ${compact ? "is-compact" : ""}`}>
      <div className="pd-customer-brand">
        <span>
          <Icon name="map-pinned" /> Wanderlust
        </span>
        <span>Prepared for {p.client}</span>
      </div>
      <header
        className={`pd-customer-hero ${!trip && !p.cover ? "is-service" : ""}`}
      >
        {p.cover ? (
          <img src={p.cover} alt={p.destination} />
        ) : (
          <div className="pd-customer-blank">
            <Icon name="image" />
          </div>
        )}
        <div>
          <span>{p.destination}</span>
          <h1>{p.title}</h1>
          <p>
            {dateLabel(p.start)}
            {trip ? ` — ${dateLabel(dateAt(p.start, p.days.length - 1))}` : ""}
          </p>
        </div>
      </header>
      <div className="pd-customer-strip">
        <span>
          <Icon name="users" />
          {p.travelers} travelers
        </span>
        <span>
          <Icon name={kindIcons[kindFor(p)]} />
          {trip
            ? `${p.days.length} days / ${Math.max(0, p.days.length - 1)} nights`
            : `${kindFor(p)} proposal`}
        </span>
        <strong>
          {money(amountFor(p))}
          <small>Total for all travelers</small>
        </strong>
      </div>
      {p.intro ? (
        <div className="pd-customer-intro">
          <h2>
            {trip ? "A journey, just for you." : "Your travel, taken care of."}
          </h2>
          <p>{p.intro}</p>
        </div>
      ) : null}
      <section className="pd-customer-days" aria-label="Your itinerary">
        {p.days.map((d, i) => (
          <div className="pd-customer-day" key={d.id}>
            <div className="pd-customer-day-heading">
              <span>{trip ? `Day ${i + 1}` : kindFor(p)}</span>
              <div>
                <p>
                  {dayDate(p, i)}
                  {d.location ? ` / ${d.location}` : ""}
                </p>
                <h2>{d.title || d.location || "Your arrangements"}</h2>
              </div>
            </div>
            {!detailed ? (
              <div className="pd-customer-day-picture">
                {imageFor(d) ? (
                  <img src={imageFor(d)} alt={d.location} loading="lazy" />
                ) : null}
                <span>{d.location}</span>
              </div>
            ) : (
              <>
                {d.description ? (
                  <p className="pd-customer-day-description">{d.description}</p>
                ) : null}
                {d.services.length === 0 ? (
                  <p className="pd-customer-free">
                    Time to explore at your own pace.
                  </p>
                ) : (
                  d.services.map((s) => (
                    <div
                      className={`pd-customer-service layout-${s.layout}`}
                      key={s.id}
                    >
                      {s.image && s.layout !== "text" ? (
                        <img src={s.image} alt={s.title} loading="lazy" />
                      ) : null}
                      <div>
                        <span>
                          <Icon name={serviceIcon(s.type)} />
                          {s.time} / {s.type}
                          {s.optional ? ` / Optional +${money(s.price)}` : ""}
                        </span>
                        <h3>{s.title}</h3>
                        <p>{s.description}</p>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        ))}
      </section>
      {p.inclusions || p.exclusions ? (
        <section className="pd-customer-inclusions">
          {p.inclusions ? (
            <div>
              <h2>What's included</h2>
              <ul>
                {p.inclusions
                  .split("\n")
                  .filter(Boolean)
                  .map((line, i) => (
                    <li key={i}>
                      <Icon name="check" />
                      {line}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {p.exclusions ? (
            <div>
              <h2>Not included</h2>
              <ul>
                {p.exclusions
                  .split("\n")
                  .filter(Boolean)
                  .map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
      <section className="pd-customer-terms">
        <h2>Before you say yes</h2>
        <p>{p.terms}</p>
      </section>
      <footer className="pd-customer-decision">
        <div>
          <span>
            {trip
              ? "Your next chapter starts here."
              : "Ready to make it happen?"}
          </span>
          <strong>{money(amountFor(p))}</strong>
          <small>For all {p.travelers} travelers</small>
        </div>
        {p.decision ? (
          <div className="pd-decision-record">
            <Icon
              name={
                p.decision.status === "Accepted" ? "check-circle" : "x-circle"
              }
            />
            <strong>Proposal {p.decision.status.toLowerCase()}</strong>
            <p>
              {p.decision.name} ·{" "}
              {new Date(p.decision.at).toLocaleDateString("en-IN")}
            </p>
            <small>Recorded in this local preview.</small>
          </div>
        ) : (
          <div className="pd-decision-buttons">
            <Button
              variant="primary"
              disabled={compact}
              onClick={() => onDecision?.("Accepted")}
              leadingIcon="check"
            >
              Accept proposal
            </Button>
            <Button disabled={compact} onClick={() => onDecision?.("Declined")}>
              Decline proposal
            </Button>
            <small>
              {compact
                ? "Open client preview to try the response flow."
                : "Local preview · response stays in this browser."}
            </small>
          </div>
        )}
      </footer>
      <div className="pd-customer-footnote">
        Prepared with care by Wanderlust Travel. Availability is subject to
        confirmation.
      </div>
    </article>
  );
}

export function DecisionDialog({
  decision,
  p,
  onClose,
  onSave,
  showTerms = false,
}: {
  decision: "Accepted" | "Declined" | null;
  p: PlannerProposal;
  onClose: () => void;
  onSave: (decision: NonNullable<PlannerProposal["decision"]>) => void;
  showTerms?: boolean;
}) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    setName("");
    setNote("");
    setConsent(false);
  }, [decision]);
  return (
    <Modal
      open={!!decision}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        decision === "Accepted"
          ? "Accept this proposal?"
          : "Decline this proposal?"
      }
      description={
        decision === "Accepted"
          ? `Review the ${money(amountFor(p))} total and the terms before accepting.`
          : "Let your travel planner know what you'd like to change."
      }
    >
      <form
        className="pd-decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !consent) return;
          onSave({
            status: decision!,
            name: name.trim(),
            note: note.trim(),
            at: new Date().toISOString(),
          });
        }}
      >
        {showTerms ? (
          <details className="pe-acceptance-terms">
            <summary>Review payment & cancellation terms</summary>
            <p>{p.terms}</p>
          </details>
        ) : null}
        {field(
          "Your full name",
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />,
        )}
        {field(
          decision === "Accepted"
            ? "Message (optional)"
            : "Reason / feedback (optional)",
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />,
        )}
        <label className="pd-check">
          <input
            required
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          {decision === "Accepted"
            ? "I have reviewed the price and payment & cancellation terms."
            : "I confirm that I want to decline this proposal."}
        </label>
        <p className="pd-subtle">
          This records a local demo response. It does not confirm bookings, take
          payment, or notify the agency.
        </p>
        <div className="pd-actions">
          <Button onClick={onClose}>Go back</Button>
          <Button
            type="submit"
            variant={decision === "Accepted" ? "primary" : "danger"}
          >
            {decision === "Accepted" ? "Confirm acceptance" : "Confirm decline"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
