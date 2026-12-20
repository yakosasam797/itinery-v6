/**
 * V4 · G "Test this rate card": type a room requirement and see what THIS hotel charges, straight from its card.
 * Requirement on the left (dates, meal plan, rooms by family with each guest's bed, an optional pinned room type),
 * the result on the right, priced live by the real resolver (`resolveOffer`) on this one card. The room editor and
 * the room-by-room result are the same components "Find a stay" uses, so both read the same. Supplier cost:
 * staff-only. Nothing here invents a number: unpriced parts stay "Not priced" and the total is marked estimated.
 */
import { useDeferredValue, useId, useMemo, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, DateRangeField, EmptyState, Icon, Money, Panel, SegmentedControl, SelectField, StatusChip, TextLink,
  type DateRangeValue,
} from "@paryatech/ui";
import { resolveOffer, type CandidateOffer, type MealPlanCode, type RateCardG, type RoomTypeChoice } from "../proposal/v4g";
import { CandidateCard, matchMeta, nightlyAmount, seasonTotals } from "../proposal/v4g-ui/candidate-card";
import { FamilyRooms } from "../proposal/v4g-ui/requirement-form";
import { draftId, mealPlans, relabelRooms, requirementSummary, type RequestedRoom } from "../proposal/v4g-ui/requirement";
import { datesReport, exampleDraft, plural, testErrors, testRequirement, type TestDraft } from "../proposal/v4g-ui/card-test";
import "../proposal/v4g-ui/stay-finder.css";

