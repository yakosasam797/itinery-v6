import { useState } from "react";
import { Button, Icon, IconButton } from "../../../src/index";
import { dateAt, dateLabel, type PlannerDay } from "./direction-model";
import { dayDate, money, type Service } from "./model";
import { calculateRate } from "./l-inventory";
import { details, lineAmount, quoteFor, rateState, readiness } from "./l-model";
import type { OperationalProposal } from "./l-types";
import { RouteSummary } from "./proposal-route";
import { BannerDayOverview } from "./banner-day-overview";
import { DayMarker, DayOverview } from "./day-overview";
import { InlineDayTitle } from "./inline-day-title";
import { orderedServices } from "./service-order";

const primaryGroups = [
  { type: "Stay", title: "Hotels", add: "Add hotel", icon: "bed" },
  { type: "Transfer", title: "Transport", add: "Add transport", icon: "car" },
  { type: "Flight", title: "Flights", add: "Add flight", icon: "plane" },
] as const;

export function LSimpleItinerary({
  p,
  disabled,
  onRoute,
  onDay,
  onTitle,
  onAddDay,
  onAdd,
  onEdit,
  onRate,
  onRemove,
  onCosting,
  onPreview,
}: {
  p: OperationalProposal;
  disabled: boolean;
  onRoute: () => void;
  onDay: (day: PlannerDay, cover?: boolean) => void;
  onTitle: (day: PlannerDay, title: string) => void;
  onAddDay: () => void;
  onAdd: (type: string, dayId: string) => void;
  onEdit: (day: PlannerDay, service: Service) => void;
  onRate: (service: Service) => void;
  onRemove: (day: PlannerDay, service: Service) => void;
  onCosting: () => void;
  onPreview: () => void;
}) {
  const [addDay, setAddDay] = useState(p.days[0].id);
  const targetDay = p.days.some((d) => d.id === addDay) ? addDay : p.days[0].id;
  const l = details(p);
  const lines = p.days.flatMap((day, i) =>
    day.services.map((service) => ({ day, service, number: i + 1 })),
  );
  const extras = [...new Set(lines.map((x) => x.service.type))].filter(
    (type) => !["Stay", "Transfer", "Flight", "Experience"].includes(type),
  );
  const groups = [
    ...primaryGroups,
    ...extras.map((type) => ({
      type,
      title: type,
      add: `Add ${type.toLowerCase()}`,
      icon: "ticket" as const,
    })),
  ];
  const quote = quoteFor(p);
  const issues = readiness(p);
  return (
    <section className="pl-simple-itinerary" aria-label="Day by day itinerary">
      <RouteSummary p={p} onEdit={onRoute} disabled={disabled} />
      <section className="pl-simple-days" aria-label="Day stories">
        {p.days.map((day, i) => (
          <article className="pf-day" key={day.id}>
            <DayMarker number={i + 1} />
            <div className="pf-day-main">
              <BannerDayOverview image={day.image} overlay dayNumber={i + 1}>
                <DayOverview
                  row
                  heading={
                    <div>
                      <span>{dayDate(p, i)}</span>
                      <InlineDayTitle
                        title={day.title}
                        dayNumber={i + 1}
                        disabled={disabled}
                        onSave={(title) => onTitle(day, title)}
                      />
                      <p>{day.location || "Add a place"}</p>
                    </div>
                  }
                  actions={
                    <div className="pf-day-heading-actions">
                      <IconButton
                        icon="pencil"
                        disabled={disabled}
                        aria-label={`Edit day ${i + 1}`}
                        onClick={() => onDay(day)}
                      />
                    </div>
                  }
                >
                  <div className="pf-service-strip">
                    {orderedServices(day.services, day.serviceOrder)
                      .filter((s) => s.type === "Experience")
                      .map((s) => (
                        <div className="pi-service-tile-wrap" key={s.id}>
                          <button
                            type="button"
                            className="pf-service-tile"
                            disabled={disabled}
                            aria-label={`Edit sightseeing: ${s.title}`}
                            onClick={() => onEdit(day, s)}
                          >
                            <span data-type={s.type}>
                              <Icon name="compass" size="lg" />
                            </span>
                            <strong>{s.title}</strong>
                            <small>
                              {s.time} ·{" "}
                              {s.optional ? "Optional" : "Sightseeing"}
                            </small>
                          </button>
                        </div>
                      ))}
                    <button
                      type="button"
                      className="pf-add-service"
                      disabled={disabled}
                      onClick={() => onAdd("Experience", day.id)}
                      aria-label={`Add sightseeing to day ${i + 1}`}
                    >
                      <span>
                        <Icon name="plus" size="lg" />
                      </span>
                      <strong>Add sightseeing</strong>
                    </button>
                  </div>
                </DayOverview>
              </BannerDayOverview>
              {day.description ? (
                <p className="pi-day-description">{day.description}</p>
              ) : null}
              <div className="pi-day-content-actions">
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon="image"
                  disabled={disabled}
                  aria-label={`Edit photo for day ${i + 1}`}
                  onClick={() => onDay(day, true)}
                >
                  {day.image ? "Change cover photo" : "Add a cover photo"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon="pencil"
                  disabled={disabled}
                  onClick={() => onDay(day)}
                >
                  Edit day
                </Button>
              </div>
            </div>
          </article>
        ))}
        <button
          type="button"
          className="pf-add-day"
          disabled={disabled || p.days.length >= 60}
          onClick={onAddDay}
        >
          <Icon name="plus" />
          Add another day
          <span>{dateLabel(dateAt(p.start, p.days.length))}</span>
        </button>
      </section>
      <section
        className="pl-simple-arrangements"
        aria-label="Simple itinerary arrangements"
      >
        <div className="pl-simple-arrangement-heading">
          <div>
            <h3>Travel arrangements</h3>
            <p>
              Plan stays and travel once for the trip. Sightseeing stays with
              its day.
            </p>
          </div>
          <label>
            Add services on
            <select
              value={targetDay}
              onChange={(e) => setAddDay(e.target.value)}
              disabled={disabled}
            >
              {p.days.map((d, i) => (
                <option key={d.id} value={d.id}>
                  Day {i + 1} · {d.location || "Place not set"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {groups.map((group) => {
          const rows = lines.filter((x) => x.service.type === group.type);
          return (
            <section
              className="pi-panel pl-simple-group"
              key={group.type}
              aria-label={group.title}
            >
              <header>
                <div>
                  <h3>
                    <Icon name={group.icon} />
                    {group.title}
                  </h3>
                  <p>
                    {rows.length
                      ? `${rows.length} arrangement${rows.length === 1 ? "" : "s"}`
                      : `No ${group.title.toLowerCase()} added`}
                  </p>
                </div>
                <Button
                  size="sm"
                  leadingIcon="plus"
                  disabled={
                    disabled ||
                    (group.type === "Stay" && targetDay === p.days.at(-1)!.id)
                  }
                  onClick={() => onAdd(group.type, targetDay)}
                >
                  {group.add}
                </Button>
              </header>
              {rows.length ? (
                <ul>
                  {rows.map(({ day, service: s, number }) => {
                    const selection = l.selections[s.id];
                    const result = selection
                      ? calculateRate(p, selection)
                      : undefined;
                    const start = selection?.startDay || number;
                    const end = selection?.endDay || number;
                    return (
                      <li key={s.id}>
                        <div className="pl-simple-span">
                          <strong>
                            {group.type === "Stay"
                              ? day.location
                              : `Day ${start}${end !== start ? `–${end}` : ""}`}
                          </strong>
                          <span>
                            {dateLabel(dateAt(p.start, start - 1))}
                            {end !== start
                              ? ` → ${dateLabel(dateAt(p.start, end - 1))}`
                              : ""}
                          </span>
                          {group.type === "Stay" ? (
                            <small>
                              {end - start} nights · {p.rooms || 1} rooms
                            </small>
                          ) : null}
                        </div>
                        <div className="pl-simple-service-copy">
                          <strong>{s.title}</strong>
                          <span>
                            {result?.tier
                              ? [result.tier.name, result.tier.mealPlan]
                                  .filter(Boolean)
                                  .join(" · ")
                              : s.vendorName || "Supplier needed"}
                          </span>
                          <small>
                            {s.optional
                              ? "Optional · excluded from quote"
                              : "Included in quote"}{" "}
                            ·{" "}
                            {rateState(p, s) === "Unpriced"
                              ? "Rate needs review"
                              : money(lineAmount(p, s))}
                          </small>
                        </div>
                        <div className="pl-actions">
                          <Button
                            size="xs"
                            disabled={disabled}
                            aria-label={`Edit arrangement: ${s.title}`}
                            onClick={() => onEdit(day, s)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            disabled={disabled}
                            aria-label={`Edit rate: ${s.title}`}
                            onClick={() => onRate(s)}
                          >
                            Rate & dates
                          </Button>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            icon="trash"
                            disabled={disabled}
                            aria-label={`Remove arrangement: ${s.title}`}
                            onClick={() => onRemove(day, s)}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="pl-simple-empty">
                  {group.type === "Stay"
                    ? "Add one hotel for each stay. Choose its room, meal plan and checkout in Rate & dates."
                    : group.type === "Flight"
                      ? "Add flights if air travel is included in this proposal."
                      : "Add the vehicles and transfers included in this trip."}
                </p>
              )}
              {group.type === "Stay" && targetDay === p.days.at(-1)!.id ? (
                <p className="pl-simple-empty">
                  Select an earlier day above to add an overnight stay.
                </p>
              ) : null}
            </section>
          );
        })}
        <details className="pl-simple-extras">
          <summary>Add another arrangement</summary>
          <div className="pl-actions">
            {["Meal", "Visa", "Train", "Ferry", "Extra"]
              .filter((type) => !extras.includes(type))
              .map((type) => (
                <Button
                  size="sm"
                  key={type}
                  disabled={disabled}
                  onClick={() => onAdd(type, targetDay)}
                >
                  Add {type.toLowerCase()}
                </Button>
              ))}
          </div>
        </details>
      </section>
      <footer className="pl-simple-footer">
        <p>
          {quote.unpriced
            ? `${quote.unpriced} included service rates need review.`
            : issues.length
              ? "Review the trip requirements and terms before sharing."
              : "Ready to create a customer version in Overview."}
        </p>
        <div className="pl-actions">
          <Button onClick={onPreview}>Preview itinerary</Button>
          <Button
            variant="primary"
            trailingIcon="arrow-right"
            onClick={onCosting}
          >
            Continue to costing
          </Button>
        </div>
      </footer>
    </section>
  );
}
