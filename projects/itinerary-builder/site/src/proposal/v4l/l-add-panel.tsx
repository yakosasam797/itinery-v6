/**
 * V4 · L "Add to Day N" side panel: search the library for one kind (place to go, activity, meal, transport, flight)
 * or a hotel, pick one, check its time, add it. "Can't find it? Add it yourself" opens exactly the fields the
 * customer template shows for a plan line — time, name, short description and one photo — with a live preview of
 * how the line and the captioned photo will look.
 */
import { useId, useMemo, useState } from "react";
import { isVariantAL, isVariantO, isVariantR } from "../variant";
import { createFormatters } from "@paryatech/format";
import { Button, EmptyState, Icon, IconButton, Modal, Pagination, SearchField, Skeleton, Tag, TextArea, TextField, TextLink, TimeField } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { MediaInventory } from "../media-inventory";
import { ActivityPriceFields } from "../route-first/activity-price-fields";
import { activityParty, activityPricing, activityPricingDraft, activityQuoteNeedsReview } from "../route-first/activity-pricing";
import { StaffQuoteFields, staffQuoteDraft, staffQuoteIssue, staffQuoteValue } from "../route-first/staff-quote";
import { isInCity, searchHotels, type JHotel } from "../v4j/hotel-directory";
import type { CommercialManualQuote } from "../v4o/commercial";
import { entryFromLibrary, validateEntry, type EntryErrors, type LEntry } from "./l-day-model";
import { isOnDay, library, namesOnDay, searchLibrary, type LKind, type LibraryItem } from "./library";
import { EntryEditor, type EntryEditorMode } from "./l-entry-editor";
import { useDemoSearch } from "./l-search-source";
import "./l-entry-editor.css";

const format = createFormatters();
const money = (value: number) => format.money(value, { minimumFractionDigits: 0 });
const resultsPerPage = 5;

export type PanelKind = LKind | "stay";
export const kindWords: Record<PanelKind, { title: string; one: string; search: string; icon: "map-pin" | "compass" | "utensils" | "car" | "plane" | "bed"; manual: string }> = {
  place: { title: "Add places to go", one: "place", search: "Search places, e.g. Hawa Mahal", icon: "map-pin", manual: "Add a place yourself" },
  activity: { title: "Add an activity", one: "activity", search: "Search tours, tickets and rides", icon: "compass", manual: "Add an activity yourself" },
  meal: { title: "Add a meal", one: "meal", search: "Search restaurants and meals", icon: "utensils", manual: "Add a meal yourself" },
  transport: { title: "Add transport", one: "transfer", search: "Search cars, drives and transfers", icon: "car", manual: "Add transport yourself" },
  flight: { title: "Add a flight", one: "flight", search: "Search routes, e.g. Bengaluru", icon: "plane", manual: "Add a flight yourself" },
  stay: { title: "Add a place to stay", one: "hotel", search: "Search hotels by name or city", icon: "bed", manual: "" },
};

export interface AddPanelProps {
  kind: PanelKind;
  proposal: OperationalProposal;
  dayIndex: number;
  /** Where the day ends; results there come first. */
  near: string;
  hotels: JHotel[];
  mode: EntryEditorMode;
  onAdd: (entry: LEntry, quote?: CommercialManualQuote | null) => void;
  onAddPlaces?: (entries: LEntry[]) => void;
  onPickHotel: (hotel: JHotel) => void;
  onClose: () => void;
  /** V4 · M: a picked library item starts without a time (it lands after the day's timed items) unless staff set one. */
  noLibraryTime?: boolean;
  /** V4 · M "Edit <kind>": start from this item (its fields pre-filled), save in place instead of adding. */
  edit?: { entry: LEntry; title: string };
  /** V4 · M (designer 2026-11-28): "Add manually" bottom-left in the pinned footer, in place of the link under the results. */
  manualFooter?: boolean;
  /** Staff enter one quote for the shared itinerary line. undefined retains the historical editor. */
  staffQuote?: { saved?: CommercialManualQuote; serviceId?: string };
}

