import { useEffect, useId, useRef, useState } from "react";
import { Button, Combobox, Icon, IconButton } from "../../../src/index";
import { dateAt, dateLabel, type ProposalRoute } from "./direction-model";
import { uid } from "./model";
import type { OperationalProposal } from "./operations-model";
import {
  applyProposalRoute,
  routeFor,
  routeNights,
} from "./proposal-route-model";
import "./proposal-route.css";

const cities = [
  "Srinagar",
  "Gulmarg",
  "Pahalgam",
  "Sonamarg",
  "Jammu",
  "Leh",
  "Delhi",
  "Mumbai",
  "Bengaluru",
  "Chennai",
  "Hyderabad",
  "Kolkata",
  "Kochi",
  "Goa",
  "Jaipur",
  "Udaipur",
  "Jodhpur",
  "Agra",
  "Amritsar",
  "Manali",
  "Shimla",
  "Gangtok",
  "Darjeeling",
  "Port Blair",
  "Dubai",
  "Abu Dhabi",
  "Singapore",
  "Bangkok",
  "Phuket",
  "Krabi",
  "Kuala Lumpur",
  "Denpasar",
  "Ubud",
  "Seminyak",
  "Tokyo",
  "Kyoto",
  "Osaka",
  "London",
  "Paris",
  "Rome",
  "Zurich",
  "Istanbul",
  "Male",
  "Colombo",
  "Kathmandu",
  "Thimphu",
  "Hanoi",
  "Ho Chi Minh City",
];

function CitySelect({
  label,
  value,
  onChange,
  saved,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (city: string) => void;
  saved: string[];
  optional?: boolean;
}) {
  const options = [
    ...new Set([value, ...saved, ...cities].filter(Boolean)),
  ].map((city) => ({
    value: encodeURIComponent(city),
    label: city,
    icon: "map-pin" as const,
  }));
  return (
    <div className="pr-city-select">
      <Combobox
        label={label}
        value={encodeURIComponent(value)}
        optional={optional}
        options={options}
        onValueChange={(city) => onChange(decodeURIComponent(city))}
        placeholder="Select a city"
        searchPlaceholder={`Search cities for ${label.toLowerCase()}`}
        emptyText="No saved match. You can use the city name below."
        onCreate={(city) => {
          if (city.trim()) onChange(city.trim().slice(0, 160));
        }}
        createLabel="Use city"
      />
      {optional && value ? (
        <IconButton
          icon="x"
          size="sm"
          variant="ghost"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => onChange("")}
        />
      ) : null}
    </div>
  );
}

