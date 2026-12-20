import { MediaInventory } from "./media-inventory";
import type { UiVersion } from "./workspace";
import { JourneyCanvas } from "./journey-canvas";
import { serviceCatalog } from "./catalog";
import { BudgetBrowser } from "./budget-browser";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useState, type ReactNode, type FormEvent } from "react";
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
import {
  budgetTags,
  serviceBudget,
  customerData,
  dayDate,
  images,
  load,
  money,
  sample,
  serviceTypes,
  storageKey,
  total,
  uid,
  type Day,
  type Proposal,
  type Service,
  type BudgetTag,
} from "./model";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="ps-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function serviceIcon(type: string): IconName {
  return serviceTypes.find((t) => t.name === type)?.icon || "ticket";
}
export function ProposalStudio({
  uiVersion = "a",
  versionSwitcher,
}: {
  uiVersion?: UiVersion;
  versionSwitcher?: ReactNode;
}) {
  const [records, setRecords] = useState<Proposal[]>(load);
  const [id, setId] = useState(records[0].id);
  const [mode, setMode] = useState<"Simple" | "Advanced">(() =>
    new URLSearchParams(location.search).get("mode") === "advanced"
      ? "Advanced"
      : "Simple",
  );
  const [tab, setTab] = useState("Itinerary");
  const [view, setView] = useState<"editor" | "library" | "preview">("editor");
  const [selected, setSelected] = useState(0);
  const [serviceEdit, setServiceEdit] = useState<{
    day: number;
    service: Service;
  } | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saveError, setSaveError] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogType, setCatalogType] = useState("All types");
  const [catalogBudget, setCatalogBudget] = useState("All budgets");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [budgetFilter, setBudgetFilter] = useState("All budgets");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [serviceSearch, setServiceSearch] = useState("");
  const p = records.find((r) => r.id === id) || records[0];
  const day = p.days[Math.min(selected, p.days.length - 1)];
  const amount = total(p);
  const visibleServices =
    uiVersion === "c"
      ? day.services.filter(
          (s) =>
            (budgetFilter === "All budgets" ||
              serviceBudget(s) === budgetFilter) &&
            (typeFilter === "All types" || s.type === typeFilter) &&
            `${s.title} ${s.description} ${s.type} ${serviceBudget(s)}`
              .toLowerCase()
              .includes(serviceSearch.toLowerCase()),
        )
      : day.services;
  const missing = [
    !p.title.trim() && "a proposal title",
    !p.client.trim() && "a traveler name",
    !p.destination.trim() && "a destination",
    !p.start && "a departure date",
    !p.cover && "a cover image",
    p.days.some(
      (d) => !d.title.trim() || !d.location.trim() || !d.services.length,
    ) && "a title, location, and service for every day",
    !p.terms.trim() && "payment and cancellation terms",
  ].filter(Boolean);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [records]);
  const update = (patch: Partial<Proposal>) =>
    setRecords((rows) =>
      rows.map((r) =>
        r.id === p.id
          ? {
              ...r,
              ...patch,
              status: "Draft",
              updated: new Date().toISOString(),
            }
          : r,
      ),
    );
  const updateDay = (index: number, patch: Partial<Day>) =>
    update({
      days: p.days.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    });
  const [inventoryDay, setInventoryDay] = useState(0);
  const addService = (type: string, dayIndex = selected) => {
    setInventoryDay(dayIndex);
    setCatalogType(type);
    setCatalogBudget(uiVersion === "c" ? budgetFilter : "All budgets");
    setCatalogSearch("");
    setCatalogOpen(true);
  };
  const addDay = () => {
    update({
      days: [
        ...p.days,
        {
          id: uid(),
          title: "A new day to explore",
          location: p.destination.split(",")[0],
          description: "",
          services: [],
        },
      ],
    });
    setSelected(p.days.length);
  };
  const openRecord = (r: Proposal) => {
    setId(r.id);
    setSelected(0);
    setView("editor");
    setTab("Itinerary");
  };
  const duplicate = () => {
    const copy = structuredClone(p);
    copy.id = uid();
    copy.title += " · copy";
    copy.status = "Draft";
    copy.days = copy.days.map((d) => ({
      ...d,
      id: uid(),
      services: d.services.map((s) => ({ ...s, id: uid() })),
    }));
    setRecords((r) => [...r, copy]);
    openRecord(copy);
    toast("Proposal duplicated", { tone: "success" });
  };
  const exportJson = () =>
    download(
      `${p.title.replace(/[^a-z0-9]/gi, "-")}.json`,
      JSON.stringify(customerData(p), null, 2),
      "application/json",
    );
  if (view === "preview")
    return (
      <div className="ps-preview-root">
        <div className="ps-preview-toolbar">
          <Button leadingIcon="arrow-left" onClick={() => setView("editor")}>
            Back to editor
          </Button>
          {versionSwitcher}
          <span>
            Customer preview{" "}
            <span className="ps-muted">· Internal details are hidden</span>
          </span>
          <div className="ps-actions">
            <IconButton
              icon="devices"
              aria-label="Toggle mobile preview"
              aria-pressed={mobilePreview}
              onClick={() => setMobilePreview((v) => !v)}
            />
            <Button leadingIcon="print" onClick={() => window.print()}>
              Print / PDF
            </Button>
          </div>
        </div>
        <div
          className={
            mobilePreview
              ? "ps-customer-frame ps-mobile-frame"
              : "ps-customer-frame"
          }
        >
          <CustomerPreview
            p={p}
            advanced={mode !== "Simple"}
            uiVersion={uiVersion}
          />
        </div>
        <Toaster />
      </div>
    );
  return (
    <AppShell
      height="100dvh"
      className="ps-shell"
      navGroups={[
        {
          id: "workspace",
          label: "Workspace",
          items: [
            { id: "proposals", label: "Proposals", icon: "file-text" },
            { id: "library", label: "Proposal library", icon: "packages" },
          ],
        },
      ]}
      activeNavId={view === "library" ? "library" : "proposals"}
      onNavigate={(nav) => setView(nav === "library" ? "library" : "editor")}
      breadcrumbs={[
        { label: "Workspace" },
        { label: "Proposals" },
        { label: view === "library" ? "Library" : "Proposal studio" },
      ]}
      topbarActions={
        <div className="ps-topbar-controls">
          {versionSwitcher}
          <span className="ps-workspace-name">
            <span className="ps-avatar">W</span> Wanderlust Travel{" "}
            <Icon name="chevron-down" size="sm" />
          </span>
        </div>
      }
      sidebarFooter={
        <div className="ps-sidebar-note">
          <Icon name="shield-check" />
          <span>
            Your next great journey
            <br />
            <strong>starts with a great proposal.</strong>
          </span>
        </div>
      }
    >
      <div className="ps-workspace">
        {view === "library" ? (
          <>
            <div className="ps-heading">
              <div>
                <p className="ps-breadcrumb">Your travel workspace</p>
                <h1>Every journey starts here.</h1>
                <p className="ps-muted">
                  Create something memorable, or make a great proposal your own.
                </p>
              </div>
              <Button
                variant="primary"
                leadingIcon="plus"
                onClick={() => setNewOpen(true)}
              >
                Create proposal
              </Button>
            </div>
            <div className="ps-library-tools">
              <Field label="Search proposals">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by title, traveler, or destination"
                />
              </Field>
              <div className="ps-actions">
                <span>{records.length} proposals</span>
                <Button
                  leadingIcon="download"
                  onClick={() =>
                    download(
                      "parya-internal-workspace-backup.json",
                      JSON.stringify(
                        { version: 1, proposals: records },
                        null,
                        2,
                      ),
                      "application/json",
                    )
                  }
                >
                  Internal backup
                </Button>
              </div>
            </div>
            <div className="ps-library">
              {records
                .filter((r) =>
                  `${r.title} ${r.client} ${r.destination}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((r) => (
                  <button
                    className="ps-library-card"
                    key={r.id}
                    onClick={() => openRecord(r)}
                  >
                    <img src={r.cover} alt={r.destination} />
                    <div>
                      <span className="ps-pill">{r.status}</span>
                      <h2>{r.title}</h2>
                      <p>{r.client}</p>
                      <div className="ps-row">
                        <span>
                          {r.days.length} days · {r.destination}
                        </span>
                        <strong>{money(total(r))}</strong>
                      </div>
                    </div>
                  </button>
                ))}
            </div>
            {records.filter((r) =>
              `${r.title} ${r.client} ${r.destination}`
                .toLowerCase()
                .includes(search.toLowerCase()),
            ).length === 0 && (
              <div className="ps-empty">
                No proposals found. Try another destination or traveler.
              </div>
            )}
          </>
        ) : (
          <>
            <div className="ps-heading">
              {uiVersion === "b" && (
                <img
                  className="ps-heading-cover"
                  src={p.cover}
                  alt={p.destination}
                />
              )}
              <div>
                <div className="ps-title-meta">
                  <span className="ps-breadcrumb">Proposal studio</span>
                  <span className="ps-pill">{p.status}</span>
                  <span className={saveError ? "ps-error" : "ps-save"}>
                    <Icon
                      name={saveError ? "alert-circle" : "check-circle"}
                      size="xs"
                    />
                    {saveError
                      ? "Storage full · export a backup"
                      : "Saved on this device"}
                  </span>
                </div>
                <h1>{p.title}</h1>
                <div className="ps-trip-meta">
                  <span>
                    <Icon name="user" size="sm" />
                    {p.client}
                  </span>
                  <span>
                    <Icon name="map-pin" size="sm" />
                    {p.destination}
                  </span>
                  <span>
                    <Icon name="calendar" size="sm" />
                    {dayDate(p, 0)} – {dayDate(p, p.days.length - 1)},{" "}
                    {p.start.slice(0, 4)}
                  </span>
                  <span>
                    <Icon name="users" size="sm" />
                    {p.travelers} travelers
                  </span>
                </div>
              </div>
              <div className="ps-actions">
                <IconButton
                  icon="copy"
                  aria-label="Duplicate proposal"
                  onClick={duplicate}
                />
                <Button leadingIcon="eye" onClick={() => setView("preview")}>
                  Preview
                </Button>
                <Button
                  variant="primary"
                  leadingIcon="share"
                  onClick={() => setShareOpen(true)}
                >
                  Share proposal
                </Button>
              </div>
            </div>
            <div className="ps-editor-nav">
              <nav aria-label="Proposal sections">
                {["Trip details", "Itinerary", "Pricing", "Presentation"].map(
                  (t, i) => (
                    <button
                      key={t}
                      aria-current={tab === t ? "step" : undefined}
                      onClick={() => setTab(t)}
                    >
                      <span
                        className={tab === t ? "ps-step active" : "ps-step"}
                      >
                        {i + 1}
                      </span>
                      {t}
                    </button>
                  ),
                )}
              </nav>
              <div className="ps-mode" aria-label="Editor mode">
                {(["Simple", "Advanced"] as const).map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    onClick={() => {
                      setMode(m);
                      const url = new URL(location.href);
                      url.searchParams.set("mode", m.toLowerCase());
                      history.replaceState(null, "", url);
                    }}
                  >
                    {m === "Advanced" && <Icon name="sliders" size="sm" />}
                    {m}
                  </button>
                ))}
              </div>
            </div>
            {tab === "Itinerary" &&
              (uiVersion !== "b" ? (
                <>
                  {uiVersion === "c" && (
                    <form
                      className="ps-discovery-launcher"
                      onSubmit={(event) => {
                        event.preventDefault();
                        setInventoryDay(selected);
                        setCatalogOpen(true);
                      }}
                    >
                      <div className="ps-discovery-intro">
                        <div>
                          <span>
                            <Icon name="compass" size="sm" /> Service-led
                            planning
                          </span>
                          <h2>Find the moments. Build the journey.</h2>
                          <p>
                            Choose experiences that fit your travelers, their
                            style, and their budget.
                          </p>
                        </div>
                        <Icon name="search" />
                      </div>
                      <div className="ps-discovery-search">
                        <Field label="Search vendor inventory">
                          <input
                            value={catalogSearch}
                            onChange={(event) =>
                              setCatalogSearch(event.target.value)
                            }
                            placeholder="Private villas, airport transfers, sunset dinners?"
                          />
                        </Field>
                        <Field label="Inventory service type">
                          <select
                            value={catalogType}
                            onChange={(event) =>
                              setCatalogType(event.target.value)
                            }
                          >
                            <option>All types</option>
                            {serviceTypes.map((type) => (
                              <option key={type.name}>{type.name}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Inventory budget tag">
                          <select
                            value={catalogBudget}
                            onChange={(event) =>
                              setCatalogBudget(event.target.value)
                            }
                          >
                            <option>All budgets</option>
                            {budgetTags.map((tag) => (
                              <option key={tag}>{tag}</option>
                            ))}
                          </select>
                        </Field>
                        <Button
                          type="submit"
                          variant="primary"
                          leadingIcon="search"
                        >
                          Find vendors
                        </Button>
                      </div>
                    </form>
                  )}
                  <div className="ps-section-heading">
                    <div>
                      <h2>
                        {uiVersion === "c"
                          ? "The right experience. The right budget."
                          : "Make every day a good day."}
                      </h2>
                      <p className="ps-muted">
                        {uiVersion === "c"
                          ? "Find vendors by type, travel style, and the details that matter."
                          : mode === "Simple"
                            ? "A few thoughtful details. One unforgettable trip."
                            : "Shape the details, the story, and everything in between."}
                      </p>
                    </div>
                    <Button leadingIcon="plus" onClick={addDay}>
                      Add day
                    </Button>
                  </div>
                  <div
                    className={`ps-builder ${mode !== "Simple" || uiVersion === "c" ? "ps-builder-advanced" : ""} ${uiVersion === "c" ? "ps-builder-budget" : ""}`}
                  >
                    <aside className="ps-day-nav">
                      <div className="ps-day-nav-title">
                        <Icon name="route" size="sm" /> Your itinerary{" "}
                        <span>{p.days.length} days</span>
                      </div>
                      {p.days.map((d, i) => (
                        <button
                          key={d.id}
                          className={selected === i ? "selected" : ""}
                          onClick={() => setSelected(i)}
                        >
                          <span className="ps-day-number">{i + 1}</span>
                          <span>
                            <strong>{d.location}</strong>
                            <small>
                              {dayDate(p, i)} · {d.services.length} services
                            </small>
                          </span>
                          <Icon name="chevron-right" size="xs" />
                        </button>
                      ))}
                      <button className="ps-add-day" onClick={addDay}>
                        <Icon name="plus" size="sm" /> Add another day
                      </button>
                      <div className="ps-route-note">
                        <Icon name="map-pin" />
                        <p>
                          A little room to wander.
                          <br />
                          <span>Keep some time free for the unexpected.</span>
                        </p>
                      </div>
                    </aside>
                    <section className="ps-day-content">
                      <div className="ps-day-banner">
                        <div>
                          <span className="ps-day-label">
                            Day {selected + 1}{" "}
                            <span> / {dayDate(p, selected)}</span>
                          </span>
                          <h2>{day.title}</h2>
                          <span className="ps-muted">
                            <Icon name="map-pin" size="xs" /> {day.location}
                          </span>
                        </div>
                        <div className="ps-actions">
                          <IconButton
                            icon="pencil"
                            aria-label="Edit day details"
                            onClick={() => setTab("Day details")}
                          />
                          <IconButton
                            icon="arrow-up"
                            aria-label="Move day earlier"
                            disabled={selected === 0}
                            onClick={() => {
                              const days = [...p.days];
                              [days[selected - 1], days[selected]] = [
                                days[selected],
                                days[selected - 1],
                              ];
                              update({ days });
                              setSelected(selected - 1);
                            }}
                          />
                          <IconButton
                            icon="trash"
                            aria-label="Delete day"
                            disabled={p.days.length === 1}
                            onClick={() => setTab("Delete day")}
                          />
                        </div>
                      </div>
                      <p className="ps-day-description">
                        {day.description ||
                          "Add a short introduction to set the scene for this day."}
                      </p>
                      <div className="ps-add-services">
                        <div className="ps-row">
                          <h3>Add something to this day</h3>
                          {uiVersion === "c" ? (
                            <Button
                              size="xs"
                              variant="primary"
                              leadingIcon="search"
                              onClick={() => {
                                setCatalogType(typeFilter);
                                setCatalogBudget(budgetFilter);
                                setCatalogSearch("");
                                setInventoryDay(selected);
                                setCatalogOpen(true);
                              }}
                            >
                              Add from inventory
                            </Button>
                          ) : (
                            <span className="ps-muted">Choose a service</span>
                          )}
                        </div>
                        <div className="ps-service-picker">
                          {serviceTypes.map((t) => (
                            <button
                              key={t.name}
                              onClick={() => {
                                if (uiVersion === "c") {
                                  setCatalogType(t.name);
                                  setCatalogBudget(budgetFilter);
                                  setCatalogSearch("");
                                  setInventoryDay(selected);
                                  setCatalogOpen(true);
                                } else addService(t.name);
                              }}
                              title={t.hint}
                            >
                              <Icon name={t.icon} />
                              <span>{t.name}</span>
                              <Icon name="plus" size="xs" />
                            </button>
                          ))}
                        </div>
                        {uiVersion === "c" && (
                          <div className="ps-custom-service-line">
                            <span>Need another vendor?</span>
                            <Button
                              size="xs"
                              variant="link"
                              leadingIcon="plus"
                              onClick={() =>
                                addService(
                                  typeFilter === "All types"
                                    ? "Stay"
                                    : typeFilter,
                                )
                              }
                            >
                              Browse other vendors
                            </Button>
                          </div>
                        )}
                      </div>
                      {uiVersion === "c" && (
                        <div className="ps-day-service-filters">
                          <div className="ps-day-filter-heading">
                            <h3>Services in this day</h3>
                            <span role="status">
                              {visibleServices.length} of {day.services.length}{" "}
                              services
                            </span>
                          </div>
                          <div className="ps-budget-filters">
                            <Field label="Search day services">
                              <input
                                value={serviceSearch}
                                onChange={(e) =>
                                  setServiceSearch(e.target.value)
                                }
                                placeholder="Find a service…"
                              />
                            </Field>
                            <Field label="Filter day by type">
                              <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                              >
                                <option>All types</option>
                                {serviceTypes.map((t) => (
                                  <option key={t.name}>{t.name}</option>
                                ))}
                              </select>
                            </Field>
                            <Field label="Filter day by budget">
                              <select
                                value={budgetFilter}
                                onChange={(e) =>
                                  setBudgetFilter(e.target.value)
                                }
                              >
                                <option>All budgets</option>
                                {budgetTags.map((tag) => (
                                  <option key={tag}>{tag}</option>
                                ))}
                              </select>
                            </Field>
                          </div>
                          {(budgetFilter !== "All budgets" ||
                            typeFilter !== "All types" ||
                            serviceSearch) && (
                            <Button
                              variant="link"
                              size="xs"
                              onClick={() => {
                                setBudgetFilter("All budgets");
                                setTypeFilter("All types");
                                setServiceSearch("");
                              }}
                            >
                              Clear day filters
                            </Button>
                          )}
                        </div>
                      )}
                      <div className="ps-services">
                        {visibleServices.map((s) => (
                          <article className="ps-service" key={s.id}>
                            <div
                              className={`ps-service-symbol ps-type-${s.type.toLowerCase()}`}
                            >
                              <Icon name={serviceIcon(s.type)} />
                            </div>
                            <div className="ps-service-main">
                              <div className="ps-service-top">
                                <span className="ps-category">
                                  {s.type}{" "}
                                  {uiVersion === "c" && (
                                    <span
                                      className="ps-budget-tag"
                                      data-budget={serviceBudget(s)}
                                    >
                                      <Icon name="tag" size="xs" />
                                      {serviceBudget(s)}
                                    </span>
                                  )}
                                </span>
                                <span className="ps-muted">
                                  {s.time}
                                  {s.optional ? " · Optional" : ""}
                                </span>
                              </div>
                              <h3>{s.title}</h3>
                              {s.vendorName && (
                                <div className="ps-service-vendor">
                                  <Icon name="building" size="xs" />
                                  {s.vendorName}
                                  <span>CRM inventory</span>
                                </div>
                              )}
                              <p>{s.description}</p>
                              <div className="ps-service-bottom">
                                <span>
                                  <Icon name="users" size="xs" /> {p.travelers}{" "}
                                  travelers
                                </span>
                                <strong>
                                  {money(s.price)} <small>/ total</small>
                                </strong>
                              </div>
                              {mode !== "Simple" && (
                                <div className="ps-internal-line">
                                  <Icon name="lock" size="xs" /> Internal cost{" "}
                                  {money(s.cost)}{" "}
                                  <span>· {s.layout.replaceAll("-", " ")}</span>
                                  {s.internalNote && (
                                    <span>· Has internal note</span>
                                  )}
                                </div>
                              )}
                            </div>
                            {s.image && (
                              <img
                                className="ps-service-image"
                                src={s.image}
                                alt={s.title}
                              />
                            )}
                            <div className="ps-service-controls">
                              <IconButton
                                icon="pencil"
                                variant="ghost"
                                aria-label={`Edit ${s.title}`}
                                onClick={() =>
                                  setServiceEdit({
                                    day: selected,
                                    service: { ...s },
                                  })
                                }
                              />
                              {mode !== "Simple" && (
                                <>
                                  <IconButton
                                    icon="arrow-up"
                                    variant="ghost"
                                    aria-label={`Move ${s.title} up`}
                                    disabled={day.services[0].id === s.id}
                                    onClick={() => {
                                      const i = day.services.findIndex(
                                        (item) => item.id === s.id,
                                      );
                                      const services = [...day.services];
                                      [services[i - 1], services[i]] = [
                                        services[i],
                                        services[i - 1],
                                      ];
                                      updateDay(selected, { services });
                                    }}
                                  />
                                  <IconButton
                                    icon="trash"
                                    variant="ghost"
                                    aria-label={`Remove ${s.title}`}
                                    onClick={() =>
                                      updateDay(selected, {
                                        services: day.services.filter(
                                          (item) => item.id !== s.id,
                                        ),
                                      })
                                    }
                                  />
                                </>
                              )}
                            </div>
                          </article>
                        ))}
                        {day.services.length === 0 && (
                          <div className="ps-empty">
                            <Icon name="sun" />
                            <h3>A fresh day, full of possibilities.</h3>
                            <p>
                              Start with a stay, a transfer, or something worth
                              exploring.
                            </p>
                          </div>
                        )}
                        {uiVersion === "c" &&
                          day.services.length > 0 &&
                          visibleServices.length === 0 && (
                            <div className="ps-empty">
                              <Icon name="search" />
                              <h3>No services match these filters.</h3>
                              <p>
                                Try another service type, budget tag, or search
                                term. Your full itinerary is still saved.
                              </p>
                            </div>
                          )}
                      </div>
                      <div className="ps-day-footer">
                        <span>{day.services.length} services planned</span>
                        <strong>
                          Day total{" "}
                          <span>
                            {money(
                              day.services
                                .filter((s) => !s.optional)
                                .reduce((v, s) => v + s.price, 0),
                            )}
                          </span>
                        </strong>
                      </div>
                    </section>
                    {(mode !== "Simple" || uiVersion === "c") && (
                      <aside className="ps-inspector">
                        <div className="ps-inspector-title">
                          <Icon name="sliders" /> Trip at a glance
                        </div>
                        <div
                          className="ps-mini-cover"
                          style={{ backgroundImage: `url(${p.cover})` }}
                        >
                          <span>{p.destination}</span>
                        </div>
                        <p className="ps-muted">Proposal value</p>
                        <h2>{money(amount)}</h2>
                        <p className="ps-muted">
                          {money(amount / p.travelers)} per traveler
                        </p>
                        <hr />
                        {uiVersion === "c" && (
                          <div className="ps-budget-day-summary">
                            <h3>Budget mix for this day</h3>
                            {budgetTags.map((tag) => (
                              <button
                                key={tag}
                                aria-pressed={budgetFilter === tag}
                                onClick={() =>
                                  setBudgetFilter(
                                    budgetFilter === tag ? "All budgets" : tag,
                                  )
                                }
                              >
                                <span
                                  className="ps-budget-tag"
                                  data-budget={tag}
                                >
                                  {tag}
                                </span>
                                <span>
                                  {
                                    day.services.filter(
                                      (s) => serviceBudget(s) === tag,
                                    ).length
                                  }{" "}
                                  services
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        <h3>Ready to delight?</h3>
                        {[
                          ["Trip details", !!p.client && !!p.destination],
                          [
                            "Itinerary",
                            p.days.every((d) => d.services.length > 0),
                          ],
                          ["Cover image", !!p.cover],
                          ["Terms included", !!p.terms],
                        ].map(([label, ready]) => (
                          <div className="ps-check-row" key={String(label)}>
                            <Icon
                              name={ready ? "check-circle" : "circle-dashed"}
                              size="sm"
                            />
                            <span>{label}</span>
                          </div>
                        ))}
                        <Button
                          fullWidth
                          leadingIcon="eye"
                          onClick={() => setView("preview")}
                        >
                          See customer view
                        </Button>
                        <p className="ps-inspector-foot">
                          <Icon name="lock" size="xs" /> Costs and internal
                          notes stay private.
                        </p>
                      </aside>
                    )}
                  </div>
                </>
              ) : (
                <JourneyCanvas
                  proposal={p}
                  advanced={mode === "Advanced"}
                  onAddDay={addDay}
                  onAddService={(index, type) => addService(type, index)}
                  onEditService={(index, service) =>
                    setServiceEdit({ day: index, service })
                  }
                  onEditDay={(index) => {
                    setSelected(index);
                    setTab("Day details");
                  }}
                  onDeleteDay={(index) => {
                    setSelected(index);
                    setTab("Delete day");
                  }}
                  onMoveDay={(index) => {
                    const days = [...p.days];
                    [days[index - 1], days[index]] = [
                      days[index],
                      days[index - 1],
                    ];
                    update({ days });
                  }}
                />
              ))}
            {tab === "Trip details" && (
              <section className="ps-form-page">
                <div>
                  <h2>Start with the essentials.</h2>
                  <p className="ps-muted">
                    The right details make the rest feel effortless.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTab("Itinerary");
                  }}
                >
                  <div className="ps-fields">
                    <Field label="Proposal title">
                      <input
                        required
                        value={p.title}
                        onChange={(e) => update({ title: e.target.value })}
                      />
                    </Field>
                    <Field label="Prepared for">
                      <input
                        required
                        value={p.client}
                        onChange={(e) => update({ client: e.target.value })}
                      />
                    </Field>
                    <Field label="Destination">
                      <input
                        required
                        value={p.destination}
                        onChange={(e) =>
                          update({ destination: e.target.value })
                        }
                      />
                    </Field>
                    <Field label="Departure date">
                      <input
                        type="date"
                        required
                        value={p.start}
                        onChange={(e) => update({ start: e.target.value })}
                      />
                    </Field>
                    <Field label="Number of travelers">
                      <input
                        type="number"
                        min="1"
                        max="100"
                        required
                        value={p.travelers}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (n >= 1 && n <= 100) update({ travelers: n });
                        }}
                      />
                    </Field>
                    <Field label="Number of days">
                      <input value={p.days.length} readOnly />
                      <small>Add or remove days in the itinerary.</small>
                    </Field>
                  </div>
                  <Field label="A personal introduction">
                    <textarea
                      rows={4}
                      value={p.intro}
                      onChange={(e) => update({ intro: e.target.value })}
                    />
                  </Field>
                  <Button
                    variant="primary"
                    type="submit"
                    trailingIcon="arrow-right"
                  >
                    Continue to itinerary
                  </Button>
                </form>
              </section>
            )}
            {tab === "Pricing" && (
              <section className="ps-form-page ps-pricing">
                <div className="ps-row">
                  <div>
                    <h2>A clear price. No surprises.</h2>
                    <p className="ps-muted">
                      Prices are in INR, for all travelers. Optional services
                      are separate.
                    </p>
                  </div>
                  <span className="ps-pill">
                    <Icon name="lock" size="xs" /> Agency workspace
                  </span>
                </div>
                <div className="ps-price-table">
                  <div className="ps-price-row ps-table-head">
                    <span>Service</span>
                    {mode !== "Simple" && <span>Internal cost</span>}
                    <span>Customer price</span>
                  </div>
                  {p.days.map((d, index) => (
                    <div key={d.id}>
                      <h3>
                        Day {index + 1} · {d.location}
                      </h3>
                      {d.services.map((s) => (
                        <div className="ps-price-row" key={s.id}>
                          <span>
                            {s.title}
                            {s.optional && <small> · Optional</small>}
                          </span>
                          {mode !== "Simple" && <span>{money(s.cost)}</span>}
                          <button
                            className="ps-price-link"
                            onClick={() =>
                              setServiceEdit({ day: index, service: { ...s } })
                            }
                          >
                            {money(s.price)} <Icon name="pencil" size="xs" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="ps-price-summary">
                  <div>
                    <span>Total for {p.travelers} travelers</span>
                    <h2>{money(amount)}</h2>
                    <p>{money(amount / p.travelers)} per traveler</p>
                  </div>
                  {mode !== "Simple" && (
                    <div>
                      <span>Internal gross profit</span>
                      <h3>
                        {money(
                          amount -
                            p.days
                              .flatMap((d) => d.services)
                              .filter((s) => !s.optional)
                              .reduce((n, s) => n + s.cost, 0),
                        )}
                      </h3>
                      <small>Not visible to customers</small>
                    </div>
                  )}
                </div>
                <div className="ps-fields">
                  <Field label="What's included">
                    <textarea
                      rows={5}
                      value={p.inclusions}
                      onChange={(e) => update({ inclusions: e.target.value })}
                    />
                  </Field>
                  <Field label="Not included">
                    <textarea
                      rows={5}
                      value={p.exclusions}
                      onChange={(e) => update({ exclusions: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Payment & cancellation terms">
                  <textarea
                    rows={4}
                    value={p.terms}
                    onChange={(e) => update({ terms: e.target.value })}
                  />
                </Field>
              </section>
            )}
            {tab === "Presentation" && (
              <section className="ps-form-page">
                <h2>Give your journey its own feeling.</h2>
                <p className="ps-muted">
                  Choose a cover. Your itinerary and pricing stay connected
                  automatically.
                </p>
                <div className="ps-cover-options">
                  {Object.entries(images).map(([name, image]) => (
                    <button
                      key={image}
                      aria-label={`Use ${name} cover`}
                      aria-pressed={p.cover === image}
                      onClick={() => update({ cover: image })}
                    >
                      <img src={image} alt={name} />
                      {p.cover === image && (
                        <span>
                          <Icon name="check" /> Selected
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <MediaField
                  label="Cover image"
                  value={p.cover}
                  onChange={(cover) => update({ cover })}
                />
                <div className="ps-presentation-info">
                  <Icon name="image" />
                  <div>
                    <h3>
                      {mode === "Simple"
                        ? "Simple, beautifully put together."
                        : "A story, told your way."}
                    </h3>
                    <p>
                      {mode === "Simple"
                        ? "A clean timeline with the essentials, thoughtful imagery, and transparent pricing."
                        : "Immersive images, individual service layouts, richer descriptions, and a complete trip investment section."}
                    </p>
                  </div>
                  <Button leadingIcon="eye" onClick={() => setView("preview")}>
                    Open preview
                  </Button>
                </div>
              </section>
            )}
            {tab === "Day details" && (
              <section className="ps-form-page">
                <h2>Edit day {selected + 1}</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTab("Itinerary");
                  }}
                >
                  <Field label="Day title">
                    <input
                      required
                      value={day.title}
                      onChange={(e) =>
                        updateDay(selected, { title: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Location">
                    <input
                      required
                      value={day.location}
                      onChange={(e) =>
                        updateDay(selected, { location: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Introduction">
                    <textarea
                      rows={4}
                      value={day.description}
                      onChange={(e) =>
                        updateDay(selected, { description: e.target.value })
                      }
                    />
                  </Field>
                  <Button type="submit" variant="primary">
                    Done
                  </Button>
                </form>
              </section>
            )}
            {tab === "Delete day" && (
              <section className="ps-form-page">
                <h2>Delete day {selected + 1}?</h2>
                <p>
                  This removes “{day.title}” and its {day.services.length}{" "}
                  services. The remaining days will be dated in order.
                </p>
                <div className="ps-actions">
                  <Button onClick={() => setTab("Itinerary")}>Keep day</Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      update({ days: p.days.filter((d) => d.id !== day.id) });
                      setSelected(Math.max(0, selected - 1));
                      setTab("Itinerary");
                    }}
                  >
                    Delete day
                  </Button>
                </div>
              </section>
            )}
            <footer className="ps-workspace-footer">
              <span>
                <Icon name="lock" size="xs" /> Only your agency can see this
                workspace
              </span>
              <span>Made for journeys worth taking.</span>
            </footer>
          </>
        )}
      </div>
      <Modal
        open={newOpen}
        onOpenChange={setNewOpen}
        title="A new journey starts here"
        description="Start fresh, or use an existing proposal from your library."
        size="md"
      >
        <NewProposal
          onCreate={(newP) => {
            setRecords((r) => [...r, newP]);
            openRecord(newP);
            setTab("Trip details");
            setNewOpen(false);
          }}
        />
      </Modal>
      <Modal
        open={shareOpen}
        onOpenChange={setShareOpen}
        title="Ready for your travelers"
        description="Review the customer view, then export a copy to share."
        size="md"
      >
        <div className="ps-share-card">
          <img src={p.cover} alt="Proposal cover" />
          <div>
            <h3>{p.title}</h3>
            <p>
              {p.client} · {p.days.length} days
            </p>
            <strong>{money(amount)}</strong>
          </div>
        </div>
        <p className="ps-muted">
          This workspace saves on your device. Download a standalone customer
          page to send as an attachment, or print a PDF from the preview.
        </p>
        <div className="ps-share-buttons">
          <Button
            variant="primary"
            leadingIcon="download"
            onClick={async () => {
              try {
                download(
                  `${p.title.replace(/[^a-z0-9]/gi, "-")}.html`,
                  await exportCustomerHtml(p, mode !== "Simple", uiVersion),
                  "text/html",
                );
                toast("Customer page downloaded", { tone: "success" });
              } catch {
                toast("Could not export proposal", {
                  description: "Try again or use Print / PDF in the preview.",
                  tone: "danger",
                });
              }
            }}
          >
            Download customer page
          </Button>
          <Button leadingIcon="file" onClick={exportJson}>
            Export customer data
          </Button>
          <Button
            leadingIcon="eye"
            onClick={() => {
              setShareOpen(false);
              setView("preview");
            }}
          >
            Review preview
          </Button>
        </div>
        {missing.length > 0 && (
          <p className="ps-error">
            Before marking ready, add {missing.join(", ")}.
          </p>
        )}
        <Button
          variant="ghost"
          leadingIcon="check-circle"
          disabled={missing.length > 0}
          onClick={() => {
            setRecords((rows) =>
              rows.map((r) => (r.id === p.id ? { ...r, status: "Ready" } : r)),
            );
            setShareOpen(false);
            toast("Proposal marked ready", { tone: "success" });
          }}
        >
          Mark as ready
        </Button>
      </Modal>
      {catalogOpen && (
        <BudgetBrowser
          initialType={catalogType}
          initialBudget={catalogBudget}
          initialQuery={catalogSearch}
          services={serviceCatalog}
          onClose={() => setCatalogOpen(false)}
          onChoose={(service) => {
            const added = { ...structuredClone(service), id: uid() };
            const target = p.days[inventoryDay];
            updateDay(inventoryDay, { services: [...target.services, added] });
            setSelected(inventoryDay);
            setCatalogOpen(false);
            setTypeFilter("All types");
            setBudgetFilter("All budgets");
            setServiceSearch("");
            toast("Vendor service added", { tone: "success" });
          }}
        />
      )}
      {serviceEdit && (
        <ServiceEditor
          initial={serviceEdit.service}
          existing={p.days[serviceEdit.day].services.some(
            (s) => s.id === serviceEdit.service.id,
          )}
          advanced={mode !== "Simple"}
          onClose={() => setServiceEdit(null)}
          onSave={(s) => {
            const target = p.days[serviceEdit.day];
            const exists = target.services.some((item) => item.id === s.id);
            updateDay(serviceEdit.day, {
              services: exists
                ? target.services.map((item) => (item.id === s.id ? s : item))
                : [...target.services, s],
            });
            setServiceEdit(null);
            if (!exists && uiVersion === "c") {
              setTypeFilter("All types");
              setBudgetFilter("All budgets");
              setServiceSearch("");
            }
            toast("Service saved", { tone: "success" });
          }}
          onDelete={() => {
            updateDay(serviceEdit.day, {
              services: p.days[serviceEdit.day].services.filter(
                (s) => s.id !== serviceEdit.service.id,
              ),
            });
            setServiceEdit(null);
          }}
        />
      )}
    </AppShell>
  );
}

function NewProposal({ onCreate }: { onCreate: (p: Proposal) => void }) {
  const [template, setTemplate] = useState("blank");
  return (
    <form
      className="ps-new-form"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const p = sample();
        p.id = uid();
        p.title = String(f.get("title"));
        p.client = String(f.get("client"));
        p.destination = String(f.get("destination"));
        if (template === "blank") {
          p.days = [
            {
              id: uid(),
              title: "Your journey begins",
              location: p.destination,
              description: "",
              services: [],
            },
          ];
          p.intro = "";
        }
        if (template === "query")
          p.days = p.days.map((day) => ({ ...day, services: [] }));
        onCreate(p);
      }}
    >
      <Field label="Start from">
        <select value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="blank">A blank itinerary</option>
          <option value="sample">Bali escape · 5-day template</option>
          <option value="query">Sample travel query · Shah honeymoon</option>
        </select>
      </Field>
      <Field label="Proposal title">
        <input
          key={`title-${template}`}
          defaultValue={
            template === "blank" ? "" : "A little closer to paradise"
          }
          name="title"
          required
          placeholder="A journey made for you"
        />
      </Field>
      <Field label="Prepared for">
        <input
          key={`client-${template}`}
          defaultValue={template === "query" ? "Aarav & Meera Shah" : ""}
          name="client"
          required
          placeholder="Traveler or group name"
        />
      </Field>
      <Field label="Destination">
        <input
          key={`destination-${template}`}
          defaultValue={template === "blank" ? "" : "Bali, Indonesia"}
          name="destination"
          required
          placeholder="Where are they headed?"
        />
      </Field>
      <Button variant="primary" type="submit" fullWidth>
        Create proposal
      </Button>
    </form>
  );
}

function MediaField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return <MediaInventory label={label} value={value} onChange={onChange} />;
}

function ServiceEditor({
  initial,
  existing,
  advanced,
  onClose,
  onSave,
  onDelete,
}: {
  initial: Service;
  existing: boolean;
  advanced: boolean;
  onClose: () => void;
  onSave: (s: Service) => void;
  onDelete: () => void;
}) {
  const [s, set] = useState({ ...initial, budget: serviceBudget(initial) });
  const form = (
    <form
      className="ps-service-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...s, title: s.title.trim() });
      }}
    >
      <div className="ps-fields">
        <Field label="Service type">
          <select
            value={s.type}
            onChange={(e) => set({ ...s, type: e.target.value })}
          >
            {serviceTypes.map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Service budget tag">
          <select
            required
            value={s.budget}
            onChange={(e) => set({ ...s, budget: e.target.value as BudgetTag })}
          >
            {budgetTags.map((tag) => (
              <option key={tag}>{tag}</option>
            ))}
          </select>
        </Field>
        <Field label="Time">
          <input
            type="time"
            required
            value={s.time}
            onChange={(e) => set({ ...s, time: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Service title">
        <input
          required
          pattern=".*\S.*"
          maxLength={160}
          value={s.title}
          onChange={(e) => set({ ...s, title: e.target.value })}
          placeholder="Give this moment a name"
        />
      </Field>
      <Field label="Customer description">
        <textarea
          rows={3}
          value={s.description}
          onChange={(e) => set({ ...s, description: e.target.value })}
          placeholder="What will your traveler experience?"
        />
      </Field>
      <div className="ps-fields">
        <Field label="Customer price · INR, total">
          <input
            type="number"
            min="0"
            step="1"
            max="100000000"
            required
            value={s.price}
            onChange={(e) => set({ ...s, price: Number(e.target.value) })}
          />
        </Field>
        {advanced && (
          <Field label="Internal cost · INR">
            <input
              type="number"
              min="0"
              step="1"
              required
              value={s.cost}
              onChange={(e) => set({ ...s, cost: Number(e.target.value) })}
            />
          </Field>
        )}
      </div>
      {advanced && (
        <>
          <Field label="Display layout">
            <select
              value={s.layout}
              onChange={(e) =>
                set({ ...s, layout: e.target.value as Service["layout"] })
              }
            >
              <option value="image-left">Image beside description</option>
              <option value="full-image">Full-width image</option>
              <option value="text">Text only</option>
            </select>
          </Field>
          <MediaField
            label="Service image"
            value={s.image}
            onChange={(image) => set({ ...s, image })}
          />
          <MediaInventory
            label="Service video"
            value={s.video || ""}
            onChange={(video) => set({ ...s, video })}
            kind="video"
          />
          <MediaInventory
            label="Supporting document"
            value={s.attachment || ""}
            onChange={(attachment) => set({ ...s, attachment })}
            kind="document"
          />
          <div className="ps-gallery-editor">
            <p>Image gallery · up to 4 images</p>
            {(s.gallery || []).map((image, i) => (
              <div className="ps-gallery-item" key={i}>
                <img src={image} alt={`Gallery image ${i + 1}`} />
                <Button
                  size="xs"
                  onClick={() =>
                    set({
                      ...s,
                      gallery: s.gallery?.filter((_, index) => index !== i),
                    })
                  }
                >
                  Remove image {i + 1}
                </Button>
              </div>
            ))}
            {(s.gallery?.length || 0) < 4 && (
              <MediaField
                label="Add a gallery image"
                value=""
                onChange={(image) => {
                  if (image)
                    set({ ...s, gallery: [...(s.gallery || []), image] });
                }}
              />
            )}
          </div>
          <Field label="Internal note · never shared">
            <textarea
              rows={2}
              value={s.internalNote}
              onChange={(e) => set({ ...s, internalNote: e.target.value })}
            />
          </Field>
          <label className="ps-checkbox">
            <input
              type="checkbox"
              checked={s.optional}
              onChange={(e) => set({ ...s, optional: e.target.checked })}
            />{" "}
            Optional experience · exclude from trip total
          </label>
        </>
      )}
      <div className="ps-form-actions">
        {existing && (
          <Button variant="danger" leadingIcon="trash" onClick={onDelete}>
            Remove
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit">
          Save service
        </Button>
      </div>
    </form>
  );
  const title = existing
    ? "Edit service"
    : initial.title
      ? "Customize service"
      : `Add ${initial.type.toLowerCase()}`;
  if (advanced)
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="pt-scrim" />
          <Dialog.Content
            className="ps-full-service-editor"
            aria-describedby="service-editor-description"
          >
            <header>
              <div>
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Description id="service-editor-description">
                  Shape this moment with details, media, and presentation.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <IconButton icon="x" aria-label="Close service editor" />
              </Dialog.Close>
            </header>
            <div className="ps-full-service-body">{form}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description="Keep the details helpful, personal, and clear."
      size="md"
    >
      {form}
    </Modal>
  );
}

function CustomerPreview({
  p,
  advanced,
  uiVersion = "a",
}: {
  p: Proposal;
  advanced: boolean;
  uiVersion?: UiVersion;
}) {
  return (
    <div
      className={`ps-customer ps-customer-ui-${uiVersion} ${advanced ? "ps-customer-advanced" : "ps-customer-simple"}`}
    >
      <header className="ps-customer-brand">
        <span>
          <Icon name="compass" /> wanderlust
          <span className="ps-brand-travel">travel</span>
        </span>
        <span>Thoughtfully planned. Personally yours.</span>
      </header>
      <section
        className="ps-customer-hero"
        style={{
          backgroundImage: `linear-gradient(180deg,rgba(0,0,0,.04),rgba(0,0,0,.65)),url(${p.cover})`,
        }}
      >
        <div>
          <span>A journey for {p.client}</span>
          <h1>{p.title}</h1>
          <p>
            {p.destination} <span> / </span> {p.days.length} days{" "}
            <span> / </span> {dayDate(p, 0)} – {dayDate(p, p.days.length - 1)},{" "}
            {p.start.slice(0, 4)}
          </p>
        </div>
      </section>
      <div className="ps-customer-body">
        <section className="ps-customer-intro">
          <div>
            <span className="ps-customer-kicker">
              Your time, beautifully spent.
            </span>
            <h2>Away from the everyday.</h2>
            <p>{p.intro}</p>
          </div>
          <div className="ps-customer-facts">
            <div>
              <Icon name="calendar" />
              <strong>{p.days.length} days</strong>
              <span>of discovery</span>
            </div>
            <div>
              <Icon name="users" />
              <strong>{p.travelers} travelers</strong>
              <span>one shared adventure</span>
            </div>
            <div>
              <Icon name="heart" />
              <strong>Made for you</strong>
              <span>every little detail</span>
            </div>
          </div>
        </section>
        <nav className="ps-customer-daylinks" aria-label="Jump to a day">
          {p.days.map((d, i) => (
            <a key={d.id} href={`#customer-${d.id}`}>
              Day {i + 1}
              <span>{d.location}</span>
            </a>
          ))}
        </nav>
        <section className="ps-customer-itinerary">
          <h2>Your journey, day by day.</h2>
          {p.days.map((d, i) => (
            <article
              className="ps-customer-day"
              key={d.id}
              id={`customer-${d.id}`}
            >
              <header>
                <div className="ps-customer-daynumber">
                  <small>Day</small>
                  <strong>{String(i + 1).padStart(2, "0")}</strong>
                </div>
                <div>
                  <p>
                    {dayDate(p, i)} · {d.location}
                  </p>
                  <h3>{d.title}</h3>
                  <p>{d.description}</p>
                </div>
              </header>
              <div className="ps-customer-services">
                {d.services.map((s) => (
                  <div
                    key={s.id}
                    className={`ps-customer-service ${advanced ? s.layout : "compact"}`}
                  >
                    {s.image && s.layout !== "text" && (
                      <img loading="lazy" src={s.image} alt={s.title} />
                    )}
                    <div>
                      <div className="ps-customer-service-meta">
                        <Icon name={serviceIcon(s.type)} size="sm" />
                        {s.type}
                        <span>{s.time}</span>
                        {s.optional && <span>Optional · {money(s.price)}</span>}
                      </div>
                      <h4>{s.title}</h4>
                      <p>{s.description}</p>
                      {advanced && s.gallery && s.gallery.length > 0 && (
                        <div className="ps-customer-gallery">
                          {s.gallery.map((image, index) => (
                            <a
                              key={index}
                              href={image}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img
                                loading="lazy"
                                src={image}
                                alt={`${s.title}, image ${index + 1}`}
                              />
                            </a>
                          ))}
                        </div>
                      )}
                      {advanced && s.video && <VideoMedia url={s.video} />}
                      {advanced &&
                        s.attachment &&
                        /^(https:\/\/|data:(application|text)\/)/.test(
                          s.attachment,
                        ) && (
                          <a
                            className="ps-document-link"
                            href={s.attachment}
                            download="travel-document"
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Icon name="file-text" size="sm" /> Download
                            document
                          </a>
                        )}
                    </div>
                  </div>
                ))}
                {!d.services.length && (
                  <p>
                    Your travel designer is putting the finishing touches on
                    this day.
                  </p>
                )}
              </div>
            </article>
          ))}
        </section>
        <section className="ps-customer-investment">
          <div>
            <span>Your trip investment</span>
            <h2>{money(total(p))}</h2>
            <p>
              For {p.travelers} travelers · {money(total(p) / p.travelers)} per
              person
            </p>
            <small>Optional experiences are priced separately.</small>
          </div>
          <div>
            <Icon name="heart" />
            <h3>A little more than a holiday.</h3>
            <p>
              A journey designed around you, with a team that cares about every
              detail.
            </p>
          </div>
        </section>
        <div className="ps-customer-inclusions">
          <section>
            <h3>
              <Icon name="check-circle" /> All taken care of
            </h3>
            {p.inclusions
              .split("\n")
              .filter(Boolean)
              .map((line, i) => (
                <p key={i}>{line}</p>
              ))}
          </section>
          <section>
            <h3>
              <Icon name="info" /> Good to know
            </h3>
            {p.exclusions
              .split("\n")
              .filter(Boolean)
              .map((line, i) => (
                <p key={i}>{line}</p>
              ))}
          </section>
        </div>
        <section className="ps-customer-terms">
          <h3>Before you say let's go</h3>
          <p>{p.terms}</p>
        </section>
        <footer className="ps-customer-footer">
          <Icon name="compass" />
          <h2>Let’s make memories.</h2>
          <p>
            Your travel designer is here when you’re ready to take the next
            step.
          </p>
          <span>Prepared with care by Wanderlust Travel</span>
        </footer>
      </div>
    </div>
  );
}

