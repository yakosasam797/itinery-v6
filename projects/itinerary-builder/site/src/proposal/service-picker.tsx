import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Button,
  Icon,
  IconButton,
  useTheme,
  type IconName,
} from "../../../src/index";
import {
  budgetTags,
  money,
  serviceBudget,
  serviceTypes,
  uid,
  type Service,
} from "./model";
import { serviceCatalog } from "./catalog";

const types = [
  ...serviceTypes,
  {
    name: "Visa",
    icon: "passport" as IconName,
    hint: "Visa assistance & processing",
  },
];
export function ServicePicker({
  day,
  location,
  initialType,
  onChoose,
  onClose,
  presentation = "default",
  uniformIcons = false,
  allowedTypes,
  additionalOfferings,
}: {
  day: number;
  location: string;
  initialType: string;
  onChoose: (service: Service) => void;
  onClose: () => void;
  presentation?: "default" | "folio";
  uniformIcons?: boolean;
  allowedTypes?: string[];
  additionalOfferings?: Service[];
}) {
  const { theme } = useTheme();
  const [type, setType] = useState(
    initialType === "All types" ? "" : initialType,
  );
  const [source, setSource] = useState<"inventory" | "custom">("inventory");
  const [search, setSearch] = useState("");
  const [budget, setBudget] = useState("All budgets");
  const [sort, setSort] = useState("Recommended");
  const inventory = additionalOfferings
    ? [...serviceCatalog, ...additionalOfferings]
    : serviceCatalog;
  const results = inventory
    .filter(
      (s) =>
        s.type === type &&
        (budget === "All budgets" || serviceBudget(s) === budget) &&
        `${s.title} ${s.vendorName} ${s.description}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Price: low to high"
        ? a.price - b.price
        : sort === "Price: high to low"
          ? b.price - a.price
          : 0,
    );
  const category = types.find((t) => t.name === type);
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
          className={`pe-add-modal${presentation === "folio" ? " pf-service-picker" : ""}${uniformIcons ? " pi-service-picker" : ""}`}
          data-theme={theme}
        >
          <header className="pe-modal-heading">
            {presentation === "folio" ? (
              <span className="pf-picker-heading-icon">
                <Icon name={category?.icon || "package-plus"} size="lg" />
              </span>
            ) : null}
            <div>
              <Dialog.Title>Add a service</Dialog.Title>
              <Dialog.Description>
                Day {day + 1}
                {location ? ` · ${location}` : ""}.{" "}
                {presentation === "folio"
                  ? "Choose a service for this part of the journey."
                  : "Choose exactly what you'd like to add."}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <IconButton icon="x" aria-label="Close service picker" />
            </Dialog.Close>
          </header>
          {!type ? (
            <div className="pe-service-types">
              <h3>What are you adding?</h3>
              <div>
                {types
                  .filter((t) => !allowedTypes || allowedTypes.includes(t.name))
                  .map((t) => (
                    <button
                      type="button"
                      key={t.name}
                      data-type={t.name}
                      onClick={() => {
                        setType(t.name);
                        setSource(t.name === "Visa" ? "custom" : "inventory");
                      }}
                    >
                      <span>
                        <Icon name={t.icon} size="lg" />
                      </span>
                      <strong>{t.name}</strong>
                      <small>{t.hint}</small>
                      <Icon name="chevron-right" />
                    </button>
                  ))}
              </div>
              <p>
                <Icon name="info" />
                Choose a vendor offering, or create your own service.
              </p>
            </div>
          ) : (
            <>
              <div className="pe-picker-category">
                <button
                  type="button"
                  onClick={() => {
                    setType("");
                    setSearch("");
                    setBudget("All budgets");
                  }}
                >
                  <Icon name="arrow-left" />
                  Service types
                </button>
                <span>
                  <Icon name={category?.icon || "ticket"} />
                  {type}
                </span>
                <div role="group" aria-label="Service source">
                  <button
                    type="button"
                    aria-pressed={source === "inventory"}
                    onClick={() => setSource("inventory")}
                  >
                    Vendor inventory
                  </button>
                  <button
                    type="button"
                    aria-pressed={source === "custom"}
                    onClick={() => setSource("custom")}
                  >
                    Custom service
                  </button>
                </div>
              </div>
              {source === "inventory" ? (
                <>
                  <div className="pe-picker-filters">
                    <label>
                      <span>Search offerings</span>
                      <div>
                        <Icon name="search" />
                        <input
                          autoFocus
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={`Search ${type.toLowerCase()}s or vendors`}
                        />
                      </div>
                    </label>
                    <label>
                      <span>Budget</span>
                      <select
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                      >
                        <option>All budgets</option>
                        {budgetTags.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Sort</span>
                      <select
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                      >
                        <option>Recommended</option>
                        <option>Price: low to high</option>
                        <option>Price: high to low</option>
                      </select>
                    </label>
                  </div>
                  <div
                    className="pe-picker-results"
                    role="region"
                    tabIndex={0}
                    aria-label="Vendor offerings"
                  >
                    <p role="status">
                      {results.length}{" "}
                      {results.length === 1 ? "offering" : "offerings"}{" "}
                      available in example inventory
                    </p>
                    {results.map((s) => (
                      <article key={s.id}>
                        {s.image ? (
                          <img src={s.image} alt="" />
                        ) : (
                          <span className="pe-offering-icon">
                            <Icon name={category?.icon || "ticket"} size="lg" />
                          </span>
                        )}
                        <div>
                          <span className="pe-offering-budget">{s.budget}</span>
                          <h3>{s.title}</h3>
                          <small>{s.vendorName}</small>
                          <p>{s.description}</p>
                        </div>
                        <div className="pe-offering-action">
                          <strong>
                            {s.vendorId?.startsWith("rate-card:")
                              ? "Vendor rate card"
                              : money(s.price)}
                          </strong>
                          <small>
                            {s.vendorId?.startsWith("rate-card:")
                              ? "Uses your rooms, dates and guests"
                              : "Example rate for 2 travelers"}
                          </small>
                          <Button
                            variant="primary"
                            size="sm"
                            aria-label={`Add service: ${s.title}`}
                            onClick={() => onChoose(s)}
                          >
                            Add service
                          </Button>
                        </div>
                      </article>
                    ))}
                    {results.length === 0 ? (
                      <div className="pe-picker-empty">
                        <Icon name="search" size="xl" />
                        <h3>No {type.toLowerCase()} offerings found</h3>
                        <p>
                          {type === "Visa"
                            ? "Visa inventory isn't connected. Create a custom visa service with your supplier details."
                            : "Try another search or budget, or create a custom service."}
                        </p>
                        <Button
                          onClick={() => {
                            setSearch("");
                            setBudget("All budgets");
                          }}
                        >
                          Clear filters
                        </Button>
                        <Button
                          variant="primary"
                          onClick={() => setSource("custom")}
                        >
                          Create custom {type.toLowerCase()} service
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  <footer className="pe-picker-footer">
                    <span>
                      <Icon name="info" />
                      Example inventory. Confirm rates and availability with
                      your supplier.
                    </span>
                    <Button onClick={() => setSource("custom")}>
                      Create custom {type.toLowerCase()}
                    </Button>
                  </footer>
                </>
              ) : (
                <CustomService key={type} type={type} onChoose={onChoose} />
              )}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CustomService({
  type,
  onChoose,
}: {
  type: string;
  onChoose: (s: Service) => void;
}) {
  return (
    <form
      className="pe-custom-service"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        onChoose({
          id: uid(),
          type,
          title: String(data.get("title")).trim(),
          vendorName: String(data.get("vendor")).trim(),
          description: String(data.get("description")).trim(),
          price: Number(data.get("price")),
          time: String(data.get("time")),
          cost: 0,
          image: "",
          layout: "image-left",
          internalNote: "",
          optional: false,
        });
      }}
    >
      <div className="pe-custom-fields">
        <h3>Your {type.toLowerCase()} service</h3>
        <p>
          Start with the essentials. Images, layout, costs, and notes can be
          edited after adding.
        </p>
        <label className="pd-field">
          <span>Service title</span>
          <input
            name="title"
            required
            maxLength={160}
            placeholder={
              type === "Visa"
                ? "e.g. UAE 30-day tourist visa"
                : `e.g. Private ${type.toLowerCase()}`
            }
          />
        </label>
        <label className="pd-field">
          <span>Vendor / supplier</span>
          <input
            name="vendor"
            maxLength={160}
            placeholder="Your supplier's name"
          />
        </label>
        <div className="pd-field-grid">
          <label className="pd-field">
            <span>Service time</span>
            <input name="time" type="time" defaultValue="09:00" required />
          </label>
          <label className="pd-field">
            <span>Client price (INR)</span>
            <input
              name="price"
              type="number"
              min={1}
              max={99999999}
              required
              placeholder="0"
            />
          </label>
        </div>
        <label className="pd-field">
          <span>Client description</span>
          <textarea
            name="description"
            required
            rows={3}
            placeholder={
              type === "Visa"
                ? "Visa type, processing time, validity, and required documents"
                : "Describe what the traveler receives"
            }
          />
        </label>
      </div>
      <footer className="pe-picker-footer">
        <span>
          <Icon name="shield-check" />
          You can refine all details after adding.
        </span>
        <Button variant="primary" type="submit" leadingIcon="plus">
          Add {type.toLowerCase()} service
        </Button>
      </footer>
    </form>
  );
}
