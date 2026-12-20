import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { createFormatters } from "@paryatech/format";
import { DateText, SearchField, Switch } from "@paryatech/ui";
import { Button, Icon, IconButton, useTheme, type IconName } from "../../../src/index";
import { budgetTags, money, serviceBudget, serviceTypes, uid, type Service } from "./model";
import { inventoryOfferings, readInventory } from "./l-inventory";
import { addDays } from "../supply/dates";
import { quoteVendorOffering, type VendorCatalogContext } from "./v4-offering-quotes";
import { supplyOfferings } from "./v4-rate-quotes";
import { VendorOfferingCard } from "./v4-vendor-offering-card";
import { V4ServicePicker } from "./v4-staff-service-picker";
import { isVariantG, isVariantR } from "./variant";
import { gCards } from "../vendors/g-hotels";
import "./v4-service-picker.css";

const types = [
  ...serviceTypes,
  {
    name: "Visa",
    icon: "passport" as IconName,
    hint: "Visa assistance & processing",
  },
];
const format = createFormatters();

const vendorTypeLabel = (type: string) =>
  type === "Stay"
    ? "Accommodation"
    : type === "Transfer"
      ? "Transport"
      : type === "Experience"
        ? "Activity"
        : type;

function travellerSummary(proposal: VendorCatalogContext["proposal"]) {
  const children = proposal.children ?? 0;
  const infants = proposal.infants ?? 0;
  const adults = proposal.travelers - children - infants;
  return [
    adults > 0 && `${adults} ${adults === 1 ? "adult" : "adults"}`,
    children > 0 && `${children} ${children === 1 ? "child" : "children"}`,
    infants > 0 && `${infants} ${infants === 1 ? "infant" : "infants"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function sameLocation(a: string, b?: string) {
  const left = a.trim().toLowerCase();
  const right = b?.trim().toLowerCase();
  return Boolean(left && right && (left.includes(right) || right.includes(left)));
}

export function ServicePicker({
  day,
  location,
  initialType,
  onChoose,
  onReviewRooms,
  onClose,
  presentation = "default",
  uniformIcons = false,
  allowedTypes,
  additionalOfferings,
  vendorContext,
  draftKey = "parya.l.custom",
}: {
  day: number;
  location: string;
  initialType: string;
  onChoose: (service: Service) => void;
  onReviewRooms?: (service: Service) => void;
  onClose: () => void;
  presentation?: "default" | "folio";
  uniformIcons?: boolean;
  allowedTypes?: string[];
  additionalOfferings?: Service[];
  vendorContext?: VendorCatalogContext;
  draftKey?: string;
}) {
  const { theme } = useTheme();
  const supply = vendorContext?.supply;
  const proposal = vendorContext?.proposal;
  const targetDay = vendorContext?.dayId;
  const inventory = useMemo(readInventory, []);
  const offerings = useMemo(() => {
    const legacy = inventoryOfferings(inventory);
    if (!supply) return legacy;
    return supplyOfferings(supply).map((offering) => {
      const media = legacy.find((item) => item.inventoryItemId === offering.inventoryItemId);
      return media ? { ...offering, image: media.image, time: media.time, layout: media.layout, internalNote: media.internalNote } : offering;
    });
  }, [inventory, supply]);
  const [restored] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`${draftKey}.picker`) || "null") as {
        type: string;
        source: "inventory" | "custom";
      } | null;
      return saved &&
        (initialType === "All types" || saved.type === initialType) &&
        (!saved.type || !allowedTypes || allowedTypes.includes(saved.type))
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [type, setType] = useState(restored?.type || (initialType === "All types" ? "" : initialType));
  const [source, setSource] = useState<"inventory" | "custom">(
    restored?.source ||
      (supply && initialType !== "All types" && !offerings.some(({ type }) => type === initialType)
        ? "custom"
        : "inventory"),
  );
  const [search, setSearch] = useState("");
  const [budget, setBudget] = useState("All budgets");
  const [sort, setSort] = useState("Recommended");
  const [allLocations, setAllLocations] = useState(false);
  useEffect(() => {
    localStorage.setItem(`${draftKey}.picker`, JSON.stringify({ type, source }));
  }, [draftKey, type, source]);
  const quotes = useMemo(
    () =>
      new Map(
        proposal && targetDay && supply && source === "inventory"
          ? offerings
              .filter((item) => item.type === type)
              .map(
                (service) =>
                  [
                    service.id,
                    quoteVendorOffering({ proposal, dayId: targetDay, supply }, service, inventory),
                  ] as const,
              )
          : [],
      ),
    [proposal, targetDay, supply, source, offerings, type, inventory],
  );
  const tripPlaces = proposal
    ? [location, ...proposal.destination.split(","), ...proposal.days.map((item) => item.location)]
    : [];
  const inTrip = (id: string) => {
    const quote = quotes.get(id);
    return tripPlaces.some(
      (place) =>
        sameLocation(place, quote?.location) ||
        Boolean(quote?.country && place.trim().toLowerCase() === quote.country.toLowerCase()),
    );
  };
  const nearbyCount = [...quotes.keys()].filter(inTrip).length;
  const locationFilter = nearbyCount > 0 && nearbyCount < quotes.size;
  const priority = (id: string) => {
    const quote = quotes.get(id);
    return (sameLocation(location, quote?.location) ? 2 : 0) + (quote?.sellingPrice != null ? 1 : 0);
  };
  const results = offerings
    .filter(
      (s) =>
        s.type === type &&
        (!locationFilter || allLocations || inTrip(s.id)) &&
        (supply || budget === "All budgets" || serviceBudget(s) === budget) &&
        `${s.title} ${s.vendorName ?? ""} ${quotes.get(s.id)?.location ?? ""} ${s.description}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      supply
        ? priority(b.id) - priority(a.id) || a.title.localeCompare(b.title)
        : sort === "Price: low to high"
          ? a.price - b.price
          : sort === "Price: high to low"
            ? b.price - a.price
            : 0,
    );
  const category = types.find((t) => t.name === type);
  const categoryLabel = supply ? vendorTypeLabel(type) : type;
  if (vendorContext && proposal) return <V4ServicePicker
    key={type || "types"}
    description={[`Day ${day + 1}`, location, travellerSummary(proposal), proposal.start ? format.date(addDays(proposal.start, day)) : ""].filter(Boolean).join(" · ")}
    types={types.filter(({ name }) => !allowedTypes || allowedTypes.includes(name)).map(({ name, icon }) => ({ value: name, label: vendorTypeLabel(name), icon }))}
    type={type} initialType={initialType} onType={(value) => { setType(value); setSearch(""); setAllLocations(false); setSource("inventory"); }}
    source={source} onSource={setSource} query={search} onQuery={setSearch} allLocations={allLocations} onAllLocations={setAllLocations}
    showLocations={locationFilter} onClose={onClose} onChoose={onChoose} onReviewRooms={onReviewRooms} draftKey={`${draftKey}.${type}`}
    showOptionNote={(proposal.tiers?.length ?? 0) > 1 && !vendorContext.replaceId}
    results={[...(isVariantG() && !isVariantR() && type === "Stay" ? gHotelRows(search, location, allLocations) : []), ...results.flatMap((service) => {
      const quote = quotes.get(service.id);
      if (!quote) return [];
      const appears = proposal.days.findIndex((record) => record.services.some((saved) => saved.id !== vendorContext.replaceId && saved.inventoryItemId === service.inventoryItemId));
      return [{ service, quote, existingDay: appears >= 0 ? appears + 1 : undefined }];
    })]}
  />;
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
          className={`pe-add-modal${presentation === "folio" ? " pf-service-picker" : ""}${uniformIcons ? " pi-service-picker" : ""}${supply ? " v4-service-picker" : ""}`}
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
                        setSource(
                          (supply ? !offerings.some(({ type }) => type === t.name) : t.name === "Visa")
                            ? "custom"
                            : "inventory",
                        );
                      }}
                    >
                      <span>
                        <Icon name={t.icon} size="lg" />
                      </span>
                      <strong>{supply ? vendorTypeLabel(t.name) : t.name}</strong>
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
                  {categoryLabel}
                </span>
                <div role="group" aria-label="Service source">
                  <button
                    type="button"
                    aria-pressed={source === "inventory"}
                    onClick={() => setSource("inventory")}
                  >
                    {supply ? "Vendor services" : "Vendor inventory"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={source === "custom"}
                    onClick={() => setSource("custom")}
                  >
                    {supply ? "Manual quote" : "Custom service"}
                  </button>
                </div>
              </div>
              {source === "inventory" ? (
                <>
                  {supply && proposal ? (
                    <div className="v4-offering-toolbar">
                      <SearchField
                        aria-label="Search services"
                        value={search}
                        onValueChange={setSearch}
                        placeholder="Search by name, vendor or place"
                      />
                      <p className="v4-offering-context">
                        <Icon name="users" size="sm" />
                        <span>{travellerSummary(proposal)}</span>
                        {proposal.start && <DateText value={addDays(proposal.start, day)} />}
                      </p>
                    </div>
                  ) : (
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
                        <select value={budget} onChange={(e) => setBudget(e.target.value)}>
                          <option>All budgets</option>
                          {budgetTags.map((b) => (
                            <option key={b}>{b}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Sort</span>
                        <select value={sort} onChange={(e) => setSort(e.target.value)}>
                          <option>Recommended</option>
                          <option>Price: low to high</option>
                          <option>Price: high to low</option>
                        </select>
                      </label>
                    </div>
                  )}
                  <div className="pe-picker-results" role="region" tabIndex={0} aria-label="Vendor offerings">
                    {supply ? (
                      <div className="v4-offering-results-bar">
                        <p role="status">
                          {results.length} {results.length === 1 ? "vendor service" : "vendor services"}
                          {locationFilter && !allLocations ? " for this trip" : ""}
                        </p>
                        {locationFilter && (
                          <Switch
                            label="All locations"
                            checked={allLocations}
                            onCheckedChange={setAllLocations}
                          />
                        )}
                      </div>
                    ) : (
                      <p role="status">
                        {results.length} {results.length === 1 ? "offering" : "offerings"} available from
                        workspace vendors
                      </p>
                    )}
                    {results.map((s) => {
                      const quote = quotes.get(s.id);
                      const matchingDay = proposal?.days.findIndex(({ services }) => services.some(
                        (saved) => saved.id !== vendorContext?.replaceId && saved.inventoryItemId === s.inventoryItemId,
                      ));
                      return quote ? (
                        <VendorOfferingCard
                          key={s.id}
                          service={s}
                          quote={quote}
                          icon={type === "Stay" ? "hotel" : category?.icon || "ticket"}
                          add={() => onChoose(s)}
                          reviewRooms={onReviewRooms && (() => onReviewRooms(s))}
                          existingDay={matchingDay !== undefined && matchingDay >= 0 ? matchingDay + 1 : undefined}
                        />
                      ) : (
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
                            <strong>{s.inventoryItemId ? "Vendor rate card" : money(s.price)}</strong>
                            <small>
                              {s.inventoryItemId
                                ? "Highest eligible tier · editable in Costing"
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
                      );
                    })}
                    {results.length === 0 ? (
                      <div className="pe-picker-empty">
                        <Icon name="search" size="xl" />
                        <h3>
                          No {categoryLabel.toLowerCase()} {supply ? "services" : "offerings"} found
                        </h3>
                        <p>
                          {supply
                            ? "Try a different name or place, or enter a manual quote."
                            : type === "Visa"
                              ? "Visa inventory isn't connected. Create a custom visa service with your supplier details."
                              : "Try another search or budget, or create a custom service."}
                        </p>
                        {(!supply || search) && (
                          <Button
                            onClick={() => {
                              setSearch("");
                              setBudget("All budgets");
                            }}
                          >
                            {supply ? "Clear search" : "Clear filters"}
                          </Button>
                        )}
                        <Button variant="primary" onClick={() => setSource("custom")}>
                          {supply ? "Enter manual quote" : `Create custom ${type.toLowerCase()} service`}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  <footer className="pe-picker-footer">
                    <span>
                      <Icon name="info" />
                      {supply
                        ? "Prices use the saved trip dates, rooms and travellers."
                        : "Workspace sample rate cards. Each vendor service has one card."}
                    </span>
                    <Button onClick={() => setSource("custom")}>
                      {supply ? "Enter manual quote" : `Create custom ${type.toLowerCase()}`}
                    </Button>
                  </footer>
                </>
              ) : (
                <CustomService
                  key={type}
                  type={type}
                  draftKey={`${draftKey}.${type}`}
                  onChoose={(service) => {
                    localStorage.removeItem(`${draftKey}.picker`);
                    onChoose(service);
                  }}
                />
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
  draftKey,
}: {
  type: string;
  onChoose: (s: Service) => void;
  draftKey: string;
}) {
  const [saved] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) || "{}");
    } catch {
      return {};
    }
  });
  return (
    <form
      className="pe-custom-service"
      onChange={(e) => {
        const values = Object.fromEntries(new FormData(e.currentTarget).entries());
        localStorage.setItem(draftKey, JSON.stringify(values));
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        onChoose({
          id: uid(),
          type,
          title: String(data.get("title")).trim(),
          vendorName: String(data.get("vendor")).trim(),
          description: String(data.get("description")).trim(),
          price: 0,
          time: String(data.get("time")),
          cost: 0,
          image: "",
          layout: "image-left",
          internalNote: "",
          optional: false,
        });
        localStorage.removeItem(draftKey);
      }}
    >
      <div className="pe-custom-fields">
        <h3>Your {type.toLowerCase()} service</h3>
        <p>
          Save the service now as Needs quote. Confirm supplier costs and price in Costing later. Form drafts
          are saved on this browser.
        </p>
        <label className="pd-field">
          <span>Service title</span>
          <input
            name="title"
            defaultValue={saved.title || ""}
            required
            maxLength={160}
            placeholder={
              type === "Visa" ? "e.g. UAE 30-day tourist visa" : `e.g. Private ${type.toLowerCase()}`
            }
          />
        </label>
        <label className="pd-field">
          <span>Vendor / supplier</span>
          <input
            name="vendor"
            defaultValue={saved.vendor || ""}
            maxLength={160}
            placeholder="Your supplier's name"
          />
        </label>
        <div className="pd-field-grid">
          <label className="pd-field">
            <span>Service time</span>
            <input name="time" type="time" defaultValue={saved.time || "09:00"} required />
          </label>
          <label className="pd-field">
            <span>Pricing status</span>
            <input value="Needs quote" readOnly />
          </label>
        </div>
        <label className="pd-field">
          <span>Client description</span>
          <textarea
            name="description"
            defaultValue={saved.description || ""}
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

/**
 * V4 · G: the real supplier hotels (rate cards) as Stay rows. Their price depends on the rooms, so choosing one opens
 * Find a stay for that hotel; the row never shows a made-up price. Rows in the day's city come first.
 */
function gHotelRows(search: string, location: string | undefined, allLocations: boolean) {
  const here = (city: string) => Boolean(location && location.toLowerCase().includes(city.toLowerCase()));
  const query = search.trim().toLowerCase();
  return gCards()
    .filter((card) => `${card.hotel.name} ${card.vendor.name} ${card.hotel.city} ${card.hotel.region}`.toLowerCase().includes(query))
    .filter((card) => !location || allLocations || query || here(card.hotel.city))
    .sort((a, b) => Number(here(b.hotel.city)) - Number(here(a.hotel.city)) || a.hotel.name.localeCompare(b.hotel.name))
    .map((card) => ({
      service: { id: `g-hotel:${card.id}`, inventoryItemId: `g-hotel:${card.id}`, type: "Stay", title: card.hotel.name,
        vendorName: card.vendor.name, description: "", price: 0, cost: 0, image: "", time: "" } as unknown as Service,
      quote: { location: [...new Set([card.hotel.city, card.hotel.region])].filter((part) => part && !/not stated/i.test(part)).join(", ") || "City not on the sheet", sellingPrice: null, currency: card.currency,
        reason: "Priced from your rooms in Find a stay" },
    }));
}