async function exportCustomerHtml(
  p: Proposal,
  advanced: boolean,
  uiVersion: UiVersion,
) {
  const [
    { renderToStaticMarkup },
    { default: tokenStyles },
    { default: proposalStyles },
    { default: versionStyles },
  ] = await Promise.all([
    import("react-dom/server"),
    import("../../../src/tokens.css?raw"),
    import("./proposal.css?raw"),
    import("./versions.css?raw"),
  ]);
  const copy = structuredClone(p);
  const sources = [
    ...new Set(
      [
        copy.cover,
        ...copy.days.flatMap((d) =>
          d.services.flatMap((s) => [s.image, ...(s.gallery || [])]),
        ),
      ].filter(Boolean),
    ),
  ];
  const encoded = new Map<string, string>();
  await Promise.all(
    sources.map(async (src) => {
      if (src.startsWith("data:image/")) {
        encoded.set(src, src);
        return;
      }
      try {
        const response = await fetch(src, {
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error("Image unavailable");
        const blob = await response.blob();
        if (!["image/jpeg", "image/png", "image/webp"].includes(blob.type))
          return;
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        encoded.set(src, data);
      } catch {
        /* Keep an external HTTPS image if its server blocks embedding. */
      }
    }),
  );
  copy.cover =
    encoded.get(copy.cover) || new URL(copy.cover, location.origin).href;
  copy.days = copy.days.map((d) => ({
    ...d,
    services: d.services.map((s) => ({
      ...s,
      gallery: s.gallery?.map((image) => encoded.get(image) || image),
      image:
        encoded.get(s.image) ||
        (s.image ? new URL(s.image, location.origin).href : ""),
    })),
  }));
  const markup = renderToStaticMarkup(
    <CustomerPreview p={copy} advanced={advanced} uiVersion={uiVersion} />,
  );
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your travel proposal</title><style>${tokenStyles}\n${proposalStyles}\n${versionStyles}\nbody{margin:0;font-family:'Public Sans',system-ui,sans-serif}.ps-customer{max-width:1280px;margin:auto}</style></head><body>${markup}</body></html>`;
}

function VideoMedia({ url }: { url: string }) {
  if (/^data:video\/(mp4|webm);base64,/.test(url))
    return (
      <video className="ps-video" controls preload="metadata" src={url}>
        <track kind="captions" />
      </video>
    );
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  let embed = "";
  if (
    ["www.youtube.com", "youtube.com", "youtu.be"].includes(parsed.hostname)
  ) {
    const id =
      parsed.hostname === "youtu.be"
        ? parsed.pathname.slice(1)
        : parsed.searchParams.get("v") || parsed.pathname.split("/").pop();
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id))
      embed = `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (
    ["vimeo.com", "www.vimeo.com"].includes(parsed.hostname) &&
    /^\/\d+$/.test(parsed.pathname)
  )
    embed = `https://player.vimeo.com/video${parsed.pathname}`;
  if (embed)
    return (
      <iframe
        className="ps-video"
        src={embed}
        title="Travel experience video"
        loading="lazy"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  if (/\.mp4$/i.test(parsed.pathname))
    return (
      <video className="ps-video" controls preload="metadata" src={url}>
        <track kind="captions" />
        Your browser does not support this video.
      </video>
    );
  return (
    <a className="ps-document-link" href={url} target="_blank" rel="noreferrer">
      Watch travel video
    </a>
  );
}
