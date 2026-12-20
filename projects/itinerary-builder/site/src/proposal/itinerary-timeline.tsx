import { useRef, useState, type ReactNode } from "react";
import {
  Button,
  Icon,
  IconButton,
  Menu,
  type IconName,
} from "../../../src/index";
import {
  dateAt,
  dateLabel,
  kindFor,
  modeFor,
  type PlannerDay,
} from "./direction-model";
import { serviceTypes, type Service } from "./model";
import {
  factsFor,
  operations,
  type OperationalProposal,
} from "./operations-model";
import "./itinerary-timeline.css";

const serviceIcon = (type: string): IconName =>
  type === "Visa"
    ? "passport"
    : serviceTypes.find((v) => v.name === type)?.icon || "ticket";
type Props = {
  routeSummary?: ReactNode;
  p: OperationalProposal;
  onDetails: () => void;
  onAddDay: () => void;
  onEditDay: (d: PlannerDay) => void;
  onAddService: (d: PlannerDay) => void;
  onEditService: (d: PlannerDay, s: Service) => void;
  onRemoveDay: (d: PlannerDay) => void;
  onRemoveService: (d: PlannerDay, s: Service) => void;
  onMoveService: (d: PlannerDay, s: Service, direction: number) => void;
  onBanner: (d: PlannerDay) => void;
  onRemoveBanner: (d: PlannerDay) => void;
  onServiceImage: (d: PlannerDay, s: Service) => void;
  onCosting: () => void;
  onBack: () => void;
};

