import { useId, type ReactNode } from "react";
import { DateText, EmptyState, Icon } from "@paryatech/ui";
import { createFormatters } from "@paryatech/format";
import { addDays } from "../supply/dates";
import type { PlannerDay, PlannerProposal } from "./direction-model";
import "./route-story.css";

type DatedDay = { day: PlannerDay; index: number };
type Stop = { key: string; name: string; nights: number; days: DatedDay[] };
const format = createFormatters();

function stopsFor(proposal: PlannerProposal): Stop[] {
  const days = proposal.days.map((day, index) => ({ day, index }));
  const stops: Stop[] = [];
  let next = 0;
  for (const stop of proposal.route?.stops ?? []) {
    const assigned = days.slice(next, next + stop.nights);
    next += stop.nights;
    if (assigned.length) {
      stops.push({ key: `stop-${stop.id}`, name: stop.city, nights: assigned.length, days: assigned });
    }
  }
  if (next < days.length) {
    const remaining = days.slice(next);
    const name = stops.length
      ? (remaining.length === 1 ? "Departure day" : "Final days")
      : proposal.destination || "Your trip";
    stops.push({ key: "remaining", name, nights: 0, days: remaining });
  }
  return stops;
}

function StopDates({ stop, start }: { stop: Stop; start: string }) {
  const first = stop.days[0].index;
  const offset = stop.nights || stop.days.length - 1;
  const from = addDays(start, first);
  return offset > 0
    ? <span>{format.dateRange(from, addDays(start, first + offset))}</span>
    : <DateText value={from} />;
}

function nightCount(nights: number) {
  return `${nights} ${nights === 1 ? "night" : "nights"}`;
}

export function RouteStory({ proposal, id, photoForDay, renderServices }: {
  proposal: PlannerProposal;
  id: string;
  photoForDay: (day: PlannerDay) => { src: string } | undefined;
  renderServices: (day: PlannerDay) => ReactNode;
}) {
  const uid = useId();
  const stops = stopsFor(proposal);
  const overnight = stops.filter(({ nights }) => nights > 0);
  if (!stops.length) return <EmptyState size="sm" title="Itinerary to come" />;

  return (
    <>
      {overnight.length > 0 && (
        <nav className="route-story__overview" aria-label="Overnight stops">
          <ul>
            {overnight.map((stop, index) => {
              const activity = stop.days.flatMap(({ day }) => day.services)
                .find(({ type, image }) => type === "Experience" && image);
              const photo = activity ? { src: activity.image }
                : stop.days.map(({ day }) => photoForDay(day)).find(Boolean);
              return <li key={stop.key}>
                <a className="route-story__stop-link" href={`#${uid}-${index}`}>
                  {photo && <div className="route-story__stop-media">
                    <img src={photo.src} alt="" decoding="async"
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                  </div>}
                  <div className="route-story__stop-summary">
                    <div>
                      <strong>{stop.name}</strong>
                      <span><StopDates stop={stop} start={proposal.start} /> · {nightCount(stop.nights)}</span>
                    </div>
                    <Icon name="arrow-right" />
                  </div>
                </a>
              </li>;
            })}
          </ul>
        </nav>
      )}
      <section id={id} className="route-story__itinerary" aria-labelledby={`${uid}-title`}>
        <h2 id={`${uid}-title`}>Itinerary by stop</h2>
        {stops.map((stop, stopIndex) => (
          <section className="route-story__stop" key={stop.key} id={`${uid}-${stopIndex}`}
            tabIndex={-1} aria-labelledby={`${uid}-${stopIndex}-title`}>
            <header className="route-story__stop-label">
              <span className="route-story__pin"><Icon name={stop.nights ? "map-pin" : "route"} /></span>
              <div>
                <h3 id={`${uid}-${stopIndex}-title`}>{stop.name}</h3>
                <p><StopDates stop={stop} start={proposal.start} /></p>
                {stop.nights > 0 && <p>{nightCount(stop.nights)}</p>}
              </div>
            </header>
            <div className="route-story__days">
              {stop.days.map(({ day, index }, dayIndex) => (
                <details key={day.id} className="route-story__day" open={dayIndex === 0}>
                  <summary>
                    <span className="route-story__day-number">Day {index + 1}</span>
                    <strong>{day.title || day.location || "Your plans"}</strong>
                    <Icon name="chevron-down" />
                  </summary>
                  <div className="route-story__day-content">
                    <p className="route-story__day-meta">
                      <DateText value={addDays(proposal.start, index)} />
                      {day.location && day.location !== stop.name && <span><Icon name="map-pin" size="sm" />{day.location}</span>}
                    </p>
                    {day.description && <p>{day.description}</p>}
                    {renderServices(day)}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </section>
    </>
  );
}
