import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button, Icon, IconButton } from "../../../src/index";
import {
  budgetTags,
  money,
  serviceBudget,
  serviceTypes,
  type Service,
} from "./model";

export function BudgetBrowser({
  services,
  initialType,
  initialBudget,
  initialQuery = "",
  onChoose,
  onClose,
}: {
  services: Service[];
  initialType: string;
  initialBudget: string;
  initialQuery?: string;
  onChoose: (service: Service) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState(initialType);
  const [budget, setBudget] = useState(initialBudget);
  const [sort, setSort] = useState("recommended");
  const filtered = services.filter(
    (s) =>
      (type === "All types" || s.type === type) &&
      (budget === "All budgets" || serviceBudget(s) === budget) &&
      `${s.vendorName || ""} ${s.title} ${s.description} ${s.type} ${serviceBudget(s)}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const results = [...filtered].sort((a, b) =>
    sort === "low"
      ? a.price - b.price
      : sort === "high"
        ? b.price - a.price
        : 0,
  );
  const reset = () => {
    setQuery("");
    setType("All types");
    setBudget("All budgets");
  };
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
          className="ps-inventory-modal ps-budget-browser"
          aria-describedby="budget-browser-description"
        >
          <header>
            <div>
              <Dialog.Title>Add a vendor service</Dialog.Title>
              <Dialog.Description id="budget-browser-description">
                Choose a vendor offering from CRM inventory, filtered by service
                type and budget.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <IconButton icon="x" aria-label="Close vendor inventory" />
            </Dialog.Close>
          </header>
          <div className="ps-budget-browser-body">
            <div className="ps-budget-intro">
              <span>
                <Icon name="tag" /> A service for every travel style
              </span>
              <p>
                Budget tags are chosen by your team. They describe the service
                level, rather than fixed price brackets.
              </p>
            </div>
            <div className="ps-budget-filters">
              <label className="ps-field">
                <span>Search CRM inventory</span>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try private villa, airport, or dinner…"
                />
              </label>
              <label className="ps-field">
                <span>Service type filter</span>
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option>All types</option>
                  {serviceTypes.map((t) => (
                    <option key={t.name}>{t.name}</option>
                  ))}
                </select>
              </label>
              <label className="ps-field">
                <span>Budget tag filter</span>
                <select
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                >
                  <option>All budgets</option>
                  {budgetTags.map((tag) => (
                    <option key={tag}>{tag}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="ps-budget-chips" aria-label="Quick budget filters">
              {["All budgets", ...budgetTags].map((tag) => (
                <button
                  key={tag}
                  aria-pressed={budget === tag}
                  onClick={() => setBudget(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
            <div className="ps-budget-results-heading">
              <span role="status">
                {results.length} {results.length === 1 ? "service" : "services"}{" "}
                match
              </span>
              <div className="ps-actions">
                <Button size="xs" variant="ghost" onClick={reset}>
                  Clear filters
                </Button>
                <label className="ps-inline-select">
                  <span>Sort by</span>
                  <select
                    aria-label="Sort services"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="recommended">Recommended</option>
                    <option value="low">Price: low to high</option>
                    <option value="high">Price: high to low</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="ps-budget-catalog">
              {results.map((s, index) => (
                <article className="ps-budget-card" key={`${s.id}-${index}`}>
                  {s.image ? (
                    <img src={s.image} alt={s.title} loading="lazy" />
                  ) : (
                    <div className="ps-budget-card-placeholder">
                      <Icon
                        name={
                          serviceTypes.find((t) => t.name === s.type)?.icon ||
                          "ticket"
                        }
                      />
                    </div>
                  )}
                  <div className="ps-budget-card-body">
                    <div className="ps-row">
                      <span className="ps-category">{s.type}</span>
                      <span
                        className="ps-budget-tag"
                        data-budget={serviceBudget(s)}
                      >
                        <Icon name="tag" size="xs" />
                        {serviceBudget(s)}
                      </span>
                    </div>
                    <h3>{s.title}</h3>
                    <div className="ps-inventory-vendor">
                      <Icon name="building" size="sm" />
                      {s.vendorName}
                      <span>Vendor</span>
                    </div>
                    <p>{s.description}</p>
                    <small>Example CRM rate for 2 travelers</small>
                    <div className="ps-row">
                      <strong>{money(s.price)}</strong>
                      <Button
                        size="xs"
                        variant="primary"
                        aria-label={`Add service: ${s.title}`}
                        onClick={() => onChoose(s)}
                      >
                        Add service
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {results.length === 0 && (
              <div className="ps-empty">
                <Icon name="search" />
                <h3>No services match just yet.</h3>
                <p>Try a different name, service type, or budget tag.</p>
                <Button onClick={reset}>Clear filters</Button>
              </div>
            )}
            <p className="ps-budget-library-note">
              <Icon name="info" size="sm" /> Example CRM inventory. Live vendor
              availability and your CRM connection are not configured in this
              local build.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
