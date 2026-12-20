import { useRef, useState, type FormEvent } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, Checkbox, DateField, FormFooter, IconButton, Menu, Modal, QuantityField } from "@paryatech/ui";
import { LocationField } from "../../../../../../apps/lab/src/topics/itinerary-builder/parts/LocationField";
import { addDays, daysBetween, isCivilDate } from "../../supply/dates";
import type { OperationalProposal } from "../l-types";
import { lRegions } from "../v4l/regions";
import { routeFor } from "../proposal-route-model";
import { SidePanel } from "../v4l/l-side-panel.gap";
import { isVariantAL, isVariantAM } from "../variant";
import type { RouteSetupDraft } from "./handoff";
import { saveRouteSetup } from "./model";
import type { JBuilderProps } from "../v4j/j-builder";

const format = createFormatters();
const stopsLimit = 20;
const nightsLimit = 59;
const extraCities = ["Thekkady", "Alappuzha", "Kovalam", "Kannur", "Thiruvananthapuram", "Delhi", "Mumbai", "Bengaluru"];
const endpoints = ["Kochi Airport", "Thiruvananthapuram Airport", "Jaipur Airport", "Goa Airport"];
const areas = [...new Set(lRegions.map(({ area }) => area))].map((name) => ({ id: name, name, kind: "region" }));
const places = [
  ...areas,
  ...lRegions.map(({ name, area }) => ({ id: name, name, kind: "city", parentId: area })),
  ...extraCities.map((name) => ({ id: name, name, kind: "city", parentId: extraCities.indexOf(name) < 5 ? "Kerala" : undefined })),
  ...endpoints.map((name) => ({ id: name, name, kind: "area" })),
];
const placesById = new Map(places.map((place) => [place.id, place]));
const placesWithAirports = [...places,
  ...["Jodhpur Airport", "Udaipur Airport"].map((name) => ({ id: name, name, kind: "area" })),
];
const placesWithAirportsById = new Map(placesWithAirports.map((place) => [place.id, place]));
const editingKey = (id: string) => isVariantAM() ? `parya.route-first.dual-view.stops.${id}` : `parya.route-first.stops.${id}`;
const nightCount = (value: number) => `${value} ${value === 1 ? "night" : "nights"}`;
type RouteDetailStep = "dates" | "locations";

function initialRoute(proposal: OperationalProposal): RouteSetupDraft {
  if (proposal.routeSetup) return proposal.routeSetup;
  const route = proposal.requestedRoute ?? proposal.route ?? (proposal.days.length ? routeFor(proposal) : undefined);
  const sameDay = proposal.days.length < 2;
  return { startDate: proposal.start, endDate: addDays(proposal.start, Math.max(0, proposal.days.length - 1)),
    pickup: route?.startCity ?? "", dropOff: route?.endCity ?? "",
    sameDropOff: route?.startCity === route?.endCity,
    stops: sameDay && route?.stops.length === 1 && route.stops[0].city === route.endCity ? [] : route?.stops ?? [] };
}

