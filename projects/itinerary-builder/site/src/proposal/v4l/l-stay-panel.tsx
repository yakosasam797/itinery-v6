/**
 * V4 · L "Add a place to stay" (designer feedback 2026-11-27, round 2): TripAdvisor's flow in our side panel.
 * 1. Search: photo cards with the area, name, guest rating, star class and place; a filter beside the search;
 *    "Add your own" for a hotel that isn't listed; Next once one is picked.
 * 2. The stay: the picked hotel, check-in and nights, Booked? Yes / No (staff only), and the room type, meal plan
 *    and a note under "Additional details". No rate card or price here: the stay is priced on request.
 */
import { useMemo, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, ChoiceChips, EmptyState, Icon, IconButton, Modal, Popover, QuantityField, SearchField, SegmentedControl, SelectField,
  Tag, TextArea, TextField, TextLink,
} from "@paryatech/ui";
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { MediaInventory } from "../media-inventory";
import type { MealPlanCode } from "../v4g";
import { dayDateLabel } from "../v4-itinerary";
import type { LBooking } from "./l-proposal";
import { ResultSkeleton } from "./l-add-panel";
import { SidePanel } from "./l-side-panel.gap";
import { useDemoSearch } from "./l-search-source";
import { defaultStayFilter, lStays, regionOf, searchStays, staysElsewhere, type LStay, type StayFilter, type StayWhere } from "./stays";

export interface StayChoice {
  stay: LStay;
  dayId: string;
  nights: number;
  booking: LBooking;
  roomTypeName: string;
  mealPlan: MealPlanCode;
  note: string;
}

const mealPlans: { value: MealPlanCode; label: string }[] = [
  { value: "EPAI", label: "Room only" }, { value: "CPAI", label: "Breakfast" }, { value: "MAPAI", label: "Half board" }, { value: "APAI", label: "All meals" },
];
const format = createFormatters();
const count = { format: (n: number) => format.number(n) };

/** Nights in this place from the day: the days after it with the same place, at least one, never past the last day. */
function nightsHere(p: OperationalProposal, dayId: string) {
  const index = p.days.findIndex(({ id }) => id === dayId);
  const place = p.days[index]?.location.trim().toLowerCase();
  let nights = 1;
  while (index + nights < p.days.length - 1 && p.days[index + nights].location.trim().toLowerCase() === place) nights++;
  return nights;
}

/** Guest rating as five dots, filled to the rating (half dots for .3–.7). */
function RatingDots({ rating, reviews }: { rating: number; reviews: number }) {
  return <span className="ls-rating" aria-label={`Rated ${rating} out of 5 from ${count.format(reviews)} reviews`}>
    <span className="ls-rating-value" aria-hidden="true">{rating.toFixed(1)}</span>
    <span className="ls-dots" aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => {
      const fill = rating - n >= 0.75 ? "full" : rating - n >= 0.25 ? "half" : "empty";
      return <span key={n} className="ls-dot" data-fill={fill} />;
    })}</span>
    <span className="ls-reviews" aria-hidden="true">({count.format(reviews)})</span>
  </span>;
}

function StayCard({ stay, selected, onSelect, compact = false }: { stay: LStay; selected?: boolean; onSelect?: () => void; compact?: boolean }) {
  const body = <>
    <span className="ls-photo">{stay.image ? <img src={stay.image} alt="" loading="lazy" /> : <Icon name="bed" size="lg" />}</span>
    <span className="ls-text">
      <span className="ls-area">{stay.area}</span>
      <strong className="ls-name">{stay.name}</strong>
      {stay.custom ? <span className="ls-new">Added by you</span> : <RatingDots rating={stay.rating} reviews={stay.reviews} />}
      <span className="ls-facts">
        <span><Icon name="bed" size="xs" />{stay.stars ? `${stay.stars}-star ${stay.kind.toLowerCase()}` : stay.kind}</span>
        <span><Icon name="map-pin" size="xs" />{stay.city}</span>
      </span>
    </span>
    {onSelect && <span className="ls-check" aria-hidden="true">{selected && <Icon name="check" size="sm" />}</span>}
  </>;
  return onSelect
    ? <button type="button" className="ls-card" aria-pressed={selected} onClick={onSelect} data-compact={compact || undefined}>{body}</button>
    : <div className="ls-card" data-compact={compact || undefined}>{body}</div>;
}

/** V4 · M "Edit stay": the stay as it is (hotel, check-in, nights, booking, room and meals). */
export interface StayEdit { stay: LStay; form: Omit<StayChoice, "stay"> }

