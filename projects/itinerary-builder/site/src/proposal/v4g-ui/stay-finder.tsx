/**
 * V4 · G "Find a stay": a full page (surface rule: it scrolls). Staff start from the requirement, not the hotel:
 * destination and dates from the itinerary, meal plan, rooms by family with each occupant's bed, and requests.
 * The finder lists every hotel in the destination as Full match / Potential match / No match. Selecting one and
 * "Add stay" puts it on the check-in day with its room allocation, lines, warnings and a hotel status.
 * Costs shown here are supplier costs: staff-only.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, EmptyState, FormFooter, FormPageTemplate, FormSection, Icon, Money, PageHeader, Skeleton, StatusChip,
} from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { findStays, type CandidateOffer, type RateCardG, type RoomTypeChoice } from "../v4g";
import { CandidateCard, matchMeta } from "./candidate-card";
import { RequestTags, RoomsSection, StaySection } from "./requirement-form";
import {
  requirementErrors, requirementFromProposal, requirementSummary, stayDates, toStayRequirement, type StayRequirementDraft,
} from "./requirement";
import { addGStay, saveRequirement } from "./stay-actions";
import "./stay-finder.css";

const format = createFormatters();

type Search =
  | { state: "invalid"; errors: string[] }
  | { state: "error"; message: string }
  | { state: "ready"; offers: CandidateOffer[] };

export function StayFinderPage({ proposal, dayId, replaceId, rateCards, onCancel, onSave, destination, focusCardId }: {
  proposal: OperationalProposal;
  dayId: string;
  /** Set when "Find another stay" replaces an existing G stay. */
  replaceId?: string;
  rateCards: readonly RateCardG[];
  /** Opened from "Add a service" on a named hotel: search its city and preselect it. */
  destination?: string;
  focusCardId?: string;
  onCancel: () => void;
  /** Saves and closes the page. */
  onSave: (next: OperationalProposal, message: string, serviceId?: string) => void;
}) {
  const [draft, setDraft] = useState<StayRequirementDraft>(() => proposal.gStays?.[replaceId ?? ""]?.requirement
    ? structuredClone(proposal.gStays[replaceId!].requirement)
    : { ...requirementFromProposal(proposal, dayId), ...(destination ? { destination } : {}) });
  const [choices, setChoices] = useState<Record<string, RoomTypeChoice>>(() => {
    const offer = replaceId ? proposal.gStays?.[replaceId]?.offer : undefined;
    return offer ? { [offer.hotel.cardId]: Object.fromEntries(offer.roomAssignments.flatMap((a) => a.roomTypeId ? [[a.requestedRoomId, a.roomTypeId]] : [])) } : {};
  });
  const [selectedCard, setSelectedCard] = useState<string | null>(() => replaceId ? proposal.gStays?.[replaceId]?.offer.hotel.cardId ?? null : focusCardId ?? null);
  const [showNone, setShowNone] = useState(false);
  const [tried, setTried] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.closest("main")?.scrollTo?.(0, 0);
    page.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, []);

  const change = (patch: Partial<StayRequirementDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const errors = requirementErrors(draft);
  const requirement = useMemo(() => toStayRequirement(proposal, draft), [proposal.start, proposal.days, draft]);
  const deferred = useDeferredValue(requirement);
  const deferredChoices = useDeferredValue(choices);
  const searching = deferred !== requirement || deferredChoices !== choices;
  const search: Search = useMemo(() => {
    const invalid = requirementErrors(draft);
    if (invalid.length) return { state: "invalid", errors: invalid };
    try {
      return { state: "ready", offers: findStays(deferred, rateCards, { choices: deferredChoices, includeNone: true }) };
    } catch (error) {
      return { state: "error", message: error instanceof Error ? error.message : "The finder stopped unexpectedly." };
    }
    // `attempt` re-runs the search after an error.
  }, [deferred, deferredChoices, rateCards, attempt]);
  const offers = search.state === "ready" ? search.offers : [];
  const groups = (["full", "potential", "none"] as const).map((match) => ({ match, offers: offers.filter((o) => o.match === match) }));
  const selected = offers.find((o) => o.hotel.cardId === selectedCard && o.match !== "none");
  const { index, checkIn, checkOut } = stayDates(proposal, draft);
  const card = selected && rateCards.find(({ id }) => id === selected.hotel.cardId);

  const add = () => {
    setTried(true);
    if (!selected || errors.length) return;
    const { proposal: next, serviceId } = addGStay(proposal, draft, selected, card?.revision ?? 1, { replaceId });
    onSave(next, `${replaceId ? "Replaced the stay with" : "Added"} ${selected.hotel.name}`, serviceId);
  };
  const leave = () => onSave(saveRequirement(proposal, draft), "Saved the stay requirement");
  const title = replaceId ? "Find another stay" : "Find a stay";
  const description = `Day ${index + 1} · ${draft.destination || "No destination"} · ${format.dateRange(checkIn, checkOut)} · ${requirementSummary(draft)}`;

  return <div ref={page} className="g-finder" aria-label={title}
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented && event.target === event.currentTarget) onCancel(); }}>
    <FormPageTemplate formLabel={title} onSubmit={add}
      header={<PageHeader title={title} description={description}
        actions={search.state === "ready" && offers.length > 0 ? <Button variant="brand" trailingIcon="arrow-down"
          onClick={() => page.current?.querySelector<HTMLElement>("#g-results")?.scrollIntoView({ block: "start", behavior: "smooth" })}>
          {offers.filter((o) => o.match !== "none").length} matching hotels</Button> : undefined} />}
      footer={<FormFooter start={selected
        ? <span className="g-footer-pick"><Icon name="hotel" size="sm" /><span><strong>{selected.hotel.name}</strong>
          {selected.total !== undefined && <> · {selected.totalIsEstimate ? "est. " : ""}<Money value={selected.total} /></>}
          {selected.uncoveredRoomIds.length > 0 && <> · {selected.uncoveredRoomIds.length} rooms still need a hotel</>}</span></span>
        : <span className="g-muted">{tried ? "Select a hotel first." : "Select a hotel to add it as the stay."}</span>}>
        <Button onClick={leave}>Save and close</Button>
        <Button variant="primary" type="submit" disabled={!selected}>{replaceId ? "Replace stay" : `Add stay to day ${index + 1}`}</Button>
      </FormFooter>}>
      <StaySection proposal={proposal} draft={draft} onChange={change}
        errors={{ destination: tried && !draft.destination.trim() ? "Enter a destination." : undefined }} />
      <RoomsSection draft={draft} onChange={change} showErrors={tried || errors.some((e) => e.includes("age"))} />
      <FormSection title="Matching hotels" icon="hotel"
        description="Every hotel with a rate card in the destination. Costs are supplier rates, for staff only.">
        <div className="g-results" id="g-results" aria-busy={searching || undefined}>
          <div className="g-results-summary">
            <p><strong>{requirementSummary(draft)}</strong> · {draft.mealPlan} · {draft.sameHotel ? "same hotel" : "rooms may split"}</p>
            <RequestTags draft={draft} />
            {search.state === "ready" && offers.length > 0 && <span className="g-chips" role="status">
              {groups.map(({ match, offers: list }) => <StatusChip key={match} size="sm" tone={matchMeta[match].tone}>{list.length} {matchMeta[match].label.toLowerCase()}</StatusChip>)}
            </span>}
          </div>
          {search.state === "invalid" ? <EmptyState size="sm" icon="bed" title="Complete the requirement"
            description={search.errors.slice(0, 2).join(" ")} />
            : search.state === "error" ? <EmptyState variant="error" size="sm" title="Couldn't search the rate cards" description={search.message}
              action={<Button onClick={() => setAttempt((n) => n + 1)} leadingIcon="refresh">Try again</Button>} />
            : searching ? <div className="g-loading" role="status" aria-label="Searching hotels">
              {[0, 1].map((i) => <div key={i} className="g-candidate"><Skeleton height="var(--pt-size-control-md)" width="60%" /><Skeleton lines={3} /></div>)}
            </div>
            : !rateCards.length ? <EmptyState size="sm" icon="receipt" title="No hotel rate cards yet"
              description="Add a hotel's rate card under Vendors to search it here." />
            : !offers.length ? <EmptyState variant="no-results" size="sm" title={`No hotels in ${draft.destination} have a rate card`}
              description="Check the destination spelling, or add the hotel's rate card under Vendors." />
            : groups.map(({ match, offers: list }) => {
              if (!list.length) return null;
              const collapsed = match === "none" && !showNone;
              return <section key={match} className="g-group" aria-labelledby={`g-group-${match}`}>
                <header className="g-group-head">
                  <h3 id={`g-group-${match}`}>{matchMeta[match].label} <span className="g-count">{list.length}</span></h3>
                  {match === "potential" && <span className="g-muted">Priced or placed with something to confirm with the hotel.</span>}
                  {match === "none" && <Button size="xs" variant="ghost" trailingIcon={collapsed ? "chevron-down" : "chevron-up"}
                    aria-expanded={!collapsed} onClick={() => setShowNone(!showNone)}>{collapsed ? "Show reasons" : "Hide"}</Button>}
                </header>
                {collapsed ? <ul className="g-none-list">
                  {list.map((o) => <li key={o.hotel.cardId}><strong>{o.hotel.name}</strong> <span className="g-muted">— {o.blockers[0] ?? "Doesn't fit the requirement"}{o.blockers.length > 1 ? ` (+${o.blockers.length - 1} more)` : ""}</span></li>)}
                </ul> : list.map((offer) => <CandidateCard key={offer.hotel.cardId} offer={offer} rooms={draft.rooms} families={draft.families}
                  selected={offer.hotel.cardId === selectedCard}
                  onSelect={match === "none" ? undefined : () => setSelectedCard(offer.hotel.cardId === selectedCard ? null : offer.hotel.cardId)}
                  onRoomType={(roomId, roomTypeId) => setChoices((current) => ({
                    ...current, [offer.hotel.cardId]: { ...current[offer.hotel.cardId], [roomId]: roomTypeId },
                  }))} />)}
              </section>;
            })}
        </div>
      </FormSection>
    </FormPageTemplate>
  </div>;
}