export function RouteSetup({ proposal, disabled, onPatch, onClose, manualDays, panelMode, modal }: {
  proposal: OperationalProposal;
  disabled: boolean;
  onPatch: JBuilderProps["onPatch"];
  onClose: () => void;
  manualDays?: boolean;
  panelMode?: "panel" | "inline";
  modal?: boolean;
}) {
  const sectionLayout = isVariantAL();
  const pickupPlaces = sectionLayout ? placesWithAirports : places;
  const pickupPlacesById = sectionLayout ? placesWithAirportsById : placesById;
  const [draft, setDraft] = useState(() => {
    try {
      const editing = sessionStorage.getItem(editingKey(proposal.id));
      if (editing) return JSON.parse(editing) as RouteSetupDraft;
    } catch { /* Keep the saved route available if session storage cannot be read. */ }
    return initialRoute(proposal);
  });
  const [editingDates, setEditingDates] = useState(false);
  const [detailStep, setDetailStep] = useState<RouteDetailStep>();
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const fields = useRef<HTMLFieldSetElement>(null);
  const initial = Boolean(proposal.routeSetup) || proposal.days.length === 0;
  const nights = isCivilDate(draft.startDate) && isCivilDate(draft.endDate) ? daysBetween(draft.startDate, draft.endDate) : -1;
  const total = draft.stops.reduce((sum, stop) => sum + stop.nights, 0);
  const remaining = nights - total;
  const dateError = nights < 0 ? "Enter an end date on or after the start date."
    : nights > nightsLimit ? "Choose a trip of up to 59 nights." : undefined;
  const nightsError = !dateError && remaining !== 0 ? `Your trip is ${nightCount(nights)}. Your stops add up to ${nightCount(total)}.` : undefined;
  const nightStatus = dateError ? "Check the trip dates to plan nights."
    : remaining > 0 ? `${nightCount(remaining)} left to assign`
    : remaining < 0 ? `${nightCount(-remaining)} over the trip total`
    : nights === 0 ? "Same-day trip · 0 nights" : `All ${nightCount(nights)} assigned`;
  const nameError = (value: string, field: string) => !value.trim() ? `Enter ${field}.`
    : value.trim().length > 160 ? "Use 160 characters or fewer." : undefined;
  const stopError = (stop: RouteSetupDraft["stops"][number]) => nameError(stop.city, "a stop city");
  const amountError = ({ nights }: RouteSetupDraft["stops"][number]) =>
    !Number.isInteger(nights) || nights < 0 || nights > nightsLimit ? "Enter 0 to 59 nights." : undefined;
  const pickupError = nameError(draft.pickup, "the pickup location");
  const dropOffError = !draft.sameDropOff ? nameError(draft.dropOff, "the drop-off location") : undefined;
  const showDateFields = modal ? detailStep === "dates" : editingDates;
  const showLocationFields = !modal || detailStep === "locations";
  const update = (patch: Partial<RouteSetupDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    try { sessionStorage.setItem(editingKey(proposal.id), JSON.stringify(next)); }
    catch { /* The form remains editable and can still be saved to the record. */ }
    setError("");
    setStatus("");
  };
  const updateStop = (id: string, patch: Partial<RouteSetupDraft["stops"][number]>) =>
    update({ stops: draft.stops.map((stop) => stop.id === id ? { ...stop, ...patch } : stop) });

  const stopNode = (id: string) => fields.current?.querySelector<HTMLElement>(`[data-stop-id="${CSS.escape(id)}"]`);
  const addStop = () => {
    const id = crypto.randomUUID();
    update({ stops: [...draft.stops, { id, city: "", nights: remaining > 0 && !dateError ? 1 : 0 }] });
    requestAnimationFrame(() => stopNode(id)?.querySelector<HTMLInputElement>('[role="combobox"]')?.focus());
  };
  const move = (index: number, direction: -1 | 1) => {
    const stops = [...draft.stops];
    const id = stops[index].id;
    const next = index + direction;
    [stops[index], stops[next]] = [stops[next], stops[index]];
    update({ stops });
    requestAnimationFrame(() => {
      const row = stopNode(id);
      const button = row?.querySelector<HTMLButtonElement>(`[data-move="${direction}"]:not(:disabled)`)
        ?? row?.querySelector<HTMLButtonElement>("[data-stop-menu]")
        ?? row?.querySelector<HTMLButtonElement>("[data-move]:not(:disabled)");
      button?.focus();
    });
  };
  const remove = (index: number) => {
    const stops = draft.stops.filter((_, position) => position !== index);
    update({ stops });
    requestAnimationFrame(() => {
      const next = stops[index] ?? stops.at(-1);
      const field = next ? stopNode(next.id)?.querySelector<HTMLInputElement>('[role="combobox"]') : undefined;
      (field ?? fields.current?.querySelector<HTMLButtonElement>("[data-add-stop]"))?.focus();
    });
  };
  const clearEditing = () => {
    try { sessionStorage.removeItem(editingKey(proposal.id)); }
    catch { /* The saved proposal remains the source of truth. */ }
  };

  const revealDetails = (step: RouteDetailStep) => {
    setDetailStep(step);
    requestAnimationFrame(() => fields.current?.querySelector<HTMLElement>('input:not([aria-hidden="true"])')?.focus());
  };
  const returnToRoute = () => {
    const trigger = detailStep;
    setDetailStep(undefined);
    requestAnimationFrame(() => fields.current?.querySelector<HTMLElement>(`[data-route-detail="${trigger}"]`)?.focus());
  };

  function save(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    if (detailStep) {
      returnToRoute();
      return;
    }
    setSubmitted(true);
    if (dateError) {
      if (modal) revealDetails("dates");
      else setEditingDates(true);
    } else if (modal && (pickupError || dropOffError)) revealDetails("locations");
    if (dateError || nightsError || pickupError || dropOffError || draft.stops.some((stop) => stopError(stop) || amountError(stop))) {
      requestAnimationFrame(() => fields.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-route-error]')?.focus());
      return;
    }
    try {
      onPatch(saveRouteSetup(proposal, draft, { manualDays }), "Saved route and dates", false);
      clearEditing();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save the route. Try again.");
    }
  }

  const cancel = () => { clearEditing(); onClose(); };
  const formId = panelMode ? "journey-route-editor" : undefined;
  const title = initial ? "Set up route" : "Edit route";
  const compact = modal || panelMode || sectionLayout;
  const actions = <>
    {initial ? <Button type="button" disabled={disabled} onClick={() => {
      onPatch({ routeSetup: draft }, "Saved route draft", false);
      clearEditing();
      setStatus("Route draft saved.");
    }}>Finish later</Button> : <Button type="button" onClick={cancel}>Cancel</Button>}
    <Button disabled={disabled} variant="primary" type="submit" form={formId}>Save route</Button>
  </>;
  const message = error ? <span className="route-first-error" role="alert">{error}</span> : status && <span role="status">{status}</span>;
  const addStopButton = <Button size="sm" type="button" leadingIcon="plus" disabled={draft.stops.length >= stopsLimit} data-add-stop
    onClick={addStop}>Add stop</Button>;
  const dropOffField = !draft.sameDropOff && <LocationField label="Drop-off location"
    placeholder={sectionLayout ? "e.g. Udaipur Airport" : "Enter a drop-off location"} value={draft.dropOff} inDialog={modal}
    error={submitted ? dropOffError : undefined} places={pickupPlaces} placesById={pickupPlacesById} onValueChange={(dropOff) => update({ dropOff })} />;
  const routeFields = <fieldset ref={fields} disabled={disabled}>
      {(!detailStep || detailStep === "dates") && <section className="route-first-editor-section route-first-editor-dates" data-editing-dates={showDateFields || undefined}>
        {!detailStep && <h3>Trip dates</h3>}
        <div className="route-first-date-summary">
          {showDateFields ? <>
            <DateField label="Start date" value={draft.startDate} displayFormat="numeric" required onValueChange={(startDate) => update({ startDate })} />
            <DateField label="End date" value={draft.endDate} displayFormat="numeric" required min={draft.startDate || undefined}
              error={submitted ? dateError : undefined} onValueChange={(endDate) => update({ endDate })} />
          </> : <>
            <span>{format.dateRange(draft.startDate, draft.endDate)}</span>
            <Button variant="tertiary" type="button" size="sm" leadingIcon="pencil" data-route-detail="dates"
              onClick={() => modal ? revealDetails("dates") : setEditingDates(true)}>Edit trip dates</Button>
          </>}
        </div>
      </section>}
      {!detailStep && <section className="route-first-editor-section route-first-editor-places">
        <div className="route-first-editor-progress">
          <h3>Stops and nights</h3>
          {!sectionLayout && (!panelMode || nightsError && !submitted) &&
            <span role="status" data-over={remaining < 0 && !dateError || undefined}>{nightStatus}</span>}
        </div>
        {!sectionLayout && !panelMode && <p className="route-first-stop-hint">Use 0 nights for a day stop.</p>}
        <div className="route-first-editor-stops">
          {draft.stops.length > 0 && <>
            <div className="route-first-stop-columns" aria-hidden="true"><span>{modal ? "Stop city" : "City"}</span><span>Nights</span></div>
            <ol className="route-first-stop-list" aria-label="Route stops" role="list">
              {draft.stops.map((stop, index) => <li key={stop.id}>
                <div className="route-first-editor-stop" data-stop-id={stop.id} role="group" aria-label={`Stop ${index + 1}`}>
                  <span className="route-first-stop-order" aria-hidden="true">{index + 1}</span>
                  <div className="route-first-stop-city">
                    <LocationField label="Stop city" placeholder="Enter a city" value={stop.city} citiesOnly inDialog={modal} places={places} placesById={placesById}
                      labelContent={<span className="route-first-stop-label">Stop city</span>}
                      error={submitted ? stopError(stop) : undefined} onValueChange={(city) => updateStop(stop.id, { city })} />
                  </div>
                  <div className="route-first-stop-nights">
                    <QuantityField label={<span className="route-first-stop-label">Nights</span>} min={0} max={nightsLimit} required value={stop.nights} unit={{ one: "night", other: "nights" }}
                      error={submitted ? amountError(stop) : undefined} onValueChange={(value) => updateStop(stop.id, { nights: value })} />
                    {stop.nights === 0 && !modal && !sectionLayout && <span className="route-first-day-stop">Day stop</span>}
                  </div>
                  <div className="route-first-stop-actions">{compact ? <Menu
                    trigger={<IconButton icon="more-horizontal" label={`Actions for stop ${index + 1}`} size={modal ? "xs" : "sm"} variant="ghost" data-stop-menu="" />}
                    items={[
                      { id: "up", label: "Move up", icon: "arrow-up", disabled: index === 0, onSelect: () => move(index, -1) },
                      { id: "down", label: "Move down", icon: "arrow-down", disabled: index === draft.stops.length - 1, onSelect: () => move(index, 1) },
                      { id: "remove", label: "Remove stop", icon: "trash", destructive: true, onSelect: () => remove(index) },
                    ]} /> : <>
                    <IconButton type="button" icon="arrow-up" label={`Move up, stop ${index + 1}`} size="sm" variant="ghost" data-move="-1"
                      disabled={index === 0} onClick={() => move(index, -1)} />
                    <IconButton type="button" icon="arrow-down" label={`Move down, stop ${index + 1}`} size="sm" variant="ghost" data-move="1"
                      disabled={index === draft.stops.length - 1} onClick={() => move(index, 1)} />
                    <IconButton type="button" icon="trash" label={`Remove stop ${index + 1}`} size="sm" variant="ghost" onClick={() => remove(index)} />
                  </>}</div>
                </div>
              </li>)}
            </ol>
          </>}
          {sectionLayout ? <div className="route-first-stop-footer">
            {addStopButton}
            <span role="status" data-over={remaining < 0 && !dateError || undefined}>
              {!dateError && nightsError && !submitted ? nightStatus : ""}
            </span>
          </div> : addStopButton}
          {submitted && nightsError && <p role="alert" className="route-first-error" tabIndex={-1} data-route-error>{nightsError}</p>}
        </div>
      </section>}
      {(!detailStep || detailStep === "locations") && <section className="route-first-editor-section route-first-editor-locations" data-editing-locations={showLocationFields || undefined}>
        {!detailStep && <h3>Pickup and drop-off</h3>}
        {!showLocationFields ? <div className="route-first-endpoint-summary">
          <span>{draft.pickup}{!draft.sameDropOff && ` → ${draft.dropOff}`}</span>
          <Button type="button" size="sm" variant="tertiary" leadingIcon="pencil" data-route-detail="locations"
            onClick={() => revealDetails("locations")}>Edit locations</Button>
        </div> : <div className="route-first-endpoints">
          <LocationField label="Pickup location" placeholder={sectionLayout ? "e.g. Jaipur Airport" : "Enter a pickup location"} value={draft.pickup} inDialog={modal}
            places={pickupPlaces} placesById={pickupPlacesById}
            error={submitted ? pickupError : undefined} onValueChange={(pickup) => update({ pickup })} />
          {sectionLayout && dropOffField}
          <Checkbox className={sectionLayout ? "route-first-same-endpoint" : undefined}
            label="Same as pickup" checked={draft.sameDropOff} disabled={disabled}
            onCheckedChange={(sameDropOff) => update({ sameDropOff })} />
          {!sectionLayout && dropOffField}
        </div>}
      </section>}
    </fieldset>;
  if (modal) return <Modal open title={detailStep === "dates" ? "Edit trip dates" : detailStep === "locations" ? "Edit pickup and drop-off" : title}
    description={detailStep ? "Changes are applied when you save the route." : "Match stop nights to trip nights."}
    onMouseDownCapture={(event) => {
      // Closing inline suggestions on blur can move a centered dialog before the button receives its click.
      if (event.target instanceof Element && event.target.closest("button")
        && fields.current?.querySelector('input[data-pt-owns-escape="true"]:focus')) event.preventDefault();
    }}
    size={detailStep ? "sm" : "md"} onOpenChange={(open) => {
      if (open) return;
      if (detailStep) returnToRoute();
      else cancel();
    }} onSubmit={save}
    footer={detailStep ? <Button type="submit" variant="primary">Done</Button>
      : <>{message && <div className="route-first-modal-feedback">{message}</div>}{actions}</>}>
    <div className="route-first-editor" data-panel="modal" data-route-step={detailStep}>{routeFields}</div>
  </Modal>;

  const editor = <form className="route-first-editor" data-section-layout={sectionLayout || undefined} data-panel={panelMode || undefined} id={formId} onSubmit={save} noValidate aria-label={title}>
    {!panelMode && <header className="route-first-editor-head">
      <h2 tabIndex={-1}>{title}</h2>
      {initial && !sectionLayout && <p>Set the stops and nights to build your itinerary.</p>}
    </header>}
    {routeFields}
    {!panelMode && (sectionLayout ? <FormFooter start={message}>{actions}</FormFooter> : <div className="route-first-editor-footer">
      <FormFooter sticky={false} start={message}>{actions}</FormFooter>
    </div>)}
  </form>;
  return panelMode ? <SidePanel title="Edit route" mode={panelMode} onClose={cancel}
    footer={<FormFooter sticky={false} start={message}>{actions}</FormFooter>}>
    {editor}
  </SidePanel> : editor;
}
