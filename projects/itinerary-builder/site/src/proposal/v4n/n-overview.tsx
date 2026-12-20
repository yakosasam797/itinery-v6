import { useId, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Avatar, Button, DateCell, DateText, EmptyState, Icon, IconText, ItemList, Money, Panel,
  TextLink, type IconName,
} from "@paryatech/ui";
import { publicCustomerContact } from "../customer-contact";
import { dateAt, routeNights, type ProposalRoute } from "../direction-model";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal, Traveller } from "../l-types";
import { proposalFamilyItems } from "../route-first/family-summary";
import { tiersOf } from "../v4b/tiers-model";
import { lRouteStops } from "../v4l/l-day-model";
import { lServices, type LService } from "../v4l/l-proposal";
import { heroPhoto } from "../v4m/m-day";
import { isVariantAH, isVariantAK, isVariantQ } from "../variant";
import "./n-overview.css";

const format = createFormatters();
const summaryDays = 5;
const travellerCategories = [
  { category: "Adult", plural: "adults" },
  { category: "Child", plural: "children" },
  { category: "Infant", plural: "infants" },
] as const;
const serviceIcons: Record<LService, IconName> = {
  flights: "plane", hotels: "bed", transfers: "car", activities: "compass",
};

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${format.number(count)} ${count === 1 ? singular : plural}`;
}

function OverviewSection({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const heading = useId();
  return <Panel className="n-overview__panel" aria-labelledby={heading} padding="none">
    <header className="n-overview__heading">
      <h2 id={heading}>{title}</h2>
      {actions}
    </header>
    {children}
  </Panel>;
}

function partyOverview(proposal: OperationalProposal) {
  const people = proposal.l?.travellers ?? [];
  const total = Math.max(people.length, proposal.travelers);
  const fallback = total - people.length;
  const named = travellerCategories.flatMap(({ category }) => people.filter((person) => person.category === category && person.name.trim()));
  const savedChildren = people.filter(({ category }) => category === "Child").length;
  const savedInfants = people.filter(({ category }) => category === "Infant").length;
  const infants = Math.min(fallback, Math.max(0, (proposal.infants ?? 0) - savedInfants));
  const children = Math.min(fallback - infants, Math.max(0, (proposal.children ?? 0) - savedChildren));
  const additional = { Adult: fallback - infants - children, Child: children, Infant: infants };
  return {
    total,
    named,
    groups: travellerCategories.map(({ category, plural }) => {
      const records = people.filter((person) => person.category === category);
      return {
        category, plural,
        total: records.length + additional[category],
        unnamed: records.filter(({ name }) => !name.trim()).length + additional[category],
      };
    }),
  };
}

function ItinerarySummary({ proposal, onItinerary }: { proposal: OperationalProposal; onItinerary: () => void }) {
  const { days, start } = proposal;
  const routePending = Boolean(proposal.routeSetup);
  const remaining = Math.max(0, days.length - summaryDays);
  return <OverviewSection title="Itinerary summary"
    actions={<Button size="sm" variant="tertiary" trailingIcon="arrow-right" onClick={onItinerary}>
      {routePending ? "Set up route" : "Open itinerary"}
    </Button>}>
    {routePending || days.length === 0 ? <EmptyState size="sm" icon="route" title="No days planned" /> :
      <ol className="n-overview__days" role="list">
        {days.slice(0, summaryDays).map((day, index) => {
          const photo = proposal.routeDayAuthoring === "manual" ? day.image : heroPhoto(day);
          return <li key={day.id}>
            <span className="n-overview__day-index">Day {String(index + 1).padStart(2, "0")}</span>
            <div className="n-overview__day-copy">
              <h3>{day.title.trim() || day.location.trim() || "Day plan pending"}</h3>
              {(start || day.location.trim()) && <div className="n-overview__day-meta">
                {day.location.trim() && <IconText icon="map-pin">{day.location}</IconText>}
                {start && <DateText value={dateAt(start, index)} />}
              </div>}
            </div>
            {photo && <span className="n-overview__day-image"><img src={photo} alt="" loading="lazy" /></span>}
          </li>;
        })}
      </ol>}
    {remaining > 0 && <p className="n-overview__day-rest n-overview__quiet">{countLabel(remaining, "more day")} in the itinerary</p>}
  </OverviewSection>;
}

interface RouteStep {
  city: string;
  label: string;
  day: number;
  kind: "departure" | "stop" | "return";
}

function RouteSummary({ proposal }: { proposal: OperationalProposal }) {
  const { route, start, requirements } = proposal;
  const from = route?.startCity?.trim() || requirements?.departureCity?.trim();
  const to = route?.endCity?.trim();
  const departure = route?.finalDayCity?.trim();
  let day = 0;
  const stops = route ? route.stops.map(({ city, nights }) => {
    const stop = { place: city, nights, dayIndex: day };
    day += nights;
    return stop;
  }) : lRouteStops(proposal);
  const lastDay = route ? day : Math.max(0, proposal.days.length - 1);
  const steps: RouteStep[] = stops.map(({ place, nights, dayIndex }) => ({
    city: place,
    label: nights ? countLabel(nights, "night") : "Day stop",
    day: dayIndex,
    kind: "stop",
  }));
  if (from) steps.unshift({ city: from, label: "Depart", day: 0, kind: "departure" });
  if (departure && departure !== stops.at(-1)?.place && departure !== to) {
    steps.push({ city: departure, label: "Day stop", day: lastDay, kind: "stop" });
  }
  if (to) steps.push({ city: to, label: "Finish", day: lastDay, kind: "return" });

  return <section className="n-route" aria-label="Route">
    <h3><Icon name="route" size="sm" aria-hidden="true" /> Route</h3>
    {steps.length ? <ol className="n-route__stops" aria-label="Trip route" role="list" data-short={steps.length <= 4 || undefined}>
      {steps.map(({ city, label, day: dayOffset, kind }, index) => {
        const date = start ? dateAt(start, dayOffset) : undefined;
        return <li key={`${city}-${index}`} data-kind={kind}>
          <span className="n-route__marker" aria-hidden="true" />
          <div className="n-route__stop">
            <strong>{city}</strong>
            <div className="n-route__detail">
              <span>{label}</span>
              {date && <time dateTime={date}>{format.dayMonth(date)}</time>}
            </div>
          </div>
        </li>;
      })}
    </ol> : <p className="n-overview__quiet">Route pending</p>}
  </section>;
}

function RequestRouteSummary({ route }: { route?: ProposalRoute | null }) {
  const start = route?.startCity.trim();
  const end = route?.endCity.trim();
  const stops: { id: string; city: string; nights?: number }[] = (route?.stops ?? [])
    .map(({ id, city, nights }) => ({ id: `stop-${id}`, city: city.trim(), nights }))
    .filter(({ city }) => city);
  const sameCity = (city: string, other?: string) => city.toLowerCase() === other?.toLowerCase();
  if (start && !sameCity(start, stops[0]?.city)) stops.unshift({ id: "start", city: start });
  if (end && !sameCity(end, stops.at(-1)?.city)) stops.push({ id: "end", city: end });

  return <section className="n-route" aria-label="Route">
    <h3><Icon name="route" size="sm" aria-hidden="true" /> Route</h3>
    {stops.length ? <ol className="n-route__path" aria-label="Trip route" role="list">
      {stops.map(({ id, city, nights }, index) => {
        const startsHere = index === 0 && Boolean(start);
        const endsHere = index === stops.length - 1 && Boolean(end);
        const endpoint = startsHere && endsHere ? "Start and finish" : startsHere ? "Start" : endsHere ? "Finish" : "";
        const duration = nights === undefined ? "" : nights ? countLabel(nights, "night") : "Day stop";
        return <li key={id}>
          <div className="n-route__point">
            <strong>{city}</strong>
            <span>{[duration, endpoint].filter(Boolean).join(" · ")}</span>
          </div>
          {index < stops.length - 1 && <Icon name="chevron-right" size="sm" aria-hidden="true" />}
        </li>;
      })}
    </ol> : <p className="n-overview__quiet">No route added</p>}
  </section>;
}

function TripRequirements({ proposal, travellers, disabled, onEdit }: {
  proposal: OperationalProposal; travellers: number; disabled: boolean; onEdit: () => void;
}) {
  const { route, start, days, l, requirements } = proposal;
  const q = isVariantQ();
  const requested = proposal.requestedRoute === undefined ? route : proposal.requestedRoute;
  const durationRoute = q ? requested : route;
  const duration = q ? proposal.requestedDays ?? (requested?.stops.length ? routeNights(requested) + 1 : days.length) : days.length;
  const nights = durationRoute?.stops.length ? routeNights(durationRoute) : Math.max(0, duration - 1);
  const rooms = l?.rooms.length ?? proposal.rooms ?? 0;
  const familyCount = isVariantAH() ? l?.families?.length ?? 0 : 0;
  const services = proposal.lServicesNeeded ?? (l?.coverage
    ? (["flights", "hotels", "transfers"] as const).filter((service) => l.coverage[service])
    : undefined);
  const preferences = l?.preferences?.trim() || requirements?.preferences?.trim();
  return <OverviewSection title="Trip requirements"
    actions={<Button id={q ? "q-edit-trip-requirements" : undefined} size="sm" variant="tertiary" leadingIcon="pencil" disabled={disabled} onClick={onEdit}>Edit requirements</Button>}>
    <div className="n-overview__requirements">
      <dl className="n-overview__facts">
        <div><dt><IconText icon="calendar">Travel dates</IconText></dt><dd>{start ? <DateCell value={start}
          to={duration > 1 ? dateAt(start, duration - 1) : undefined} /> : "Dates pending"}</dd></div>
        <div><dt><IconText icon="clock">Duration</IconText></dt><dd>{countLabel(duration, "day")} · {countLabel(nights, "night")}</dd></div>
        <div><dt><IconText icon="users">Travellers</IconText></dt><dd>{format.number(travellers)}
          {familyCount > 1 && ` · ${countLabel(familyCount, "family", "families")}`}</dd></div>
        <div><dt><IconText icon="bed">Rooms</IconText></dt><dd>{proposal.lRoomsPlanned !== false && rooms > 0 ? format.number(rooms) : "To be decided"}</dd></div>
        {!!l?.budget && <div><dt><IconText icon="wallet">Budget</IconText></dt><dd><Money value={l.budget} /></dd></div>}
      </dl>
      {q ? <RequestRouteSummary route={requested} /> : <RouteSummary proposal={proposal} />}
      <div className="n-overview__requirement-section">
        <h3>Services needed</h3>
        {services?.length ? <ul className="n-overview__services" aria-label="Requested services" role="list">
          {lServices.filter(({ value }) => services.includes(value)).map(({ value, label }) => <li key={value}>
            <IconText icon={serviceIcons[value]}>{label}</IconText>
          </li>)}
        </ul> : <p className="n-overview__quiet">{services ? "No services requested" : "Requirements pending"}</p>}
      </div>
      {preferences && <div className="n-overview__requirement-section">
        <h3>Travel preferences</h3><p className="n-overview__quiet">{preferences}</p>
      </div>}
    </div>
  </OverviewSection>;
}

function ProposalPrice({ proposal, onCosting }: { proposal: OperationalProposal; onCosting: () => void }) {
  const tiers = tiersOf(proposal);
  const tiersWithPrices = tiers.map(({ id, name }) => {
    const breakdown = priceBreakdownFor(proposal, tiers.length > 1 ? id : undefined);
    return { id, name, total: breakdown?.status === "ready" ? breakdown.total : null };
  });
  const [{ total }] = tiersWithPrices;
  return <OverviewSection title="Proposal price"
    actions={<Button size="sm" variant="tertiary" trailingIcon="arrow-right" onClick={onCosting}>Open costing</Button>}>
    {tiers.length > 1 ? <ItemList items={tiersWithPrices.map(({ id, name, total: tierTotal }) => ({
      id, label: name, value: tierTotal === null ? "Price pending" : <Money value={tierTotal} size="lg" />,
    }))} /> : total === null ?
      <div className="n-overview__price">
        <span className="n-overview__price-icon"><Icon name="wallet" size="md" /></span>
        <div><strong>Price pending</strong><p className="n-overview__quiet">Complete costing to see the selling price.</p></div>
      </div> : <div className="n-overview__price">
        <span className="n-overview__price-icon"><Icon name="wallet" size="md" /></span>
        <div><Money size="xl" value={total} /><p className="n-overview__quiet">Total selling price</p></div>
      </div>}
  </OverviewSection>;
}

function travellerType({ category, age }: Traveller) {
  if (category === "Infant" && age === 0) return "Infant, under 1 year";
  return category === "Adult" || age < 0 ? category : `${category}, ${countLabel(age, "year")}`;
}

function FamilyTravellers({ families }: { families: ReturnType<typeof proposalFamilyItems> }) {
  return <section className="n-overview__family-travellers" aria-label="Families">
    <ul role="list">
      {families.map(({ id, label, groups, value, meta }) => <li key={id} className="n-overview__family">
        <header><h3>{label}</h3><span>{value}</span></header>
        {groups.length > 0 ? <ul className="n-overview__family-people" role="list" aria-label={`Travellers in ${label}`}>
          {groups.map(({ key, travellers, bedding }) => <li key={key}>
            <span>{travellers}</span>
            {bedding && <span className="n-overview__family-bedding">{bedding}</span>}
          </li>)}
        </ul> : <p className="n-overview__quiet">{meta}</p>}
      </li>)}
    </ul>
  </section>;
}

function Travellers({ proposal, party }: { proposal: OperationalProposal; party: ReturnType<typeof partyOverview> }) {
  const { total, named, groups } = party;
  const families = proposalFamilyItems(proposal);
  const lead = named.find(({ name }) => name.trim().toLowerCase() === proposal.client.trim().toLowerCase());
  const categoryCounts = groups.filter((group) => group.total > 0).map(({ category, plural, total: count }) =>
    countLabel(count, category.toLowerCase(), plural));
  const otherNamed = named.filter(({ id }) => id !== lead?.id);
  return <OverviewSection title="Travellers"
    actions={total > 0 && <span className="n-overview__party-total">{countLabel(total, "traveller")}</span>}>
    {families.length > 0 ? isVariantAK() ? <FamilyTravellers families={families} />
      : <ItemList items={families} role="region" aria-label="Families" /> : total > 0 && <ul className="n-overview__traveller-counts" aria-label="Traveller categories" role="list">
      {categoryCounts.map((category) => <li key={category}>{category}</li>)}
    </ul>}
    <LeadContact proposal={proposal} lead={lead} />
    {isVariantQ() ? null : total === 0 ? <EmptyState size="sm" icon="users" title="No travellers added" /> :
      <ItemList items={[
        ...otherNamed.map((person) => ({
          id: person.id,
          label: <span className="n-overview__person"><Avatar name={person.name} size="sm" aria-hidden="true" />{person.name}</span>,
          value: travellerType(person),
        })),
        ...groups.filter(({ unnamed }) => unnamed > 0).map(({ category, plural, unnamed }) => ({
          id: `unnamed-${category}`,
          icon: "user" as const,
          label: countLabel(unnamed, category, `${plural[0].toUpperCase()}${plural.slice(1)}`),
          value: unnamed === 1 ? "Name pending" : "Names pending",
        })),
      ]} />
    }
  </OverviewSection>;
}

function LeadContact({ proposal, lead }: { proposal: OperationalProposal; lead?: Traveller }) {
  const name = proposal.client.trim();
  const saved = proposal.l?.customerContact ?? proposal.requirements;
  const contact = publicCustomerContact({ name: name || "Lead traveller", email: saved?.email, phone: saved?.phone });
  const hasDetails = contact?.email || contact?.phone;
  return <div className="n-overview__lead">
    <h3>Lead traveller contact</h3>
    {name ? <div className="n-overview__contact">
      <Avatar name={name} size="md" aria-hidden="true" />
      <div className="n-overview__lead-copy">
        <div className="n-overview__lead-name"><strong>{name}</strong>{lead && <span className="n-overview__quiet">{travellerType(lead)}</span>}</div>
        {hasDetails ? <div className="n-overview__contact-links">
          {contact.phone && <TextLink href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}><IconText icon="phone">{contact.phone}</IconText></TextLink>}
          {contact.email && <TextLink href={`mailto:${contact.email}`}><IconText icon="mail">{contact.email}</IconText></TextLink>}
        </div> : <p className="n-overview__quiet">No phone or email saved</p>}
      </div>
    </div> : <p className="n-overview__quiet">No lead traveller added</p>}
  </div>;
}

export function NOverview({ proposal, disabled, onItinerary, onCosting, onEditRequirements }: {
  proposal: OperationalProposal;
  disabled: boolean;
  onItinerary: () => void;
  onCosting: () => void;
  onEditRequirements: () => void;
}) {
  const party = partyOverview(proposal);
  const independentColumns = isVariantQ();
  const requirements = <TripRequirements proposal={proposal} travellers={party.total} disabled={disabled}
    onEdit={onEditRequirements} />;
  const travellers = <Travellers proposal={proposal} party={party} />;
  const itinerary = <ItinerarySummary proposal={proposal} onItinerary={onItinerary} />;
  const pricing = <ProposalPrice proposal={proposal} onCosting={onCosting} />;

  // Retain the Overview's existing column proportions and give each stack its own height in Q.
  return <section className="n-overview" aria-label="Proposal overview" data-compact={independentColumns || undefined}>
    <div className="n-overview__columns">
      {independentColumns ? <>
        <div className="n-overview__stack">{requirements}{itinerary}</div>
        <div className="n-overview__stack">{travellers}{pricing}</div>
      </> : <>{requirements}{travellers}{itinerary}{pricing}</>}
    </div>
  </section>;
}