export function RouteSummary({
  p,
  onEdit,
  disabled = false,
}: {
  p: OperationalProposal;
  onEdit: () => void;
  disabled?: boolean;
}) {
  const route = routeFor(p),
    nights = routeNights(route);
  const nodes = [
    {
      id: "start",
      label: "Start",
      city: route.startCity || "Not set",
      nights: undefined,
    },
    ...route.stops.map((stop, i) => ({ ...stop, label: `Stop ${i + 1}` })),
    {
      id: "end",
      label: "End",
      city: route.endCity || "Not set",
      nights: undefined,
    },
  ];
  return (
    <section className="pr-route" aria-label="Trip route">
      <header>
        <h2>
          <Icon name="route" />
          Route
        </h2>
        <span>
          {nights} {nights === 1 ? "night" : "nights"}, {p.days.length}{" "}
          {p.days.length === 1 ? "day" : "days"}
        </span>
        <Button
          id="proposal-edit-route"
          leadingIcon="pencil"
          size="sm"
          variant="ghost"
          onClick={onEdit}
          disabled={disabled}
        >
          Edit route and dates
        </Button>
      </header>
      <ol>
        {nodes.map((node, i) => (
          <li key={node.id}>
            {i ? <Icon name="arrow-right" size="sm" /> : null}
            <div>
              <span>{node.label}</span>
              <strong>{node.city || "Choose a city"}</strong>
              {node.nights !== undefined ? (
                <small>
                  {node.nights} {node.nights === 1 ? "night" : "nights"}
                </small>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {route.finalDayCity && route.finalDayCity !== route.endCity ? (
        <p className="pr-route-note">
          Final day in {route.finalDayCity}; return endpoint{" "}
          {route.endCity || "not set"}.
        </p>
      ) : null}
    </section>
  );
}

export function RouteEditor({
  p,
  onSave,
  onCancel,
  onDirtyChange,
  disabled = false,
  modal = false,
}: {
  p: OperationalProposal;
  onSave: (patch: Partial<OperationalProposal>) => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
  disabled?: boolean;
  modal?: boolean;
}) {
  const [route, setRoute] = useState<ProposalRoute>(() =>
    structuredClone(routeFor(p)),
  );
  const [departure, setDeparture] = useState(p.start);
  const [initial] = useState(() =>
    JSON.stringify({ route: routeFor(p), departure: p.start }),
  );
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const dirty = JSON.stringify({ route, departure }) !== initial;
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const total = routeNights(route);
  const saved = [
    ...p.days.map((day) => day.location),
    route.startCity,
    route.endCity,
    ...route.stops.map((stop) => stop.city),
  ];
  const patchStop = (
    id: string,
    value: Partial<ProposalRoute["stops"][number]>,
  ) => {
    setRoute((r) => ({
      ...r,
      stops: r.stops.map((stop) =>
        stop.id === id ? { ...stop, ...value } : stop,
      ),
    }));
    setError("");
  };
  const move = (index: number, direction: number) =>
    setRoute((r) => {
      const stops = [...r.stops];
      [stops[index], stops[index + direction]] = [
        stops[index + direction],
        stops[index],
      ];
      return { ...r, stops };
    });
  const validTotal = Number.isInteger(total) && total >= 0 && total <= 59;
  return (
    <section className="pr-editor" aria-label="Edit trip route">
      <header>
        {!modal ? (
          <div>
            <h2 ref={heading} tabIndex={-1}>
              Route and dates
            </h2>
            <p>Choose where you start, stay, and finish.</p>
          </div>
        ) : null}
        <div className="pr-duration" aria-live="polite">
          <strong>
            {validTotal
              ? `${total} ${total === 1 ? "night" : "nights"}, ${total + 1} ${total === 0 ? "day" : "days"}`
              : "Review night counts"}
          </strong>
          <span>
            {validTotal &&
            /^\d{4}-\d{2}-\d{2}$/.test(departure) &&
            Number.isFinite(Date.parse(departure))
              ? `${dateLabel(departure)} – ${dateLabel(dateAt(departure, total))}`
              : "Choose your travel dates"}
          </span>
        </div>
      </header>
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          if (disabled) return;
          try {
            onSave(applyProposalRoute(p, route, departure));
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Review the route before saving.",
            );
          }
        }}
      >
        <div className="pr-endpoints">
          <CitySelect
            label="Start city"
            value={route.startCity}
            optional
            saved={saved}
            onChange={(startCity) => setRoute((r) => ({ ...r, startCity }))}
          />
          <label className="pd-field">
            <span>Departure date</span>
            <input
              required
              type="date"
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
            />
          </label>
        </div>
        <section className="pr-stops" aria-label="Overnight stops">
          <div className="pr-stops-heading">
            <h3>Stops and nights</h3>
            <span>In travel order</span>
          </div>
          <ol>
            {route.stops.map((stop, index) => (
              <li key={stop.id}>
                <span className="pr-stop-marker" aria-hidden="true">
                  {index + 1}
                </span>
                <CitySelect
                  label={`Stop ${index + 1} city`}
                  value={stop.city}
                  saved={saved}
                  onChange={(city) => patchStop(stop.id, { city })}
                />
                <label className="pr-nights">
                  <span>Nights</span>
                  <div>
                    <IconButton
                      icon="minus"
                      variant="ghost"
                      aria-label={`Fewer nights at stop ${index + 1}`}
                      disabled={stop.nights <= 0}
                      onClick={() =>
                        patchStop(stop.id, {
                          nights: Math.max(0, stop.nights - 1),
                        })
                      }
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      max={59}
                      step={1}
                      aria-label={`Nights at stop ${index + 1}`}
                      value={stop.nights}
                      onChange={(e) =>
                        patchStop(stop.id, { nights: Number(e.target.value) })
                      }
                    />
                    <IconButton
                      icon="plus"
                      variant="ghost"
                      aria-label={`More nights at stop ${index + 1}`}
                      disabled={total >= 59}
                      onClick={() =>
                        patchStop(stop.id, { nights: stop.nights + 1 })
                      }
                    />
                  </div>
                </label>
                <div className="pr-stop-actions">
                  <IconButton
                    icon="arrow-up"
                    variant="ghost"
                    aria-label={`Move stop ${index + 1} earlier`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    icon="arrow-down"
                    variant="ghost"
                    aria-label={`Move stop ${index + 1} later`}
                    disabled={index === route.stops.length - 1}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton
                    icon="trash"
                    variant="ghost"
                    aria-label={`Remove stop ${index + 1}`}
                    disabled={route.stops.length === 1}
                    onClick={() =>
                      setRoute((r) => ({
                        ...r,
                        stops: r.stops.filter((s) => s.id !== stop.id),
                      }))
                    }
                  />
                </div>
              </li>
            ))}
          </ol>
          <Button
            leadingIcon="plus"
            variant="ghost"
            disabled={route.stops.length >= 20}
            onClick={() =>
              setRoute((r) => ({
                ...r,
                stops: [...r.stops, { id: uid(), city: "", nights: 0 }],
              }))
            }
          >
            Add a stop
          </Button>
        </section>
        <CitySelect
          label="End city"
          value={route.endCity}
          optional
          saved={saved}
          onChange={(endCity) => setRoute((r) => ({ ...r, endCity }))}
        />
        <p className="pr-route-note">
          <Icon name="info" />
          Nights set the number of itinerary days. Existing day content stays on
          its dates; review services when changing cities.
        </p>
        {error ? (
          <p className="pd-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
      <footer>
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          type="submit"
          form={formId}
          variant="primary"
          disabled={disabled}
        >
          Save route
        </Button>
      </footer>
    </section>
  );
}
