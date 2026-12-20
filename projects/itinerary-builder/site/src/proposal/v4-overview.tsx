import type { ReactNode } from "react";
import { Button, Checklist, DateText, DescriptionList, Divider, ItemList, Money, MoneyCell, Panel, RecordOverviewLayout, Tag, TextLink } from "@paryatech/ui";
import { dateAt, modeFor } from "./direction-model";
import { details, operations, quoteFor, rateState, readiness, readinessWarnings, type OperationalProposal } from "./l-model";
import type { LOverview } from "./l-panels";
import type { Service } from "./model";
import { v4RateIssue } from "./v4-rate-quotes";
import { familiesOf, membersOf, roomsOf } from "./v4b/families-model";
import { proposalForTier, tiersOf } from "./v4b/tiers-model";
import { useStaffOptions, type StaffOption } from "./v4b/v4b-tier-switcher";
import { isVariantK, isVariantL, isVariantO, isVariantQ } from "./variant";
import { commercialSummary } from "./v4o/commercial";
import { proposalVersionStatus } from "./v4q/proposal-versions";
import { groupWords, lPartyFromProposal, lPartyWords, roomsOf as lRoomsOf } from "./v4l/l-travellers-model";
import { isSplit, partyFromProposal, partyWords, roomLine } from "./v4k/travellers-model";

export function unpricedServices(proposal: OperationalProposal) {
  if (isVariantO()) return commercialSummary(proposal).services
    .filter(({ required, supplierCost }) => required && supplierCost === null).map(({ service }) => service);
  return proposalForTier(proposal).days.flatMap(({ services }) => services)
    .filter((service) => !service.optional && rateState(proposal, service) === "Unpriced");
}

export function QuoteSummary({ proposal, onCosting, onFixRate, tierId, options = [] }: {
  proposal: OperationalProposal;
  onCosting?: () => void;
  onFixRate?: (service: Service) => void;
  tierId?: string;
  options?: StaffOption[];
}) {
  const view = tierId ? { ...proposalForTier(proposal, tierId), tiers: undefined } : proposal;
  const quote = quoteFor(proposal, tierId);
  const missing = unpricedServices(view);
  const shared = operations(proposal).versions.slice().reverse().find((version) => version.share && !version.revoked && !version.supersededBy);
  const option = options.find(({ id }) => id === tierId);
  return <Panel title={option ? `Client quote · ${option.name}` : "Client quote"} footer={onCosting && <div className="v4-stack-small">
    <Button variant="secondary" size="sm" onClick={onCosting}>Open costing</Button>
    <span className="v4-muted">{shared ? `Version ${shared.number} shared` : "Not shared yet · customer views aren’t tracked until you share a version"}</span>
  </div>}>
    <div className="v4-quote-hero">
      {quote.complete ? <Money size="xl" value={quote.total} /> : <strong className="v4-quote-unknown">—</strong>}
      {!quote.complete && <span className="v4-muted">{missing.length ? `${missing.length} ${missing.length === 1 ? "service needs" : "services need"} a rate` : "Price the included services to see the total"}</span>}
    </div>
    {onCosting && options.length > 1 && <div className="v4b-muted v4b-quote-options">
      <p>{options.length} options</p>
      <div>{options.map(({ id, name, tripPrice }) => <span key={id}>{name} {tripPrice === null ? "Price coming" : <Money size="sm" value={tripPrice} />}</span>)}</div>
    </div>}
    <DescriptionList className="v4-quote-lines" columns={1} items={[
      { label: "Included services", value: <MoneyCell amount={quote.base} /> },
      { label: "Proposal markup", value: <><Tag className="v4-markup-tag" size="sm">Internal</Tag><MoneyCell amount={quote.margin} /></> },
      { label: "Customer tax", value: <MoneyCell amount={quote.tax} /> },
      { label: "Total", value: quote.complete ? <MoneyCell amount={quote.total} /> : null },
    ]} />
    {onFixRate && <>
      <Divider />
      <p className="v4-muted"><strong>Internal</strong></p>
      <DescriptionList className="v4-quote-lines" columns={1} items={[
        { label: "Supplier cost incl. supplier tax", value: <MoneyCell amount={quote.supplier} /> },
        { label: "Profit before customer tax", value: quote.complete ? <MoneyCell amount={quote.profit} /> : null },
        { label: "Margin before customer tax", value: quote.complete ? `${quote.marginPercent.toFixed(2)}%` : null },
      ]} />
      {missing.length > 0 && <Checklist framed={false} title="Rates needed" items={missing.map((service) => {
        const issue = v4RateIssue(proposal, service, "Costing");
        return { id: service.id, label: service.title, done: false, description: issue.label,
          action: <TextLink href={issue.href} aria-label={issue.action} onClick={issue.href ? undefined : () => onFixRate(service)}>Add rate</TextLink> };
      })} />}
    </>}
  </Panel>;
}