export function StayPanel({ proposal: p, dayId, near, mode, roomsLine, onAdd, onClose, edit }: {
  proposal: OperationalProposal;
  dayId: string;
  near: string;
  mode: "panel" | "inline";
  /** "3 adults · 1 child · 1 room", or how rooms will be suggested while they are not decided. */
  roomsLine: string;
  onAdd: (choice: StayChoice) => void;
  onClose: () => void;
  edit?: StayEdit;
}) {
  const [step, setStep] = useState<"search" | "own" | "details">(edit ? "details" : "search");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StayFilter>(defaultStayFilter);
  const [own, setOwn] = useState<LStay[]>(() => edit?.stay.custom ? [edit.stay] : []);
  const [picked, setPicked] = useState<LStay | null>(edit?.stay ?? null);
  const all = useMemo(() => [...own, ...lStays], [own]);
  const search = useDemoSearch("hotels", JSON.stringify([query, near, filter, own.length]), () => searchStays(all, query, near, filter));
  const results = search.state.results ?? [];
  const pending = search.state.status === "loading";
  const filters = filter.stars.length + Number(filter.where !== defaultStayFilter.where);
  const region = regionOf(near);
  const elsewhere = search.state.status === "ready" ? staysElsewhere(all, query, near, filter) : 0;
  const whereOptions: { value: StayWhere; label: string }[] = [
    ...(near ? [{ value: "city" as const, label: near }] : []),
    ...(region ? [{ value: "region" as const, label: region }] : []),
    { value: "all", label: "Everywhere" },
  ];
  const scopeName = filter.where === "city" ? near : filter.where === "region" ? region ?? "" : "";

  if (step === "own") return <OwnStay near={near} mode={mode} initialName={query} onClose={onClose} onBack={() => setStep("search")}
    onNext={(stay) => { setOwn((list) => [stay, ...list]); setPicked(stay); setStep("details"); }} />;
  if (step === "details" && picked) return <StayDetails p={p} dayId={dayId} stay={picked} mode={mode} roomsLine={roomsLine}
    onBack={() => setStep("search")} onClose={onClose} onAdd={onAdd} initial={edit?.form} />;

  return <SidePanel mode={mode} title={edit ? "Choose another hotel" : "Add a place to stay"} onClose={onClose} onBack={edit ? () => setStep("details") : undefined}
    footer={<div className="lb-panel-actions ls-foot">
      <Button leadingIcon="plus" onClick={() => setStep("own")}>Add your own</Button>
      <Button variant="primary" disabled={!picked} onClick={() => setStep("details")}>Next</Button>
    </div>}>
    <div className="lb-search ls-search">
      <SearchField value={query} onValueChange={setQuery} placeholder="Search hotels by name or area" shortcut="" autoFocus />
      <Popover title="Filter hotels" width="sm" align="end"
        trigger={<IconButton icon="filter" variant={filters ? "primary" : "outline"} label={filters ? `Filters, ${filters} on` : "Filters"} />}
        footer={<Button size="sm" variant="ghost" disabled={!filters} onClick={() => setFilter(defaultStayFilter)}>Clear filters</Button>}>
        <div className="ls-filter">
          <span className="lb-label" id="ls-stars">Star class</span>
          <ChoiceChips aria-labelledby="ls-stars" value={filter.stars.map(String)}
            options={[{ value: "3", label: "3 star" }, { value: "4", label: "4 star" }, { value: "5", label: "5 star" }]}
            onValueChange={(value) => setFilter({ ...filter, stars: value.map(Number) as StayFilter["stars"] })} />
          {whereOptions.length > 1 && <>
            <span className="lb-label" id="ls-where">Where</span>
            <SegmentedControl aria-labelledby="ls-where" size="sm" value={whereOptions.some(({ value }) => value === filter.where) ? filter.where : "all"}
              options={whereOptions} onValueChange={(value) => setFilter({ ...filter, where: value as StayWhere })} />
          </>}
        </div>
      </Popover>
    </div>
    {search.state.status === "error"
      ? <EmptyState variant="error" size="sm" title="Hotels didn’t load"
        description="Check your connection and try again."
        action={<Button variant="secondary" leadingIcon="rotate-ccw" onClick={search.retry}>Try again</Button>} />
      : pending && !search.state.results ? <ResultSkeleton label="Searching hotels" rows={3} shape="card" />
      : results.length === 0
      ? <EmptyState variant="no-results" size="sm" title={query ? `No hotel called “${query}”${scopeName ? ` in ${scopeName}` : ""}` : "No hotel matches these filters"}
        description={elsewhere ? `${elsewhere} ${elsewhere === 1 ? "hotel matches" : "hotels match"} in other places.` : "Change the search or the filters, or add the hotel yourself."}
        action={elsewhere ? <Button variant="secondary" leadingIcon="globe" onClick={() => setFilter({ ...filter, where: "all" })}>Search everywhere</Button>
          : <Button variant="secondary" leadingIcon="plus" onClick={() => setStep("own")}>Add your own</Button>} />
      : <ul className="ls-list" aria-label="Hotels" aria-busy={pending || undefined} data-pending={pending || undefined}>
        {results.map((stay) => <li key={stay.key}>
          <StayCard stay={stay} selected={picked?.key === stay.key} onSelect={() => setPicked(picked?.key === stay.key ? null : stay)} />
        </li>)}
      </ul>}
    {results.length > 0 && elsewhere > 0 && <p className="ls-elsewhere">
      <span>{elsewhere} more {elsewhere === 1 ? "hotel" : "hotels"} outside {scopeName}.</span>
      <TextLink onClick={() => setFilter({ ...filter, where: "all" })}>Show everywhere</TextLink>
    </p>}
  </SidePanel>;
}

