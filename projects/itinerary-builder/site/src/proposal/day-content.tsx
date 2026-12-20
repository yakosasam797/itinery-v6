import { useState } from "react";
import { Button, Icon, IconButton, SearchField } from "../../../src/index";
import type { PlannerDay } from "./direction-model";
import { money } from "./model";
import { MediaInventory } from "./media-inventory";
import { activityKey, type SavedActivity } from "./day-content-model";
import "./day-content.css";

export function DayContentFields({
  day,
  activities,
  onImage,
  onAdd,
  onRemove,
  openCover = false,
  openHighlights = false,
  focusableSections = false,
  rateHint,
}: {
  day: PlannerDay;
  activities: SavedActivity[];
  openCover?: boolean;
  openHighlights?: boolean;
  focusableSections?: boolean;
  onImage: (image: string) => void;
  onAdd: (activity: SavedActivity) => void;
  onRemove: (id: string) => void;
  rateHint?: string;
}) {
  const [libraryOpen, setLibraryOpen] = useState(openHighlights);
  const [search, setSearch] = useState("");
  const highlights = day.services.filter((s) => s.type === "Experience");
  const filtered = activities.filter((a) =>
    `${a.service.title} ${a.service.vendorName || ""} ${a.source}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <section className="pc-highlights" aria-label="Day highlights" tabIndex={focusableSections ? -1 : undefined} data-day-editor-section={focusableSections ? "highlights" : undefined}>
        <header>
          <h3>Highlights</h3>
          <Button
            size="sm"
            leadingIcon="compass"
            onClick={() => setLibraryOpen((open) => !open)}
            aria-expanded={libraryOpen}
          >
            From saved activities
          </Button>
        </header>
        {highlights.length ? (
          <ul className="pc-highlight-tags">
            {highlights.map((service) => (
              <li key={service.id}>
                <Icon name="compass" size="sm" />
                <span>{service.title}</span>
                <IconButton
                  icon="x"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove highlight: ${service.title}`}
                  onClick={() => onRemove(service.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="pc-muted">Add saved activities to this day.</p>
        )}
        <p className="pc-muted">
          Activities keep their saved rates and appear in the itinerary and
          costing.
        </p>
        {libraryOpen ? (
          <div
            className="pc-activity-library"
            role="region"
            aria-label="Saved activities"
          >
            <SearchField
              aria-label="Search saved activities"
              placeholder="Search activities or suppliers"
              value={search}
              onValueChange={setSearch}
            />
            <div className="pc-activity-results">
              {filtered.length ? (
                filtered.map((activity) => {
                  const matching = highlights.filter(
                    (s) => activityKey(s) === activityKey(activity.service),
                  );
                  return (
                    <label
                      className="pc-activity-choice"
                      key={activityKey(activity.service)}
                    >
                      <input
                        type="checkbox"
                        checked={matching.length > 0}
                        onChange={(e) =>
                          e.target.checked
                            ? onAdd(activity)
                            : matching.forEach((s) => onRemove(s.id))
                        }
                      />
                      {activity.service.image ? (
                        <img src={activity.service.image} alt="" />
                      ) : (
                        <span className="pc-activity-placeholder">
                          <Icon name="compass" />
                        </span>
                      )}
                      <span>
                        <strong>{activity.service.title}</strong>
                        <small>
                          {activity.service.vendorName || activity.source}
                        </small>
                      </span>
                      <span className="pc-activity-rate">
                        {rateHint ||
                          (activity.rate === "Unpriced"
                            ? "Rate needed"
                            : activity.rate === "Included at no charge"
                              ? "Included at no charge"
                              : money(activity.service.price))}
                        {!rateHint ? (
                          <small>{activity.facts?.basis || "Total"}</small>
                        ) : null}
                      </span>
                    </label>
                  );
                })
              ) : (
                <p className="pc-muted">
                  No saved activities match your search.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </section>
      <section className="pc-cover" aria-label="Day cover photo" tabIndex={focusableSections ? -1 : undefined} data-day-editor-section={focusableSections ? "cover" : undefined}>
        <h3>Cover photo</h3>
        <details open={openCover || undefined}>
          <summary>
            {day.image ? (
              <img src={day.image} alt="Day cover photo" />
            ) : (
              <span className="pc-cover-placeholder">
                <Icon name="image" size="lg" />
              </span>
            )}
            <span>
              {day.image ? "Change cover photo" : "Add a cover photo"}
            </span>
            <Icon name="chevron-down" size="sm" />
          </summary>
          <MediaInventory
            label="Day cover photo"
            value={day.image || ""}
            onChange={onImage}
          />
        </details>
      </section>
    </>
  );
}