export function V4Overview({ p, onDetails, onTab, onFreeze, onPreview, onRevise, onRevoke, onPublish, onBooking, onPlan, onFixRate, versionsOnly = false, readOnly = false }: Parameters<typeof LOverview>[0] & { versionsOnly?: boolean; readOnly?: boolean }) {
  const { isB, tier, options, setSelected: selectOption } = useStaffOptions(p);
  const trip = details(p);
  const families = isB ? familiesOf(p) : [];
  const record = operations(p);
  const issues = readiness(p, { includeServiceRateIssues: isB && (p.tiers?.length ?? 0) > 1 });
  const warnings = isB ? readinessWarnings(p) : [];
  const commercial = isVariantO();
  const missing = commercial ? [] : unpricedServices(p);
  const ready = issues.length === 0 && missing.length === 0;
  const route = p.days.map(({ location }) => location).filter((city, i, cities) => city && city !== cities[i - 1]).join(" → ");
  const transport = proposalForTier(p).days.flatMap(({ services }) => services).filter(({ type }) => type === "Transfer");
  const canEdit = !record.archived;
  const edit = (label: string, action: () => void) => <Button variant="tertiary" size="sm" leadingIcon="pencil" aria-label={label} disabled={!canEdit} onClick={action}>Edit</Button>;
  const checklist = [
    ...missing.map((service) => {
      const issue = v4RateIssue(p, service, "Overview");
      return { id: service.id, label: service.title, done: false, description: issue.label,
        action: <TextLink href={issue.href} aria-label={issue.action} onClick={issue.href ? undefined : () => onFixRate?.(service)}>Add rate</TextLink> };
    }),
    ...issues.map((message) => ({ id: message, label: message, done: false,
      action: <TextLink onClick={() => {
        const option = isB ? tiersOf(p).find(({ name }) => message.startsWith(name + ":")) : undefined;
        if (option) selectOption(option.id);
        if (/traveller|room assignments|named record|valid age|exactly one room/.test(message)) onDetails();
        else if (commercial && /cancellation terms/i.test(message)) onTab("Settings");
        else onTab(/day a title|title, place or service|place for every|Add the required|accommodation is missing|airport transfer|inter-hotel/i.test(message) ? "Itinerary" : "Costing");
      }}>Review</TextLink> })),
  ];
  const emptyVersions = !record.versions.length && <p className="v4-muted">No customer versions yet</p>;
  const main: ReactNode = <div className="v4-stack">
    {!versionsOnly && <>
    <Panel title="Trip requirements" actions={edit("Edit trip requirements", onDetails)}>
      <DescriptionList className="v4-facts" columns={2} items={[
        { label: "Customer", value: p.client },
        { label: "Contact", value: [p.requirements?.email, p.requirements?.phone].filter(Boolean).join(" · ") },
        { label: "Travel dates", value: p.start && <><DateText value={p.start} /> – <DateText value={dateAt(p.start, p.days.length - 1)} /></> },
        { label: "Duration", value: `${Math.max(0, p.days.length - 1)} nights · ${p.days.length} days` },
        { label: "Starting from", value: p.route?.startCity || p.requirements?.departureCity },
        // V4 · K has no Simple / Advanced itinerary type.
        ...(isVariantK() ? [] : [{ label: "Detail level", value: modeFor(p) }]),
        { label: "Budget", value: trip.budget ? <Money value={trip.budget} /> : null },
        { label: "Version validity", value: `${record.expiryDays} days from creation` },
        { label: "Route", value: route, span: "full" },
        ...(trip.preferences ? [{ label: "Travel preferences", value: trip.preferences, span: "full" as const }] : []),
      ]} />
    </Panel>
    <Panel title="Travellers and rooms" actions={edit("Edit travellers and rooms", onDetails)}>
      <DescriptionList className="v4-facts" columns={2} items={isVariantK() ? kPartyFacts(p) : [
        { label: "Party", value: `${p.travelers} travellers` }, { label: "Rooms requested", value: p.rooms },
        ...(families.length > 1 ? families.map(({ id, name }) => {
          const familyRooms = roomsOf(p, id);
          const people = membersOf(p, id);
          return { label: name, span: "full" as const, value: familyRooms.length ? familyRooms.map((room) =>
            `Room ${trip.rooms.findIndex((item) => item.id === room.id) + 1}: ${people.filter((person) => room.travellerIds.includes(person.id)).map((person) =>
              `${person.name || person.category} (${person.age}${room.childBeds[person.id] ? `, ${room.childBeds[person.id].toLowerCase()}` : ""})`).join(", ")}`).join(" · ")
            : people.map(({ name, age, category }) => `${name || category} (${age})`).join(", ") || "No travellers" };
        }) : trip.rooms.map((room, index) => ({ label: `Room ${index + 1}`, value: trip.travellers
          .filter(({ id }) => room.travellerIds.includes(id)).map((traveller) =>
            `${traveller.name || traveller.category} (${traveller.age}${room.childBeds[traveller.id] ? `, ${room.childBeds[traveller.id]}` : ""})`).join(", ") }))),
      ]} />
    </Panel>
    <Panel title="Vehicles and transfers" actions={<Button variant="tertiary" size="sm" onClick={() => onTab("Itinerary")}>Open itinerary</Button>}
      footer={p.queryId === "QRY-L-BALI" && onPlan && <Button variant="secondary" size="sm" disabled={!canEdit} onClick={onPlan}>Apply Bali service plan from inventory</Button>}>
      {transport.length ? <ItemList items={transport.map((service) => ({ id: service.id, label: service.title }))} /> : <p className="v4-muted">No transfers planned yet.</p>}
    </Panel>
    </>}
    <Panel title="Customer versions" actions={<Button size="sm" variant={ready ? "primary" : "secondary"} leadingIcon="plus"
      disabled={!ready || !canEdit || readOnly} onClick={onFreeze}>Create customer version</Button>}>
      <div className="v4-stack-small">
        {versionsOnly && emptyVersions}
        <Checklist framed={false} aria-label="Version readiness" items={ready ? [
          { id: "ready", label: commercial ? "Ready to create a customer version" : "Requirements, services, rates and terms are ready", done: true },
        ] : checklist} />
        {warnings.length > 0 && <ul className="v4b-list v4b-muted" aria-label="Version readiness warnings">
          {warnings.map((warning, index) => <li key={index}>{warning}</li>)}
        </ul>}
        {!versionsOnly && emptyVersions}
        {record.versions.slice().reverse().map((version) => {
          const accepted = version.commercial?.optionPricing && version.response?.status === "Accepted"
            ? version.document.tiers?.find(({ id }) => id === version.response?.tierId) : undefined;
          const options = version.commercial?.optionPricing ? version.document.tiers?.length ?? 0 : 0;
          const amount = accepted?.quote.total ?? (options > 1 ? undefined : version.document.quotedPrice);
          const status = isVariantQ() ? proposalVersionStatus(version)
            : version.supersededBy ? "Superseded" : version.revoked ? "Revoked" : version.response?.status || "Awaiting response";
          return <div className="v4-version-row" key={version.id}>
          <div><strong>Version {version.number} · {status}{accepted && ` · ${accepted.name}`}</strong>
            <div className="v4-muted">{amount != null ? <><Money value={amount} /> · </> : options > 1 ? `${options} options · ` : null}<DateText value={version.created} /></div></div>
          <div className="v4-inline-actions">
            <Button size="sm" variant="tertiary" onClick={() => onPreview(version)}>Review version {version.number}</Button>
            {!version.supersededBy && !version.revoked && onPublish && <Button size="sm" disabled={readOnly} onClick={() => onPublish(version)}>{version.share ? "Copy customer link" : "Publish customer link"}</Button>}
            {version.response?.status === "Accepted" && version.commercial && onBooking && <Button size="sm" disabled={readOnly} onClick={() => onBooking(version)}>Create draft booking</Button>}
            {!version.response && !version.revoked && !version.supersededBy && <Button variant="tertiary" size="sm" disabled={readOnly} onClick={() => onRevoke(version)}>Revoke</Button>}
          </div>
        </div>;
        })}
        {record.versions.length > 0 && <Button size="sm" disabled={readOnly} onClick={onRevise}>Start revision</Button>}
      </div>
    </Panel>
  </div>;
  if (versionsOnly) return main;
  return <RecordOverviewLayout main={main} rail={<QuoteSummary proposal={p} options={options}
    tierId={options.length > 1 ? tier.id : undefined} onCosting={() => onTab("Costing")} />} />;
}

/** V4 · K: the party as staff entered it — rooms with adults and children's ages, by family when split. No beds. */
function kPartyFacts(p: OperationalProposal) {
  // V4 · L: rooms not decided means no room anywhere — the party, and each family's people, without rooms.
  if (isVariantL() && p.lRoomsPlanned === false) {
    const party = lPartyFromProposal(p);
    return [
      { label: "Party", value: lPartyWords(party) },
      ...(isSplit(party) ? party.families.map((family) => ({ label: family.name, value: groupWords(lRoomsOf(party, family.id)) })) : []),
    ];
  }
  const party = partyFromProposal(p);
  const rooms = party.rooms.map((room, index) => ({ room, label: `Room ${index + 1}` }));
  return [
    { label: "Party", value: partyWords(party) },
    ...(isSplit(party)
      ? party.families.map((family) => ({ label: family.name, span: "full" as const,
        value: rooms.filter(({ room }) => room.familyId === family.id).map(({ room, label }) => `${label}: ${roomLine(room)}`).join("; ") }))
      : rooms.map(({ room, label }) => ({ label, value: roomLine(room) }))),
  ];
}