export function AddPanel(props: AddPanelProps) {
  const { kind, dayIndex, near } = props;
  const r = isVariantR();
  const [query, setQuery] = useState("");
  const [resultPage, setResultPage] = useState(1);
  const [picked, setPicked] = useState<LibraryItem | null>(null);
  const [pickedPlaces, setPickedPlaces] = useState<LibraryItem[]>([]);
  const [saveError, setSaveError] = useState("");
  const [time, setTime] = useState("");
  const [manual, setManual] = useState(!!props.edit);
  const [libraryEntry, setLibraryEntry] = useState<LEntry>();
  const words = kindWords[kind];
  const dayName = `Day ${dayIndex + 1}`;
  const modal = props.mode === "modal";
  const simpleVisit = isVariantAL() && modal && (kind === "place" || kind === "activity");
  const addPlaces = kind === "place" && !props.edit ? props.onAddPlaces : undefined;
  const description = [dayName, near].filter(Boolean).join(" · ");
  const search = useDemoSearch("places", `${kind}|${query}|${near}`, () => kind === "stay" ? [] : searchLibrary(library, kind, query, near));
  const results = search.state.results ?? [];
  const pageSize = simpleVisit ? 4 : resultsPerPage;
  const pageCount = Math.ceil(results.length / pageSize);
  const page = Math.min(resultPage, Math.max(1, pageCount));
  const resultStart = (page - 1) * pageSize;
  const shownResults = modal ? results.slice(resultStart, resultStart + pageSize) : results;
  const changeResultsPage = (next: number) => { setResultPage(next); setPicked(null); };
  const pending = search.state.status === "loading";
  const day = props.proposal.days[dayIndex];
  const onDay = useMemo(() => day ? namesOnDay(day) : new Set<string>(), [day]);
  const hotels = useMemo(() => kind === "stay" ? searchHotels(props.hotels, query, near) : [], [kind, query, near, props.hotels]);

  const openManual = () => { setLibraryEntry(undefined); setManual(true); };
  if (manual && kind !== "stay") return <ManualForm {...props} initialName={query} libraryEntry={libraryEntry} onBack={() => setManual(false)} />;
  const editing = props.edit;

  const pick = (item: LibraryItem) => {
    if (addPlaces) {
      setPickedPlaces((current) => current.some(({ id }) => id === item.id)
        ? current.filter(({ id }) => id !== item.id) : [...current, item]);
      setSaveError("");
      return;
    }
    if (picked?.id === item.id) { setPicked(null); return; }
    setPicked(item);
    setTime(props.noLibraryTime ? "" : item.time ?? "");
  };
  const add = () => {
    if (addPlaces && pickedPlaces.length > 1) {
      try {
        addPlaces(pickedPlaces.map((item) => ({ ...entryFromLibrary(item), time: props.noLibraryTime ? "" : item.time ?? "" })));
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "Could not add the selected places.");
      }
      return;
    }
    const item = addPlaces ? pickedPlaces[0] : picked;
    if (!item) return;
    const entry = entryFromLibrary(item);
    entry.time = addPlaces ? (props.noLibraryTime ? "" : entry.time) : time;
    if (props.staffQuote || simpleVisit) { setLibraryEntry(entry); setManual(true); }
    else props.onAdd(entry);
  };
  const manualLink = kind !== "stay" && !props.manualFooter && <p className="lb-manual-link">
    <Icon name="pencil" size="sm" /><span>Can’t find it?</span>
    <TextLink onClick={openManual}>{words.manual}</TextLink>
  </p>;

  const addAction = addPlaces ? <Button variant="primary" disabled={!pickedPlaces.length} onClick={add}>
    {pickedPlaces.length > 1 ? `Add ${pickedPlaces.length} places` : "Continue"}</Button>
    : props.staffQuote || simpleVisit ? <Button variant="primary" disabled={!picked} onClick={add}>Continue</Button>
    : editing ? <Button variant="primary" leadingIcon={modal ? undefined : "check"} disabled={!picked} onClick={add}>Save changes</Button>
    : <Button variant="primary" leadingIcon={modal ? undefined : "plus"} disabled={!picked} onClick={add}>Add to {dayName}</Button>;
  const manualAction = <Button variant="ghost" leadingIcon="pencil" onClick={openManual}>Add manually</Button>;
  const footer = kind === "stay" ? undefined : modal ? <>
    <span className="journey-visit-alternate">{manualAction}</span>
    <Button onClick={props.onClose}>Cancel</Button>
    {addAction}
  </> : <div className="lb-panel-actions">
    {props.manualFooter ? manualAction
      : <span className="lb-panel-picked" aria-live="polite">{picked && <><strong>{picked.name}</strong>{time && ` · ${time}`}</>}</span>}
    {addAction}
  </div>;

  return <EntryEditor mode={props.mode} title={editing ? editing.title : addPlaces ? "Add places" : modal && kind === "place" ? "Add a place" : words.title}
    description={description} onClose={props.onClose} onBack={editing ? openManual : undefined} footer={footer}>
    <div className={modal ? "journey-visit-search" : "lb-search"}>
      <SearchField value={query} onValueChange={(value) => { setQuery(value); setPicked(null); setResultPage(1); }}
        placeholder={words.search} shortcut="" autoFocus icon="search" />
      {addPlaces && <div className="journey-visit-selection">
        <span role="status">{pickedPlaces.length ? `${pickedPlaces.length} selected` : "Select one or more places."}</span>
        {pickedPlaces.length > 0 && <Button type="button" variant="tertiary" size="sm"
          onClick={() => { setPickedPlaces([]); setSaveError(""); }}>Clear selection</Button>}
      </div>}
      {saveError && <p className="lb-error" role="alert">{saveError}</p>}
    </div>
    {kind === "stay" ? hotels.length === 0
      ? <EmptyState variant="no-results" size="sm" title={`No hotel called “${query}”`} description="Check the spelling, or add the hotel in Vendors first." />
      : <ul className="lb-results" aria-label="Hotels">
        {hotels.slice(0, 30).map((hotel) => <li key={hotel.key}>
          <button type="button" className="lb-result" onClick={() => props.onPickHotel(hotel)} aria-label={`Pick ${hotel.name}, ${hotel.city}`}>
            <span className="lb-result-media lb-result-icon"><Icon name="bed" size="md" /></span>
            <span className="lb-result-text">
              <strong>{hotel.name}</strong>
              <span className="lb-result-place"><Icon name="map-pin" size="xs" />{[hotel.city, hotel.category].filter(Boolean).join(" · ")}{isInCity(hotel, near) ? " · this day’s city" : ""}</span>
            </span>
            {!r && (hotel.card ? <Tag size="sm" icon="receipt">Rate card</Tag> : <Tag size="sm">No rate card</Tag>)}
          </button>
        </li>)}
      </ul>
    : search.state.status === "error"
      ? <div className="lb-empty-results">
        <EmptyState variant="error" size="sm" title="The library didn’t load"
          description={`Check your connection and try again. Nothing on ${dayName} has changed.`}
          action={<Button variant="secondary" leadingIcon="rotate-ccw" onClick={search.retry}>Try again</Button>}
          secondaryAction={<Button variant="ghost" leadingIcon="pencil" onClick={openManual}>{words.manual}</Button>} />
      </div>
    : pending && !search.state.results
      ? <ResultSkeleton label={`Searching ${words.one === "place" ? "places" : "the library"}`} />
    : results.length === 0
      ? <div className="lb-empty-results">
        <EmptyState variant="no-results" size="sm" title={query ? `Nothing called “${query}” yet` : `No ${words.one} in the library yet`}
          action={addPlaces ? query && <Button variant="secondary" onClick={() => {
            setQuery(""); setResultPage(1);
          }}>Show all places</Button> : <Button variant="secondary" leadingIcon="pencil" onClick={openManual}>{words.manual}</Button>} />
      </div>
      : <>
        <ul className="lb-results" aria-label="Results" aria-busy={pending || undefined}
          data-pending={pending || undefined} data-multiple={addPlaces ? "" : undefined}>
          {shownResults.map((item) => {
            const selected = addPlaces ? pickedPlaces.some(({ id }) => id === item.id) : picked?.id === item.id;
            const added = isOnDay(onDay, item);
            return <li key={item.id}>
              <button type="button" className="lb-result" aria-pressed={added ? undefined : selected} aria-disabled={added || undefined} data-added={added || undefined}
                aria-label={added ? `${item.name}, already on ${dayName}` : undefined} onClick={() => { if (!added) pick(item); }}>
                <span className="lb-result-media">{item.image ? <img src={item.image} alt="" loading="lazy" /> : <Icon name={words.icon} size="md" />}</span>
                <span className="lb-result-text">
                  <strong>{item.name}</strong>
                  <span className="lb-result-place"><Icon name="map-pin" size="xs" />{item.location}, {item.region}</span>
                  <span className="lb-result-sub">{item.subtext}</span>
                </span>
                <span className="lb-result-end">
                  {!r && item.price ? <span className="lb-price" title="Staff only">{money(item.price)}</span> : null}
                  {added ? <Tag size="sm" icon="check">Added</Tag>
                    : <span className="lb-check" aria-hidden="true">{selected ? <Icon name="check" size="sm" /> : null}</span>}
                </span>
              </button>
              {selected && !props.staffQuote && !simpleVisit && <div className="lb-result-time">
                <TimeField label="Time" optional value={time} onValueChange={setTime} />
              </div>}
            </li>;
          })}
        </ul>
        {modal && pageCount > 1 && <div className="journey-visit-pagination">
          <Pagination className="journey-visit-page-numbers" aria-label="Library results pages"
            page={page} pageCount={pageCount} onPageChange={changeResultsPage} />
          <nav className="journey-visit-page-steps" aria-label="Library results pages">
            <IconButton icon="chevron-left" label="Previous page" size="sm" disabled={page === 1} onClick={() => changeResultsPage(page - 1)} />
            <span role="status">Page {format.number(page)} of {format.number(pageCount)}</span>
            <IconButton icon="chevron-right" label="Next page" size="sm" disabled={page === pageCount} onClick={() => changeResultsPage(page + 1)} />
          </nav>
        </div>}
        {manualLink}
      </>}
  </EntryEditor>;
}