function StayDetails({ p, dayId, stay, mode, roomsLine, onBack, onClose, onAdd, initial }: {
  p: OperationalProposal; dayId: string; stay: LStay; mode: "panel" | "inline"; roomsLine: string;
  onBack: () => void; onClose: () => void; onAdd: (choice: StayChoice) => void;
  initial?: Omit<StayChoice, "stay">;
}) {
  const fresh = () => ({ dayId, nights: nightsHere(p, dayId), booking: { booked: false } as LBooking, roomTypeName: "", mealPlan: "CPAI" as MealPlanCode, note: "" });
  const [form, setForm] = useState(() => initial ?? fresh());
  const [more, setMore] = useState(!!initial && Boolean(initial.roomTypeName || initial.note));
  const index = p.days.findIndex(({ id }) => id === form.dayId);
  const maxNights = Math.max(1, p.days.length - 1 - Math.max(0, index));
  const checkOut = dateAt(p.start, index + Math.min(form.nights, maxNights));
  const patch = (value: Partial<typeof form>) => setForm((current) => ({ ...current, ...value }));
  return <SidePanel mode={mode} title={initial ? "Edit stay" : "Add a place to stay"} onBack={initial ? undefined : onBack} onClose={onClose}
    footer={initial ? <div className="lb-panel-actions ls-foot">
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" leadingIcon="check" onClick={() => onAdd({ stay, ...form, nights: Math.min(form.nights, maxNights) })}>Save changes</Button>
    </div> : <div className="lb-panel-actions ls-foot">
      <Button variant="ghost" onClick={() => { setForm(fresh()); setMore(false); }}>Clear</Button>
      <Button variant="primary" onClick={() => onAdd({ stay, ...form, nights: Math.min(form.nights, maxNights) })}>Add to itinerary</Button>
    </div>}>
    <div className="ls-details">
      <StayCard stay={stay} compact />
      {initial && <p className="lb-manual-link mb-edit-swap"><Icon name="search" size="sm" /><span>Different hotel?</span>
        <TextLink onClick={onBack}>Choose another</TextLink></p>}
      <div className="ls-row">
        <SelectField label="Check-in" value={form.dayId} onValueChange={(value) => patch({ dayId: value, nights: Math.min(form.nights, Math.max(1, p.days.length - 1 - p.days.findIndex(({ id }) => id === value))) })}
          options={p.days.slice(0, Math.max(1, p.days.length - 1)).map((d, n) => ({ value: d.id, label: `Day ${n + 1} · ${dayDateLabel(dateAt(p.start, n) ?? "", " ")}${d.location ? ` · ${d.location}` : ""}` }))} />
        <QuantityField label="Nights" value={Math.min(form.nights, maxNights)} min={1} max={maxNights} unit={{ one: "night", other: "nights" }}
          hint={checkOut ? `Check-out ${dayDateLabel(checkOut, " ")}` : undefined} onValueChange={(nights) => patch({ nights })} />
      </div>
      <div className="ls-field">
        <span className="lb-label" id="ls-booked">Booked? <span className="lb-muted-inline">(staff only)</span></span>
        <ChoiceChips aria-labelledby="ls-booked" multiple={false} value={[form.booking.booked ? "yes" : "no"]}
          options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]}
          onValueChange={(value) => { if (value[0]) patch({ booking: { ...form.booking, booked: value[0] === "yes" } }); }} />
        {form.booking.booked && <TextField label="Confirmation number" optional value={form.booking.confirmation ?? ""} maxLength={40}
          placeholder="e.g. RJ-48213" onValueChange={(confirmation) => patch({ booking: { ...form.booking, confirmation } })} />}
      </div>
      <p className="lb-rooms-line"><Icon name="users" size="sm" /><span>{roomsLine}</span></p>
      <button type="button" className="ls-more" aria-expanded={more} onClick={() => setMore(!more)}>
        Additional details<Icon name={more ? "chevron-up" : "chevron-down"} size="sm" />
      </button>
      {more && <div className="ls-more-body">
        <TextField label="Room type" optional value={form.roomTypeName} placeholder="e.g. Deluxe Room" maxLength={60} onValueChange={(roomTypeName) => patch({ roomTypeName })} />
        <div className="ls-field">
          <span className="lb-label" id="ls-meals">Meal plan</span>
          <SegmentedControl aria-labelledby="ls-meals" size="sm" value={form.mealPlan} options={mealPlans}
            onValueChange={(value) => patch({ mealPlan: value as MealPlanCode })} />
        </div>
        <TextArea label="Note" optional rows={2} value={form.note} maxLength={200} placeholder="e.g. Ask for lake-view rooms" onValueChange={(note) => patch({ note })} />
      </div>}
    </div>
  </SidePanel>;
}