function ServiceImage({ s }: { s: Service }) {
  const [failed, setFailed] = useState("");
  return (
    <div className="pj-service-image">
      {s.image && failed !== s.image ? (
        <img
          src={s.image}
          alt=""
          loading="lazy"
          onError={() => setFailed(s.image)}
        />
      ) : (
        <div>
          <Icon name={serviceIcon(s.type)} size="xl" />
          <span>
            {s.image
              ? "Image unavailable"
              : s.type === "Stay"
                ? "Accommodation"
                : s.type}
          </span>
        </div>
      )}
    </div>
  );
}
function Banner({
  day,
  index,
  children,
}: {
  day: PlannerDay;
  index: number;
  children: ReactNode;
}) {
  const [failed, setFailed] = useState("");
  return (
    <div className={`pj-day-overview${day.image ? " has-banner" : ""}`}>
      {day.image && failed !== day.image ? (
        <div className="pj-banner" aria-label={`Day ${index + 1} banner`}>
          <img
            src={day.image}
            alt={`${day.location || "Destination"} banner for day ${index + 1}`}
            onError={() => setFailed(day.image || "")}
          />
        </div>
      ) : null}
      {day.image && failed === day.image ? (
        <div className="pj-banner-fallback">
          <Icon name="image" size="xl" />
          <p>Banner unavailable. Choose another image.</p>
        </div>
      ) : null}
      {children}
    </div>
  );
}
function ServiceStep({
  p,
  day,
  dayIndex,
  service,
  index,
  disabled,
  onEdit,
  onImage,
  onRemove,
  onMove,
}: {
  p: OperationalProposal;
  day: PlannerDay;
  dayIndex: number;
  service: Service;
  index: number;
  disabled: boolean;
  onEdit: () => void;
  onImage: () => void;
  onRemove: () => void;
  onMove: (direction: number) => void;
}) {
  const f = factsFor(p, service, dayIndex + 1);
  const details = [
    f.roomType,
    f.mealPlan,
    f.pickup && `From ${f.pickup}`,
    f.dropoff && `To ${f.dropoff}`,
    f.endDay !== f.startDay && `Day ${f.startDay}–${f.endDay}`,
  ].filter(Boolean);
  return (
    <li className="pj-step">
      <div className="pj-step-marker" aria-hidden="true">
        <span>{String(index + 1).padStart(2, "0")}</span>
        <i />
      </div>
      <article
        className="pj-service"
        aria-label={service.title}
        id={`pj-service-${service.id}`}
        tabIndex={-1}
      >
        <ServiceImage s={service} />
        <div className="pj-service-content">
          <div className="pj-service-meta">
            <span className="pj-service-type">
              <Icon name={serviceIcon(service.type)} size="sm" />
              {service.type === "Stay"
                ? "Hotel"
                : service.type === "Experience"
                  ? "Activity"
                  : service.type}
            </span>
            {service.optional ? (
              <span className="pj-optional">Optional</span>
            ) : null}
            {service.time ? (
              <span className="pj-time">
                <Icon name="clock" size="sm" />
                <time>{service.time}</time>
              </span>
            ) : (
              <span className="pj-time">Time to be confirmed</span>
            )}
          </div>
          <h4>{service.title || "Untitled service"}</h4>
          <p className="pj-vendor">
            <Icon name="building" size="sm" />
            {service.vendorName || "Custom arrangement · no vendor assigned"}
          </p>
          <p className="pj-description">
            {service.description ||
              "Add a description so your traveler knows what to expect."}
          </p>
          {details.length ? (
            <ul className="pj-service-facts">
              {details.map((detail, i) => (
                <li key={i}>{detail}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="pj-service-actions">
          <Button
            leadingIcon="pencil"
            disabled={disabled}
            aria-label={`Edit service: ${service.title}`}
            onClick={onEdit}
          >
            Edit service
          </Button>
          <Button
            leadingIcon="image"
            variant="ghost"
            disabled={disabled}
            aria-label={`Change image for ${service.title}`}
            onClick={onImage}
          >
            Image
          </Button>
          <div
            className="pj-step-order"
            role="group"
            aria-label={`Order ${service.title}`}
          >
            <IconButton
              icon="arrow-up"
              variant="ghost"
              disabled={disabled || index === 0}
              aria-label={`Move ${service.title} earlier`}
              onClick={() => onMove(-1)}
            />
            <IconButton
              icon="arrow-down"
              variant="ghost"
              disabled={disabled || index === day.services.length - 1}
              aria-label={`Move ${service.title} later`}
              onClick={() => onMove(1)}
            />
            <span>Step {index + 1}</span>
          </div>
          <Button
            leadingIcon="trash"
            variant="ghost"
            className="pj-remove"
            disabled={disabled}
            aria-label={`Remove service: ${service.title}`}
            onClick={onRemove}
          >
            Remove
          </Button>
        </div>
      </article>
    </li>
  );
}

export default function ItineraryTimeline({
  p,
  routeSummary,
  onDetails,
  onAddDay,
  onEditDay,
  onAddService,
  onEditService,
  onRemoveDay,
  onRemoveService,
  onMoveService,
  onBanner,
  onRemoveBanner,
  onServiceImage,
  onCosting,
  onBack,
}: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [announcement, setAnnouncement] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const trip = kindFor(p) === "Trip",
    disabled = operations(p).archived;
  const allCollapsed = p.days.every((d) => collapsed.has(d.id));
  const toggle = (id: string) =>
    setCollapsed((value) => {
      const next = new Set(value);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const jump = (id: string) => {
    const heading = document.getElementById(`pj-day-title-${id}`);
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
    heading?.focus({ preventScroll: true });
  };
  return (
    <section className="pj-itinerary" aria-label="Itinerary builder">
      <header className="pj-builder-header">
        <div>
          <h2>{trip ? "Build the journey" : "Your service arrangements"}</h2>
          <p>
            <span>
              <Icon name="calendar" />
              {dateLabel(p.start)}
              {trip
                ? ` – ${dateLabel(dateAt(p.start, p.days.length - 1))}`
                : ""}
            </span>
            <span>
              <Icon name="map-pin" />
              {p.destination}
            </span>
          </p>
        </div>
        <div>
          <Button leadingIcon="sliders" onClick={onDetails} disabled={disabled}>
            Trip details
          </Button>
          {trip ? (
            <Button
              leadingIcon="plus"
              variant="primary"
              onClick={onAddDay}
              disabled={disabled || p.days.length >= 60}
            >
              Add day
            </Button>
          ) : null}
        </div>
      </header>
      <div className="pj-itinerary-body" ref={scroll}>
        <div className="pj-content">
          {routeSummary}
          <div className="pj-itinerary-guide">
            <div>
              <Icon name="route" />
              <p>
                {modeFor(p) === "Simple"
                  ? "Shape each day's story, then add the arrangements below."
                  : "A day-by-day story, with every arrangement in order."}
              </p>
            </div>
            <Button
              variant="ghost"
              onClick={() =>
                setCollapsed(
                  allCollapsed ? new Set() : new Set(p.days.map((d) => d.id)),
                )
              }
              leadingIcon={allCollapsed ? "chevron-down" : "chevron-up"}
            >
              {allCollapsed ? "Expand all days" : "Collapse all days"}
            </Button>
          </div>
          {trip && p.days.length > 1 ? (
            <nav
              className="pj-day-navigation"
              aria-label="Jump to itinerary day"
            >
              {p.days.map((d, i) => (
                <button key={d.id} onClick={() => jump(d.id)}>
                  <span>Day {i + 1}</span>
                  {d.location || "Place to add"}
                </button>
              ))}
            </nav>
          ) : null}
          <div className="pj-days">
            {p.days.map((day, dayIndex) => (
              <article
                className="pj-day"
                key={day.id}
                aria-labelledby={`pj-day-title-${day.id}`}
              >
                <div className="pj-day-card">
                  <Banner day={day} index={dayIndex}>
                    <header className="pj-day-header">
                      <div className="pj-day-index" aria-hidden="true">
                        <span>Day</span>
                        <strong>{String(dayIndex + 1).padStart(2, "0")}</strong>
                      </div>
                      <div className="pj-day-context">
                        <span className="pj-day-date">
                          Day {dayIndex + 1}
                          <span>·</span>
                          {dateLabel(dateAt(p.start, dayIndex))}
                        </span>
                        <h3 id={`pj-day-title-${day.id}`} tabIndex={-1}>
                          {day.location || "Choose a destination"}
                        </h3>
                        <p>{day.title || "Give this day a title"}</p>
                      </div>
                      <div
                        className="pj-overview-services"
                        role="group"
                        aria-label={`Service types for day ${dayIndex + 1}`}
                      >
                        {day.services.map((s) => (
                          <button
                            type="button"
                            className="pj-overview-service"
                            key={s.id}
                            aria-label={`Go to ${s.type} service: ${s.title}`}
                            onClick={() => {
                              setCollapsed((previous) => {
                                const next = new Set(previous);
                                next.delete(day.id);
                                return next;
                              });
                              requestAnimationFrame(() => {
                                const target = document.getElementById(
                                  `pj-service-${s.id}`,
                                );
                                target?.scrollIntoView({
                                  block: "nearest",
                                  behavior: "instant",
                                });
                                target?.focus({ preventScroll: true });
                              });
                            }}
                          >
                            <span
                              className="pj-overview-icon"
                              data-type={s.type}
                            >
                              <Icon name={serviceIcon(s.type)} size="lg" />
                              {s.vendorName ? (
                                <i title="Vendor attached">
                                  <Icon name="briefcase" size="xs" />
                                </i>
                              ) : null}
                            </span>
                            <strong className="pj-overview-service-title">
                              {s.title || "Untitled service"}
                            </strong>
                            <small>
                              {s.time ? `${s.time} · ` : ""}
                              {s.type}
                            </small>
                          </button>
                        ))}
                        <button
                          type="button"
                          className="pj-overview-add"
                          disabled={disabled}
                          aria-label={`Add service from day ${dayIndex + 1} overview`}
                          onClick={() => onAddService(day)}
                        >
                          <span className="pj-overview-icon">
                            <Icon name="plus" size="lg" />
                          </span>
                          <strong>Add service</strong>
                        </button>
                      </div>
                    </header>
                  </Banner>
                  <div className="pj-day-actions">
                    {!day.image ? (
                      <Button
                        id={`pj-banner-add-${day.id}`}
                        leadingIcon="image"
                        onClick={() => onBanner(day)}
                        disabled={disabled}
                        aria-label={`Add banner for day ${dayIndex + 1}`}
                      >
                        Add banner
                      </Button>
                    ) : (
                      <>
                        <Button
                          leadingIcon="image"
                          onClick={() => onBanner(day)}
                          disabled={disabled}
                          aria-label={`Change banner for day ${dayIndex + 1}`}
                        >
                          Change banner
                        </Button>
                        <Button
                          leadingIcon="trash"
                          onClick={() => onRemoveBanner(day)}
                          disabled={disabled}
                          aria-label={`Remove banner from day ${dayIndex + 1}`}
                        >
                          Remove banner
                        </Button>
                      </>
                    )}
                    <Button
                      leadingIcon="pencil"
                      onClick={() => onEditDay(day)}
                      disabled={disabled}
                      aria-label={`Edit day ${dayIndex + 1}`}
                    >
                      Edit day
                    </Button>
                    <Menu
                      label={`Day ${dayIndex + 1} options`}
                      trigger={
                        <IconButton
                          icon="more-horizontal"
                          variant="ghost"
                          aria-label={`Day ${dayIndex + 1} options`}
                        />
                      }
                      items={[
                        {
                          id: "edit",
                          label: "Edit day & position",
                          icon: "pencil",
                          disabled,
                          onSelect: () => onEditDay(day),
                        },
                        {
                          id: "banner",
                          label: day.image ? "Change banner" : "Add banner",
                          icon: "image",
                          disabled,
                          onSelect: () => onBanner(day),
                        },
                        {
                          id: "remove",
                          label: "Remove day",
                          icon: "trash",
                          danger: true,
                          disabled,
                          onSelect: () => onRemoveDay(day),
                        },
                      ]}
                    />
                  </div>
                  <div
                    hidden={collapsed.has(day.id)}
                    className="pj-day-content"
                    id={`pj-day-content-${day.id}`}
                  >
                    {day.description ? (
                      <p className="pj-day-description">{day.description}</p>
                    ) : null}
                    <div className="pj-services-heading">
                      <h4>
                        {day.services.length
                          ? `${day.services.length} arrangement${day.services.length === 1 ? "" : "s"}`
                          : "Plan this day"}
                      </h4>
                      <span>
                        {day.services.length
                          ? "In itinerary order"
                          : "Add your first service to get started"}
                      </span>
                    </div>
                    {day.services.length ? (
                      <ol
                        className="pj-service-list"
                        aria-label={`Services for day ${dayIndex + 1}`}
                      >
                        {day.services.map((service, index) => (
                          <ServiceStep
                            key={service.id}
                            p={p}
                            day={day}
                            dayIndex={dayIndex}
                            service={service}
                            index={index}
                            disabled={disabled}
                            onEdit={() => onEditService(day, service)}
                            onImage={() => onServiceImage(day, service)}
                            onRemove={() => onRemoveService(day, service)}
                            onMove={(direction) => {
                              onMoveService(day, service, direction);
                              setAnnouncement(
                                `${service.title} moved to step ${index + direction + 1} on day ${dayIndex + 1}`,
                              );
                            }}
                          />
                        ))}
                      </ol>
                    ) : (
                      <div className="pj-empty-day">
                        <span>
                          <Icon name="compass" size="lg" />
                        </span>
                        <div>
                          <strong>A little space for what comes next</strong>
                          <p>
                            Add a hotel, transfer, activity, flight, or a custom
                            arrangement.
                          </p>
                        </div>
                      </div>
                    )}
                    <button
                      id={`pj-add-service-${day.id}`}
                      type="button"
                      className="pj-add-service"
                      disabled={disabled}
                      aria-label={`Add service to day ${dayIndex + 1}`}
                      onClick={() => onAddService(day)}
                    >
                      <Icon name="plus" />
                      <span>Add service</span>
                      <small>
                        {day.services.length
                          ? "Continue the day's story"
                          : "Choose from vendors or add your own"}
                      </small>
                    </button>
                  </div>
                  <footer className="pj-day-footer">
                    <button
                      type="button"
                      onClick={() => toggle(day.id)}
                      aria-expanded={!collapsed.has(day.id)}
                      aria-controls={`pj-day-content-${day.id}`}
                    >
                      <Icon
                        name={
                          collapsed.has(day.id) ? "chevron-down" : "chevron-up"
                        }
                      />
                      {collapsed.has(day.id)
                        ? `Show day ${dayIndex + 1} details`
                        : `Hide day ${dayIndex + 1} details`}
                    </button>
                    <Button
                      variant="ghost"
                      leadingIcon="trash"
                      className="pj-remove"
                      onClick={() => onRemoveDay(day)}
                      disabled={disabled}
                      aria-label={`Remove day ${dayIndex + 1}`}
                    >
                      Remove day
                    </Button>
                  </footer>
                </div>
              </article>
            ))}
          </div>
          {trip ? (
            <button
              className="pj-add-day"
              id="pj-add-day"
              onClick={onAddDay}
              disabled={disabled || p.days.length >= 60}
            >
              <Icon name="plus" />
              <span>Add another day</span>
              <small>{dateLabel(dateAt(p.start, p.days.length))}</small>
            </button>
          ) : null}
        </div>
      </div>
      <footer className="pj-workspace-footer">
        <span>
          <Icon name="check-circle" />
          Changes save locally as you work
        </span>
        <div>
          <Button leadingIcon="arrow-left" onClick={onBack}>
            Back to queries
          </Button>
          <Button
            variant="primary"
            trailingIcon="arrow-right"
            onClick={onCosting}
          >
            Continue to costing
          </Button>
        </div>
      </footer>
      <span className="pt-sr-only" role="status">
        {announcement}
      </span>
    </section>
  );
}
