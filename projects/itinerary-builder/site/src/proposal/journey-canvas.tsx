import { Button, Icon, IconButton } from "../../../src/index";
import {
  dayDate,
  money,
  serviceTypes,
  type Proposal,
  type Service,
} from "./model";

export function JourneyCanvas({
  proposal: p,
  advanced,
  onAddDay,
  onAddService,
  onEditService,
  onEditDay,
  onDeleteDay,
  onMoveDay,
}: {
  proposal: Proposal;
  advanced: boolean;
  onAddDay: () => void;
  onAddService: (day: number, type: string) => void;
  onEditService: (day: number, service: Service) => void;
  onEditDay: (day: number) => void;
  onDeleteDay: (day: number) => void;
  onMoveDay: (day: number) => void;
}) {
  return (
    <section className="ps-canvas" aria-label="Journey canvas">
      <div className="ps-canvas-heading">
        <div>
          <h2>The whole journey, in one place.</h2>
          <p>
            Build across days. Spot the gaps. Make room for something special.
          </p>
        </div>
        <Button leadingIcon="plus" onClick={onAddDay}>
          Add day
        </Button>
      </div>
      <div className="ps-canvas-route">
        <Icon name="route" />
        {p.days.map((day, i) => (
          <span key={day.id}>
            <strong>{day.location}</strong>
            <small>Day {i + 1}</small>
            {i < p.days.length - 1 && <Icon name="arrow-right" size="sm" />}
          </span>
        ))}
      </div>
      <div className="ps-canvas-scroll">
        <div className="ps-canvas-columns">
          {p.days.map((day, index) => (
            <article
              className="ps-canvas-day"
              key={day.id}
              aria-label={`Day ${index + 1}: ${day.location}`}
            >
              <header>
                <div className="ps-row">
                  <span className="ps-canvas-date">
                    Day {index + 1} <span>{dayDate(p, index)}</span>
                  </span>
                  <div className="ps-actions">
                    <IconButton
                      icon="pencil"
                      variant="ghost"
                      aria-label={`Edit day ${index + 1}`}
                      onClick={() => onEditDay(index)}
                    />
                    <IconButton
                      icon="arrow-left"
                      variant="ghost"
                      aria-label={`Move day ${index + 1} earlier`}
                      disabled={index === 0}
                      onClick={() => onMoveDay(index)}
                    />
                    <IconButton
                      icon="trash"
                      variant="ghost"
                      aria-label={`Delete day ${index + 1}`}
                      disabled={p.days.length === 1}
                      onClick={() => onDeleteDay(index)}
                    />
                  </div>
                </div>
                <h3>{day.title}</h3>
                <p>
                  <Icon name="map-pin" size="xs" />
                  {day.location}
                </p>
              </header>
              <div className="ps-canvas-service-list">
                {day.services.map((service) => (
                  <article className="ps-canvas-service" key={service.id}>
                    {advanced && service.image && (
                      <img src={service.image} alt="" />
                    )}
                    <div>
                      <div className="ps-row">
                        <span>
                          <Icon
                            name={
                              serviceTypes.find((t) => t.name === service.type)
                                ?.icon || "ticket"
                            }
                            size="sm"
                          />
                          {service.type}
                        </span>
                        <time>{service.time}</time>
                      </div>
                      <h4>
                        <button
                          className="ps-canvas-service-title"
                          onClick={() => onEditService(index, { ...service })}
                          aria-label={`Edit ${service.title}`}
                        >
                          {service.title}
                          <Icon name="pencil" size="xs" />
                        </button>
                      </h4>
                      {service.vendorName && (
                        <span className="ps-service-vendor">
                          <Icon name="building" size="xs" />
                          {service.vendorName}
                        </span>
                      )}
                      {advanced && <p>{service.description}</p>}
                      <footer>
                        <span>
                          {service.optional
                            ? "Optional"
                            : `${p.travelers} travelers`}
                        </span>
                        <strong>{money(service.price)}</strong>
                      </footer>
                    </div>
                  </article>
                ))}
                {day.services.length === 0 && (
                  <div className="ps-canvas-empty">
                    <Icon name="sun" />
                    <h4>A little room for possibility.</h4>
                    <p>Add the first moment of this day.</p>
                  </div>
                )}
              </div>
              <div className="ps-canvas-add">
                <span>Add to day {index + 1}</span>
                <div>
                  {serviceTypes.slice(0, 3).map((type) => (
                    <button
                      key={type.name}
                      onClick={() => onAddService(index, type.name)}
                    >
                      <Icon name={type.icon} size="sm" />
                      {type.name}
                    </button>
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  fullWidth
                  leadingIcon="plus"
                  onClick={() => onAddService(index, "Extra")}
                >
                  Another service
                </Button>
              </div>
              <footer className="ps-canvas-day-total">
                <span>{day.services.length} services</span>
                <strong>
                  {money(
                    day.services
                      .filter((s) => !s.optional)
                      .reduce((sum, s) => sum + s.price, 0),
                  )}
                </strong>
              </footer>
            </article>
          ))}
          <button className="ps-canvas-new-day" onClick={onAddDay}>
            <Icon name="plus" />
            <span>Add another day</span>
          </button>
        </div>
      </div>
    </section>
  );
}
