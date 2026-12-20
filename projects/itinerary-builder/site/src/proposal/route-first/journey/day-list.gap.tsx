// DS-GAP: the record tab needs an ordered day list with disclosure, destination media and day-scoped editing.
import type { ReactNode } from "react";
import { Button, Icon, Panel } from "@paryatech/ui";
import { dateAt, type PlannerDay } from "../../direction-model";
import { dayDateLabel } from "../../v4-itinerary";
import { isVariantAL } from "../../variant";
import "./day-list.css";

export type DayListAction = "expand" | "collapse" | "edit";

export interface JourneyDayListProps {
  days: readonly PlannerDay[];
  start: string;
  expandedId?: string;
  actionsDisabled?: boolean;
  canAddDay: boolean;
  headerActions: ReactNode;
  routeLocation: (id: string) => string | undefined;
  onDayAction: (id: string, action: DayListAction) => void;
  onAddDay: () => void;
  renderDay: (day: PlannerDay, index: number) => ReactNode;
}

export function JourneyDayList({ days, start, expandedId, actionsDisabled, canAddDay, headerActions, routeLocation, onDayAction, onAddDay, renderDay }: JourneyDayListProps) {
  return <Panel title="Day-by-day itinerary" padding="none" className="journey-day-list" actions={
    <div className="journey-day-list__controls">
      {headerActions}
      <Button size="sm" variant="secondary" leadingIcon="plus" disabled={!canAddDay} onClick={onAddDay}>Add day</Button>
    </div>
  }>
    <ol className="journey-day-list__rows" aria-label="Trip days">
      {days.map((day, index) => {
        const number = index + 1;
        const date = dateAt(start, index);
        const location = day.location.trim();
        const destination = location || routeLocation(day.id);
        const editLabel = (location || (isVariantAL() && destination)) ? "Edit" : "Plan";
        const title = day.title?.trim() || destination || "Plan this day";
        const expanded = day.id === expandedId;
        const detailsId = `journey-day-details-${day.id}`;
        return <li key={day.id} className="journey-day-list__item">
          <div className="journey-day-row" id={`journey-day-row-${day.id}`} data-expanded={expanded || undefined}>
            <button type="button" className="journey-day-row__toggle" aria-expanded={expanded} aria-controls={detailsId}
              onClick={() => onDayAction(day.id, expanded ? "collapse" : "expand")}>
              <span className="journey-day-row__number"><span className="jb-sr">Day </span>{String(number).padStart(2, "0")}</span>
              <span className="journey-day-row__media" aria-hidden="true">
                {day.image ? <img src={day.image} alt="" loading={index > 4 ? "lazy" : undefined} /> : <Icon name="map-pin" size="sm" />}
              </span>
              <span className="journey-day-row__identity">
                <span className="journey-day-row__meta">
                  {date && <time dateTime={date}>{dayDateLabel(date, " ")}</time>}
                  {destination && destination !== title && <span>{destination}</span>}
                </span>
                <span className="journey-day-row__title">{title}</span>
              </span>
              <Icon name={expanded ? "chevron-down" : "chevron-right"} size="sm" aria-hidden="true" />
            </button>
            {!actionsDisabled && <Button size="sm" variant="ghost" leadingIcon="pencil"
              data-day-editor-trigger="" aria-label={`${editLabel} day ${number}`}
              onClick={() => onDayAction(day.id, "edit")}><span className="journey-day-row__edit-label">{editLabel}</span></Button>}
          </div>
          <div id={detailsId} hidden={!expanded} className="journey-day-list__details">
            {expanded && renderDay(day, index)}
          </div>
        </li>;
      })}
    </ol>
  </Panel>;
}