function OwnStay({ near, mode, initialName, onBack, onClose, onNext }: {
  near: string; mode: "panel" | "inline"; initialName: string; onBack: () => void; onClose: () => void; onNext: (stay: LStay) => void;
}) {
  const [name, setName] = useState(initialName);
  const [area, setArea] = useState("");
  const [city, setCity] = useState(near);
  const [stars, setStars] = useState("4");
  const [image, setImage] = useState("");
  const [tried, setTried] = useState(false);
  const [media, setMedia] = useState(false);
  const error = tried && !name.trim() ? "Enter the hotel's name." : undefined;
  const next = () => {
    if (!name.trim()) { setTried(true); return; }
    onNext({ key: `ls:own:${Date.now().toString(36)}`, name: name.trim(), area: area.trim() || city.trim() || "Added by you", city: city.trim() || near,
      stars: Number(stars) as LStay["stars"], rating: 0, reviews: 0, image: image || undefined, kind: "hotel", custom: true });
  };
  return <SidePanel mode={mode} title="Add your own hotel" onBack={onBack} onClose={onClose}
    footer={<div className="lb-panel-actions ls-foot">
      <Button onClick={onBack}>Back to search</Button>
      <Button variant="primary" onClick={next}>Next</Button>
    </div>}>
    <form className="ls-details" noValidate onSubmit={(event) => { event.preventDefault(); next(); }}>
      <TextField label="Hotel name" required value={name} error={error} maxLength={80} placeholder="e.g. Lakeview Haveli" onValueChange={setName} autoFocus />
      <div className="ls-row">
        <TextField label="Area" optional value={area} maxLength={40} placeholder="e.g. Old City" onValueChange={setArea} />
        <TextField label="City" optional value={city} maxLength={40} placeholder="e.g. Udaipur" onValueChange={setCity} />
      </div>
      <div className="ls-field">
        <span className="lb-label" id="ls-own-stars">Star class</span>
        <SegmentedControl aria-labelledby="ls-own-stars" size="sm" value={stars} onValueChange={setStars}
          options={[{ value: "3", label: "3 star" }, { value: "4", label: "4 star" }, { value: "5", label: "5 star" }]} />
      </div>
      <div className="ls-field">
        <span className="lb-label">Photo <span className="lb-muted-inline">(optional)</span></span>
        <div className="lb-manual-photo-row">
          <span className="lb-manual-thumb">{image ? <img src={image} alt="" /> : <Icon name="image" size="md" />}</span>
          <Button size="sm" leadingIcon="image" onClick={() => setMedia(true)}>{image ? "Change photo" : "Choose a photo"}</Button>
        </div>
      </div>
      {name.trim() && <div className="ls-field"><span className="lb-label">Preview</span>
        <StayCard compact stay={{ key: "preview", name: name.trim(), area: area.trim() || city.trim() || "Area", city: city.trim() || near || "City",
          stars: Number(stars) as LStay["stars"], rating: 0, reviews: 0, image: image || undefined, kind: "hotel", custom: true }} />
        <Tag size="sm" icon="info">Priced on request, like every stay in this version</Tag>
      </div>}
    </form>
    {media && <Modal open title="Choose a photo" description="Upload a photo or choose one from your media."
      onOpenChange={(open) => { if (!open) setMedia(false); }} footer={<Button onClick={() => setMedia(false)}>Close</Button>}>
      <MediaInventory label="Hotel photo" value="" onChange={(src) => { if (src) setImage(src); setMedia(false); }} />
    </Modal>}
  </SidePanel>;
}
