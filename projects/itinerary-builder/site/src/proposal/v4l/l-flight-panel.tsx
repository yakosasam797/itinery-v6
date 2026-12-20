/**
 * V4 · L "Add a flight" (designer feedback 2026-11-27, round 3): flights live with transport, and a flight is typed,
 * not searched: From, To, the day and the time, an optional airline and flight number, and Booked? Yes / No as for
 * stays (staff only; a confirmation number when booked).
 */
import { useId, useState } from "react";
import { Button, ChoiceChips, SelectField, TextField, TimeField } from "@paryatech/ui";
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { dayDateLabel } from "../v4-itinerary";
import { isVariantQ, isVariantR } from "../variant";
import type { LBooking } from "./l-proposal";
import { EntryEditor, type EntryEditorMode } from "./l-entry-editor";

export interface FlightChoice {
  dayId: string;
  from: string;
  to: string;
  departs: string;
  arrives: string;
  flight: string;
  booking: LBooking;
}

const samePlace = (from: string, to: string) => from.trim().toLowerCase() === to.trim().toLowerCase();

export function newFlightChoice(p: OperationalProposal, dayId: string, near: string): FlightChoice {
  const index = p.days.findIndex(({ id }) => id === dayId);
  const departure = index === 0 ? p.route?.startCity ?? "" : p.days[index - 1]?.location ?? "";
  return {
    dayId, from: isVariantQ() && samePlace(departure, near) ? "" : departure, to: near,
    departs: "", arrives: "", flight: "", booking: { booked: false },
  };
}

export function flightPlaceErrors(form: FlightChoice) {
  return {
    from: form.from.trim() ? undefined : "Enter where the flight leaves from.",
    to: !form.to.trim() ? "Enter where it lands."
      : isVariantQ() && samePlace(form.from, form.to) ? "Enter a different arrival airport or city." : undefined,
  };
}

export function FlightPanel({ proposal: p, dayId, near, mode, onAdd, onClose, initial }: {
  proposal: OperationalProposal; dayId: string; near: string; mode: EntryEditorMode;
  onAdd: (choice: FlightChoice) => void; onClose: () => void;
  /** V4 · M "Edit flight": the flight as it is; the panel saves changes instead of adding. */
  initial?: FlightChoice;
}) {
  const [form, setForm] = useState(() => initial ?? newFlightChoice(p, dayId, near));
  const [tried, setTried] = useState(false);
  const formId = useId();
  const errors = flightPlaceErrors(form);
  const submit = () => {
    if (errors.from || errors.to) { setTried(true); return; }
    onAdd(form);
  };
  const modal = mode === "modal";
  const actions = <>
    {initial || modal ? <Button onClick={onClose}>Cancel</Button>
      : <Button variant="ghost" onClick={() => { setForm(newFlightChoice(p, dayId, near)); setTried(false); }}>Clear</Button>}
    <Button variant="primary" leadingIcon={initial && !modal ? "check" : undefined}
      type={modal ? "submit" : "button"} form={modal ? formId : undefined} onClick={modal ? undefined : submit}>
      {initial ? "Save changes" : "Add to itinerary"}
    </Button>
  </>;
  return <EntryEditor mode={mode} title={initial ? "Edit flight" : "Add a flight"} description="Enter times local to each airport."
    onClose={onClose} footer={modal ? actions : <div className="lb-panel-actions ls-foot">{actions}</div>}>
    <form id={modal ? formId : undefined} className="ls-details" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <FlightFields proposal={p} form={form} onChange={setForm} errors={tried ? errors : undefined} autoFocus />
    </form>
  </EntryEditor>;
}

export function FlightFields({ proposal: p, form, onChange, errors, autoFocus }: {
  proposal: OperationalProposal;
  form: FlightChoice;
  onChange: (form: FlightChoice) => void;
  errors?: ReturnType<typeof flightPlaceErrors>;
  autoFocus?: boolean;
}) {
  const patch = (value: Partial<FlightChoice>) => onChange({ ...form, ...value });
  return <>
    <div className="ls-row ls-row-even">
      <TextField label="From" value={form.from} error={errors?.from} placeholder="e.g. Bengaluru" leadingIcon="plane-takeoff" maxLength={60}
        onValueChange={(from) => patch({ from })} autoFocus={autoFocus} />
      <TextField label="To" value={form.to} error={errors?.to} placeholder="e.g. Jaipur" leadingIcon="map-pin" maxLength={60}
        onValueChange={(to) => patch({ to })} />
    </div>
    <SelectField label="Date" value={form.dayId} onValueChange={(value) => patch({ dayId: value })}
      options={p.days.map((d, n) => ({ value: d.id, label: `Day ${n + 1} · ${dayDateLabel(dateAt(p.start, n) ?? "", " ")}` }))} />
    <div className="ls-row ls-row-even">
      <TimeField label="Departs" optional value={form.departs} onValueChange={(departs) => patch({ departs })} />
      <TimeField label="Lands" optional value={form.arrives} onValueChange={(arrives) => patch({ arrives })} />
    </div>
    <TextField label="Airline and flight no." optional value={form.flight} placeholder="e.g. IndiGo 6E 2131" maxLength={40}
      onValueChange={(flight) => patch({ flight })} />
    {!isVariantR() && <div className="ls-field">
      <span className="lb-label" id="lf-booked">Booked? <span className="lb-muted-inline">(staff only)</span></span>
      <ChoiceChips aria-labelledby="lf-booked" multiple={false} value={[form.booking.booked ? "yes" : "no"]}
        options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]}
        onValueChange={(value) => { if (value[0]) patch({ booking: { ...form.booking, booked: value[0] === "yes" } }); }} />
      {form.booking.booked && <TextField label="PNR or confirmation" optional value={form.booking.confirmation ?? ""} maxLength={40}
        placeholder="e.g. QX7K2M" onValueChange={(confirmation) => patch({ booking: { ...form.booking, confirmation } })} />}
    </div>}
  </>;
}

/** The flight as a day service: "Bengaluru → Jaipur", the times and flight number on its line. */
export function flightService(choice: FlightChoice, id: string) {
  const times = [choice.departs, choice.arrives].filter(Boolean).join(" – ");
  return {
    id, type: "Flight", title: `${choice.from.trim()} → ${choice.to.trim()}`,
    description: [choice.flight.trim(), times && choice.arrives ? `Lands ${choice.arrives}` : ""].filter(Boolean).join(" · "),
    time: choice.departs, price: 0, cost: 0, image: "", layout: "text" as const, internalNote: "", optional: false,
  };
}