/** Loading: rows shaped like the results they stand in for (photo, name, place, line), announced once. */
export function ResultSkeleton({ label, rows = 4, shape = "row" }: { label: string; rows?: number; shape?: "row" | "card" }) {
  return <div className="lb-skeleton" data-shape={shape} role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, n) => <div key={n} className="lb-skeleton-item" aria-hidden="true">
      <span className="lb-skeleton-photo"><Skeleton width="100%" height="100%" radius="md" /></span>
      <div className="lb-skeleton-text">
        <Skeleton width={`${62 - n * 7}%`} height={14} radius="sm" />
        <Skeleton width="38%" height={10} radius="sm" />
        <Skeleton width={`${80 - n * 5}%`} height={10} radius="sm" />
      </div>
    </div>)}
  </div>;
}

/** Manual add: the customer template's fields, with a preview of the plan line and the captioned photo. */
function ManualForm(props: AddPanelProps & { initialName: string; libraryEntry?: LEntry; onBack: () => void }) {
  const words = kindWords[props.kind];
  const formId = useId();
  const modal = props.mode === "modal";
  const simpleVisit = isVariantAL() && modal && (props.kind === "place" || props.kind === "activity");
  const bandPricing = simpleVisit && props.kind === "activity" && Boolean(props.staffQuote);
  const party = bandPricing ? activityParty(props.proposal, props.staffQuote?.serviceId) : undefined;
  const savedQuote = props.libraryEntry ? undefined : props.staffQuote?.saved;
  const review = Boolean(party && activityQuoteNeedsReview(savedQuote, party));
  const [entry, setEntry] = useState<LEntry>(props.libraryEntry ?? props.edit?.entry
    ?? { kind: props.kind as LEntry["kind"], time: "", name: props.initialName, subtext: "", image: "" });
  const [quote, setQuote] = useState(() => {
    const draft = staffQuoteDraft(savedQuote, entry.vendor);
    return review ? { ...draft, amountInINR: null } : draft;
  });
  const [pricing, setPricing] = useState(() => activityPricingDraft(savedQuote));
  const [quoteError, setQuoteError] = useState<string>();
  const [tried, setTried] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const errors: EntryErrors = tried ? validateEntry(entry) : {};
  const patch = (value: Partial<LEntry>) => setEntry((current) => ({ ...current, ...value }));
  const dayName = `Day ${props.dayIndex + 1}`;
  const submit = () => {
    if (Object.keys(validateEntry(entry)).length) {
      setTried(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".lb-manual [aria-invalid='true']")?.focus());
      return;
    }
    const calculated = party && activityPricing(pricing, party);
    const amount = calculated ? calculated.amount : quote.amount;
    const issue = calculated?.issue ?? (props.staffQuote ? staffQuoteIssue(quote, amount) : undefined);
    if (issue) { setQuoteError(issue); return; }
    try {
      const saved = props.staffQuote ? staffQuoteValue(quote, amount) : undefined;
      props.onAdd({ ...entry, image: entry.image?.trim() || undefined },
        saved && calculated?.perTraveller ? { ...saved, perTraveller: calculated.perTraveller } : saved);
    } catch (error) {
      setQuoteError(error instanceof Error ? error.message : "Could not save the supplier cost.");
    }
  };
  const photo = entry.image?.trim();
  const editing = props.edit;
  const quoteFields = props.staffQuote && <StaffQuoteFields draft={quote} error={quoteError} collapsible={modal && !simpleVisit}
    simple={simpleVisit} hideAmount={bandPricing}
    pricing={party && <ActivityPriceFields value={pricing} party={party} review={review} currency={/^[A-Z]{3}$/.test(quote.currency) ? quote.currency : "INR"}
      onChange={(value) => {
        setPricing(value);
        setQuote((current) => current.amountInINR === null ? current : { ...current, amountInINR: null });
        setQuoteError(undefined);
      }} />}
    onChange={(value) => { setQuote(value); setQuoteError(undefined); }} />;
  const saveError = !props.staffQuote && quoteError ? <p className="lb-error" role="alert">{quoteError}</p> : null;
  const actions = <>
    <Button onClick={editing ? props.onClose : props.onBack}>{editing ? "Cancel" : "Back to search"}</Button>
    <Button variant="primary" leadingIcon={modal ? undefined : editing ? "check" : "plus"}
      type={modal ? "submit" : "button"} form={modal ? formId : undefined} onClick={modal ? undefined : submit}>
      {editing ? "Save changes" : `Add to ${dayName}`}
    </Button>
  </>;
  const nameField = <TextField label="Name" required value={entry.name} error={errors.name}
    placeholder={props.kind === "meal" ? "e.g. Lunch at the City Palace" : props.kind === "place" ? "e.g. Hawa Mahal" : "e.g. Sunset boat ride"}
    maxLength={80} onValueChange={(name) => patch({ name })} />;
  const timeField = <TimeField label="Time" optional value={entry.time} error={errors.time} onValueChange={(time) => patch({ time })} />;
  const preview = <div className="lb-preview-card">
    {photo && <figure className="lb-preview-photo"><img src={photo} alt="" /><figcaption>{entry.name.trim() || "Name"}</figcaption></figure>}
    <p className="lb-preview-line"><span className="lb-preview-time">{entry.time || "—"}</span>
      <span><strong>{entry.name.trim() || "Name"}</strong>{entry.subtext.trim() && <small>{entry.subtext.trim()}</small>}</span></p>
  </div>;

  return <EntryEditor mode={props.mode} title={editing ? editing.title : props.libraryEntry || simpleVisit ? `Add ${words.one}` : words.manual}
    description={[dayName, props.near].filter(Boolean).join(" · ")} onBack={editing ? undefined : props.onBack} onClose={props.onClose}
    footer={modal ? actions : <div className="lb-panel-actions">{actions}</div>}>
    {editing && <p className="lb-manual-link mb-edit-swap">
      <Icon name="search" size="sm" /><span>Different {words.one}?</span>
      <TextLink onClick={props.onBack}>Choose another from the library</TextLink>
    </p>}
    <form id={modal ? formId : undefined} className="lb-manual" data-simple-visit={simpleVisit || undefined}
      noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <div className={modal ? "journey-visit-fields" : "lb-manual-row"}>
        {modal ? <>{nameField}{timeField}</> : <>{timeField}{nameField}</>}
      </div>
      {props.kind === "transport" && isVariantO() && <TextField label="Vehicle type" optional maxLength={40}
        value={entry.vehicleType ?? ""} placeholder="e.g. Innova Crysta"
        onValueChange={(vehicleType) => patch({ vehicleType })} />}
      <TextArea label="Short description" optional rows={2} value={entry.subtext} error={errors.subtext} maxLength={160}
        placeholder={simpleVisit ? "What will travellers do or see?" : "One line under the name, e.g. “See the Palace of Winds from the street.”"}
        onValueChange={(subtext) => patch({ subtext })} />
      {!modal && quoteFields}
      <div className="lb-manual-photo">
        <span className="lb-label">Photo <span className="lb-muted-inline">(optional)</span></span>
        <div className="lb-manual-photo-row">
          <span className="lb-manual-thumb">{photo && !errors.image ? <img src={photo} alt="" /> : <Icon name="image" size="md" />}</span>
          <div className="lb-manual-photo-actions">
            <Button size="sm" leadingIcon="image" onClick={() => setMediaOpen(true)}>{photo ? "Change photo" : "Choose a photo"}</Button>
            {photo && <Button size="sm" variant="ghost" onClick={() => patch({ image: "" })}>Remove</Button>}
          </div>
        </div>
        {errors.image && <p className="lb-error">{errors.image}</p>}
      </div>
      {modal && quoteFields}
      {saveError}
      {!simpleVisit && (modal ? <details className="journey-visit-preview">
        <summary>Customer preview</summary>
        {preview}
      </details> : <section className="lb-preview" aria-label="How the customer sees it">
        <span className="lb-label">How the customer sees it</span>
        {preview}
      </section>)}
    </form>
    {mediaOpen && <Modal open title="Choose a photo" description="Upload a photo or choose one from your media."
      onOpenChange={(open) => { if (!open) setMediaOpen(false); }} footer={<Button onClick={() => setMediaOpen(false)}>Close</Button>}>
      <MediaInventory label="Place photo" value="" onChange={(src) => { if (src) patch({ image: src }); setMediaOpen(false); }} />
    </Modal>}
  </EntryEditor>;
}
