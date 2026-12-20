import { useId, useRef } from "react";
import { Button, Icon } from "../../../src/index";
import { dayDate, money } from "./model";
import {
  amountFor,
  dateAt,
  dateLabel,
  imageFor,
  kindFor,
  modeFor,
  type PlannerProposal,
} from "./direction-model";

export function OperationsDocument({
  p,
  compact = false,
  onDecision,
  onRequestChanges,
  priceComplete = true,
  viewport = "mobile",
}: {
  p: PlannerProposal;
  compact?: boolean;
  priceComplete?: boolean;
  viewport?: "mobile" | "desktop";
  onDecision?: (decision: "Accepted" | "Declined") => void;
  onRequestChanges?: () => void;
}) {
  const trip = kindFor(p) === "Trip";
  const detailed = true;
  const prefix = useId();
  const terms = useRef<HTMLElement>(null);
  const days = useRef<(HTMLElement | null)[]>([]);
  return (
    <article
      className={`pe-travel-document ${compact ? "is-compact" : ""}${viewport === "desktop" ? " pe-document-desktop" : ""}`}
    >
      <div className="pe-travel-brand">
        <span>
          <Icon name="map-pinned" />
          Wanderlust
        </span>
        <small>Prepared for {p.client}</small>
      </div>
      <header className={`pe-travel-hero ${p.cover ? "has-cover" : ""}`}>
        {p.cover ? (
          <img src={p.cover} alt={p.destination} fetchPriority="high" />
        ) : (
          <div className="pe-travel-hero-placeholder">
            <Icon name={trip ? "route" : "ticket"} size="xl" />
          </div>
        )}
        <div className="pe-hero-copy">
          <span className="pe-trip-label">
            <Icon name={trip ? "map-pin" : "ticket"} />
            {p.destination}
          </span>
          <h1>{p.title}</h1>
          <p>
            {dateLabel(p.start)}
            {trip ? ` — ${dateLabel(dateAt(p.start, p.days.length - 1))}` : ""}
          </p>
          <div>
            <span>
              <Icon name="users" />
              {p.travelers} travelers
            </span>
            <span>
              <Icon name="calendar" />
              {trip
                ? `${p.days.length} days, ${Math.max(0, p.days.length - 1)} nights`
                : kindFor(p)}
            </span>
          </div>
        </div>
      </header>
      <section className="pe-travel-welcome">
        <div>
          <span className="pe-travel-avatar">W</span>
          <div>
            <strong>Your journey, thoughtfully planned.</strong>
            <small>By your team at Wanderlust Travel</small>
          </div>
          <Icon name="heart" />
        </div>
        {p.intro ? (
          <p>{p.intro}</p>
        ) : (
          <p>
            {trip
              ? "A little discovery, a little downtime, and a journey shaped around you. Explore the days we've put together below."
              : "Your arrangements, inclusions, and price, in one place. Take a look and let us know when you're ready."}
          </p>
        )}
        <div className="pe-travel-promises">
          <span>
            <Icon name="check-circle" />
            Clear inclusions
          </span>
          <span>
            <Icon name="users" />
            Personal travel support
          </span>
        </div>
      </section>
      <div className="pe-trip-section-heading">
        <div>
          <span>{trip ? "Your itinerary" : "Your arrangements"}</span>
          <h2>
            {trip
              ? "Every day, something to look forward to."
              : "The details, taken care of."}
          </h2>
        </div>
        <Icon name={trip ? "route" : "ticket"} size="lg" />
      </div>
      {trip ? (
        <nav className="pe-travel-day-nav" aria-label="Jump to itinerary day">
          {p.days.map((d, i) => (
            <a
              key={d.id}
              href={`#${prefix}-day-${i}`}
              onClick={(e) => {
                e.preventDefault();
                days.current[i]?.scrollIntoView({
                  block: "start",
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              Day {i + 1}
              <span>{d.location || "Explore"}</span>
            </a>
          ))}
        </nav>
      ) : null}
      <div className="pe-travel-days">
        {p.days.map((d, i) => (
          <section
            className="pe-travel-day"
            id={`${prefix}-day-${i}`}
            ref={(element) => {
              days.current[i] = element;
            }}
            key={d.id}
          >
            <div className="pe-travel-day-title">
              <span>
                {trip ? `Day ${String(i + 1).padStart(2, "0")}` : kindFor(p)}
              </span>
              <small>
                {dayDate(p, i)}
                {d.location ? ` · ${d.location}` : ""}
              </small>
            </div>
            <h2>{d.title || d.location || "Your travel arrangements"}</h2>
            {imageFor(d) &&
            (!detailed || !d.services.some((s) => s.image === imageFor(d))) ? (
              <img
                className="pe-day-destination"
                src={imageFor(d)}
                alt={d.location}
                loading="lazy"
              />
            ) : null}
            {detailed && d.description ? (
              <p className="pe-day-description">{d.description}</p>
            ) : null}
            {detailed ? (
              <div className="pe-travel-services">
                {d.services.map((s) => (
                  <section
                    className={`pe-travel-service layout-${s.layout}`}
                    key={s.id}
                  >
                    {s.image && s.layout !== "text" ? (
                      <img src={s.image} alt={s.title} loading="lazy" />
                    ) : null}
                    <div className="pe-service-copy">
                      <div>
                        <span>
                          <Icon name="clock" />
                          {s.time}
                        </span>
                        <span>{s.type}</span>
                        {s.optional ? (
                          <span>
                            {(s as typeof s & { pricePending?: boolean })
                              .pricePending
                              ? "Optional - price on request"
                              : `Optional +${money(s.price)}`}
                          </span>
                        ) : null}
                      </div>
                      <h3>{s.title}</h3>
                      <p>{s.description}</p>
                    </div>
                  </section>
                ))}
                {d.services.length === 0 ? (
                  <div className="pe-free-time">
                    <Icon name="sun" />
                    <p>A little room to explore at your own pace.</p>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="pe-simple-place">
                <Icon name="map-pin" />
                {d.location}
              </div>
            )}
          </section>
        ))}
      </div>
      {p.inclusions || p.exclusions ? (
        <section className="pe-travel-inclusions">
          <h2>Know exactly what's included.</h2>
          {p.inclusions ? (
            <div>
              <h3>
                <Icon name="check-circle" />
                Included in your proposal
              </h3>
              <ul>
                {p.inclusions
                  .split("\n")
                  .filter(Boolean)
                  .map((text, i) => (
                    <li key={i}>
                      <Icon name="check" />
                      {text}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {p.exclusions ? (
            <details>
              <summary>Not included</summary>
              <ul>
                {p.exclusions
                  .split("\n")
                  .filter(Boolean)
                  .map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
      <section className="pe-travel-quote">
        <span>{priceComplete ? "Your proposal total" : "Draft price"}</span>
        <strong>
          {priceComplete ? money(amountFor(p)) : "Awaiting rates"}
        </strong>
        <p>
          For all {p.travelers} travelers
          {trip ? ` · ${p.days.length} days` : ""}
        </p>
        <div>
          <Icon name="info" />
          <p>
            Review the inclusions and terms below. Your planner will confirm
            availability before you book.
          </p>
        </div>
      </section>
      <section className="pe-travel-terms" ref={terms}>
        <h2>Before you make it official.</h2>
        <details open>
          <summary>Payment & cancellation terms</summary>
          <p>{p.terms}</p>
        </details>
        <span>
          <Icon name="shield-check" />
          Acceptance records your agreement to this proposal. Bookings and
          payment are confirmed separately.
        </span>
      </section>
      <footer className="pe-travel-response">
        {p.revision ? (
          <div className="pe-travel-record" role="status">
            <Icon name="message" size="xl" />
            <h2>Changes requested</h2>
            <p>{p.revision.note}</p>
            <small>{p.revision.name} · Recorded in this browser</small>
          </div>
        ) : null}
        {p.decision ? (
          <div role="status" className="pe-travel-record">
            <Icon
              name={
                p.decision.status === "Accepted" ? "check-circle" : "x-circle"
              }
              size="xl"
            />
            <h2>Proposal {p.decision.status.toLowerCase()}</h2>
            <p>
              {p.decision.name} ·{" "}
              {new Date(p.decision.at).toLocaleDateString("en-IN")}
            </p>
            <small>
              Recorded in this browser. Your agency has not been notified.
            </small>
          </div>
        ) : (
          <>
            <h2>
              {trip
                ? "Shall we make this your next story?"
                : "Ready for the next step?"}
            </h2>
            <p>
              Take a moment to review. When you're happy with the details, let
              us know.
            </p>
            <Button
              variant="primary"
              disabled={compact || !onDecision}
              leadingIcon="check"
              onClick={() => onDecision?.("Accepted")}
            >
              Accept proposal
            </Button>
            <button
              className="pe-decline-link"
              type="button"
              disabled={compact || !onDecision}
              onClick={() => onDecision?.("Declined")}
            >
              Decline proposal
            </button>
            {onRequestChanges ? (
              <Button
                disabled={compact || !onDecision}
                leadingIcon="message"
                onClick={onRequestChanges}
              >
                Request a change
              </Button>
            ) : null}
          </>
        )}
        <small>
          {compact
            ? "Open client preview to try the decision flow."
            : "Local preview. Your response is saved in this browser."}
        </small>
      </footer>
      {!compact ? (
        <div className="pe-mobile-decision-bar">
          <div>
            <small>
              {p.decision ? "Response recorded" : "Total for all travelers"}
            </small>
            <strong>
              {p.decision
                ? p.decision.status
                : priceComplete
                  ? money(amountFor(p))
                  : "Awaiting rates"}
            </strong>
          </div>
          {!p.decision ? (
            <Button
              variant="primary"
              trailingIcon="arrow-right"
              disabled={!onDecision}
              onClick={() => onDecision?.("Accepted")}
            >
              Review & accept
            </Button>
          ) : (
            <Icon name="check-circle" size="lg" />
          )}
          <button
            type="button"
            className="pe-terms-shortcut"
            onClick={() => terms.current?.scrollIntoView({ block: "start" })}
          >
            View terms
          </button>
        </div>
      ) : null}
    </article>
  );
}
