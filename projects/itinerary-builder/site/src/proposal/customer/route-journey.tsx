import { useId, type CSSProperties } from "react";
import { Icon } from "@paryatech/ui";
import { Picture } from "./customer-days";
import type { CustomerItinerary, CustomerVariant } from "./customer-itinerary";
import { isRouteFirst, isVariantJ } from "../variant";
import "./route-journey.css";

type Place = CustomerItinerary["places"][number];

const count = (value: number, one: string, many = one + "s") => `${value} ${value === 1 ? one : many}`;
const days = (from: number, to: number) => from >= to ? `Day ${from}` : `Days ${from}–${to}`;

/** "2 nights" + "Days 1–3" for an overnight stop, "Day visit" + "Day 2" for a stop without a night. */
function stopMeta({ nights, day, dayCount, lastDay }: Place, end = false) {
  if (nights) return { kind: count(nights, "night"), when: days(day, day + nights) };
  // V4 · J: the trip's last stop (the airport or home city) is where it ends, not a visit.
  if (end) return { kind: "Trip ends", when: days(day, Math.max(day, lastDay)) };
  return { kind: dayCount > 1 ? count(dayCount, "day") : "Day visit", when: days(day, Math.max(day, lastDay)) };
}

/** V4 · J: the last stop has no night and is the trip's final day, so it is where the trip ends. */
const endsTrip = (places: Place[]) => {
  const last = places.at(-1);
  return Boolean(isVariantJ() && places.length > 1 && last && !last.nights && last.day === Math.max(...places.map(({ lastDay }) => lastDay)));
};

function routeSummary(trip: CustomerItinerary, places: Place[]) {
  const stays = places.filter(({ nights }) => nights > 0);
  const nights = stays.reduce((total, { nights }) => total + nights, 0);
  const visits = places.length - stays.length - (endsTrip(places) ? 1 : 0);
  return [
    trip.route?.replace(" → ", " to "),
    stays.length ? `${count(nights, "night")} in ${count(stays.length, "place")}` : "",
    visits ? count(visits, "day visit") : "",
  ].filter(Boolean).join(" · ");
}

/**
 * V4 · C route: an ordered journey that reads left to right on wide screens and top to bottom on phones.
 * Overnight stops are full stops with large photos; stops without a night are lighter waypoints.
 * Each template styles the same markup in its own language (route-journey.css).
 */
export function RouteJourney({ trip, variant, title }: { trip: CustomerItinerary; variant: CustomerVariant; title: string }) {
  const id = useId();
  const places = trip.places;
  const columns = places.map(({ nights }) => nights ? "var(--cx-route-stay)" : "var(--cx-route-visit)").join(" ");
  return <section className="cx-places cx-route" data-route={variant} aria-labelledby={id}>
    <div className="cx-bound">
      <header className="cx-route-head">
        <h2 id={id}>{title}</h2>
        <p className={isRouteFirst() ? "cx-route-summary cx-paper" : "cx-route-summary"}>{routeSummary(trip, places)}</p>
      </header>
      <ol className="cx-route-list" style={{ "--cx-route-columns": columns } as CSSProperties}>
        {places.map((place, index) => {
          const { kind, when } = stopMeta(place, index === places.length - 1 && endsTrip(places));
          const visit = !place.nights;
          return <li key={place.name} className="cx-route-stop" data-kind={visit ? "visit" : "stay"}
            data-last={index === places.length - 1 || undefined}>
            <a className="cx-route-link" href={`#day-${place.day}`}>
              <span className="cx-route-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <span className="cx-route-photo">
                {place.picture ? <Picture photos={[place.picture]} index={0} decorative />
                  : <span className="cx-route-art" aria-hidden="true"><Icon name="map-pin" size="lg" /></span>}
              </span>
              <span className="cx-route-dot" aria-hidden="true" />
              <span className="cx-route-copy">
                <strong className="cx-route-name">{place.name}</strong>
                <span className="cx-route-kind">{kind}</span>
                <span className="cx-route-when">{when}</span>
              </span>
            </a>
          </li>;
        })}
      </ol>
    </div>
  </section>;
}