const format = createFormatters();
export function RateCardGTest({ card }: { card: RateCardG }) {
  const [draft, setDraft] = useState<TestDraft>(() => exampleDraft(card));
  const [choices, setChoices] = useState<RoomTypeChoice>({});
  const mealId = useId();
  const resultId = useId();
  const change = (patch: Partial<TestDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const reset = () => { setDraft(exampleDraft(card)); setChoices({}); };
  const errors = testErrors(draft);
  const deferred = useDeferredValue(draft);
  const deferredChoices = useDeferredValue(choices);
  const offer = useMemo(() => testErrors(deferred).length ? undefined : resolveOffer(testRequirement(card, deferred), card, deferredChoices),
    [card, deferred, deferredChoices]);
  const dates = draft.checkIn && draft.checkOut && draft.checkOut > draft.checkIn ? datesReport(card, draft.checkIn, draft.checkOut) : undefined;
  const offered = new Set(card.mealPlans);
  const missingPlans = mealPlans.filter(({ value }) => !offered.has(value)).map(({ value }) => value);
  const addFamily = () => {
    const id = draftId("family");
    const n = draft.families.length + 1;
    change({
      families: [...draft.families, { id, name: `Family ${n}`, requests: [] }],
      rooms: relabelRooms([...draft.rooms, { id: draftId("room"), familyId: id, label: "", occupants: [{ category: "adult", bed: "own" }, { category: "adult", bed: "own" }] }]),
    });
  };
  const pin = (roomId: string, roomTypeId: string) => setChoices((current) => {
    const next = { ...current };
    if (roomTypeId) next[roomId] = roomTypeId;
    else delete next[roomId];
    return next;
  });

  return <Panel title="Test this rate card" meta="Supplier cost · staff only"
    actions={<TextLink onClick={reset}>Reset to example</TextLink>}>
    <div className="g-test">
      <div className="g-test-req" aria-label="Requirement" role="group">
        <div className="g-test-when">
          <DateRangeField label="Stay dates" variant="endpoints" fromLabel="Check-in" toLabel="Check-out"
            value={{ from: draft.checkIn, to: draft.checkOut }}
            onValueChange={(value: DateRangeValue) => change({ checkIn: value.from, checkOut: value.to })}
            hint={dates ? dates.summary : "Pick both dates: they decide which season prices each night."} />
          <div className="g-field-stack">
            <span className="g-field-label" id={mealId}>Meal plan</span>
            <SegmentedControl aria-labelledby={mealId} value={draft.mealPlan} size="md"
              options={mealPlans.map(({ value }) => ({ value, label: value, disabled: !offered.has(value) }))}
              onValueChange={(value) => change({ mealPlan: value as MealPlanCode })} />
            <span className="g-field-hint">{mealPlans.find(({ value }) => value === draft.mealPlan)?.description}
              {missingPlans.length > 0 && <> · Not on this card: {missingPlans.join(", ")}</>}</span>
          </div>
        </div>
        {dates && (dates.outside > 0 || dates.unpriced.length > 0 || dates.specials.length > 0) && <ul className="g-notes g-test-date-notes">
          {dates.outside > 0 && <li data-tone="danger"><Icon name="x-circle" size="sm" /> {dates.outside === dates.nights ? "These dates are" : `${plural(dates.outside, "night")} ${dates.outside === 1 ? "is" : "are"}`} outside the card's validity ({format.dateRange(card.validity.from, card.validity.to)}).</li>}
          {dates.unpriced.map((span) => <li key={span.from} data-tone="warning"><Icon name="alert-triangle" size="sm" /> {format.dateRange(span.from, span.to)}: no rate printed. {span.reason}</li>)}
          {dates.specials.map((s) => <li key={s.id} data-tone="info"><Icon name="sparkles" size="sm" /> {s.name}: peak supplement applies.</li>)}
        </ul>}
        <p className="g-test-summary"><Icon name="users" size="sm" /> <strong>{requirementSummary(draft)}</strong>
          {/* Stacked layouts put the result below the rooms: the price and a jump to it stay up here. */}
          {offer?.total !== undefined && !errors.length && <span className="g-test-jump">{offer.totalIsEstimate ? "est. " : ""}<Money value={offer.total} size="sm" />
            {" "}<TextLink onClick={() => document.getElementById(resultId)?.scrollIntoView({ block: "start", behavior: "smooth" })}>See the price</TextLink></span>}
        </p>
        <FamilyRooms draft={draft} onChange={change} showErrors requests={false}
          roomExtra={(room, name) => <span className="g-test-pin">
            <SelectField label={<span className="g-hidden">Room type for {name}</span>} value={choices[room.id] ?? "auto"}
              options={[{ value: "auto", label: "Cheapest eligible room type" }, ...card.roomTypes.map((type) => ({ value: type.id, label: type.name }))]}
              onValueChange={(value) => pin(room.id, value === "auto" ? "" : value)} />
          </span>} />
        <div><Button size="sm" variant="tertiary" leadingIcon="user-plus" onClick={addFamily}>Add family</Button></div>
      </div>
      <div className="g-test-result" id={resultId} aria-live="polite" aria-busy={deferred !== draft || deferredChoices !== choices || undefined}>
        {errors.length || !offer
          ? <EmptyState size="sm" icon="bed" title="Complete the requirement" description={errors.slice(0, 2).join(" ")} />
          : <TestResult card={card} offer={offer} draft={draft} choices={choices} onRoomType={pin} />}
      </div>
    </div>
  </Panel>;
}

function TestResult({ card, offer, draft, choices, onRoomType }: {
  card: RateCardG;
  offer: CandidateOffer;
  draft: TestDraft;
  choices: RoomTypeChoice;
  onRoomType: (roomId: string, roomTypeId: string) => void;
}) {
  const match = matchMeta[offer.match];
  const splits = seasonTotals(offer);
  const seasons = splits.filter(({ key }) => key !== "tax");
  const lines = offer.roomAssignments.flatMap(({ resolution }) => resolution?.lines.filter(({ kind }) => kind !== "tax") ?? []);
  const sameEveryNight = nightlyAmount(lines, true) !== undefined;
  const familyName = (room: RequestedRoom) => draft.families.find(({ id }) => id === room.familyId)?.name;
  // A pinned room type that a rule rules out: say why, and what is priced instead.
  const pinIssues = draft.rooms.flatMap((room) => {
    const pinned = choices[room.id];
    const assignment = offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === room.id);
    if (!pinned || !assignment || assignment.roomTypeId === pinned) return [];
    const why = assignment.ineligible.find(({ roomTypeId }) => roomTypeId === pinned);
    const name = card.roomTypes.find(({ id }) => id === pinned)?.name ?? pinned;
    return [`${familyName(room) ?? ""} · ${room.label}: ${name} doesn't fit — ${why?.blockers[0] ?? "not eligible"}${assignment.resolution ? ` Priced in ${assignment.resolution.roomTypeName} instead.` : ""}`];
  });
  return <>
    <div className="g-test-head">
      <div className="g-test-match">
        <StatusChip tone={match.tone}>{match.label}</StatusChip>
        {offer.match === "potential" && <span className="g-muted">Priced, with something to confirm with the hotel.</span>}
        {offer.match === "none" && <span className="g-muted">{offer.blockers[0]}</span>}
      </div>
      {offer.total !== undefined && <div className="g-test-total">
        <span className="g-total-label">{offer.totalIsEstimate ? "Estimated cost" : "Cost"} · {plural(offer.nights, "night")}</span>
        <Money value={offer.total} size="xl" />
        {offer.perNight !== undefined && <small><Money value={offer.perNight} size="sm" tone="muted" /> {sameEveryNight ? "per night" : "per night on average"}</small>}
      </div>}
    </div>
    {offer.total !== undefined && splits.length > 1 && <ul className="g-test-splits" aria-label="Total by season">
      {splits.map((row) => <li key={row.key}>
        <span>{row.label}{row.key !== "tax" && <span className="g-muted"> · {plural(row.nights, "night")}</span>}
          {row.unpriced > 0 && <span className="g-warn-text"> · {row.unpriced} not priced</span>}</span>
        <span className="g-test-split-amounts">
          {row.key !== "tax" && seasons.length > 1 && row.nights > 0 && <small className="g-muted"><Money value={Math.round(row.amount / row.nights)} size="sm" tone="muted" /> / night</small>}
          <Money value={row.amount} />
        </span>
      </li>)}
    </ul>}
    {pinIssues.length > 0 && <ul className="g-notes">
      {pinIssues.map((text) => <li key={text} data-tone="danger"><Icon name="ban" size="sm" /> {text}</li>)}
    </ul>}
    <CandidateCard embedded offer={offer} rooms={draft.rooms} families={draft.families} selected={false}
      onRoomType={onRoomType} />
  </>;
}
