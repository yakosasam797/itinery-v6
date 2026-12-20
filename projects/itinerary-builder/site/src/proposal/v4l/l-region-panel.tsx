/**
 * V4 · L "Where is Day N?" (designer feedback 2026-11-27, round 3): the day's region is searched like a hotel or an
 * add-on, with a photo card per suggestion. Picking one sets the day's place, title idea, intro, weather and main
 * photo in one go. A place that isn't listed can be used as typed.
 */
import { useMemo, useState } from "react";
import { Button, EmptyState, Icon, SearchField } from "@paryatech/ui";
import type { PlannerDay } from "../direction-model";
import { weatherFor } from "../../weather/weather-normals";
import { WeatherIcon } from "../../weather/weather-icon";
import { SidePanel } from "./l-side-panel.gap";
import { applyRegion, searchRegions, type LRegion } from "./regions";

export function RegionPanel({ day, dayIndex, date, mode, onPick, onClose }: {
  day: PlannerDay;
  dayIndex: number;
  /** The day's date (ISO), for each card's typical weather. */
  date?: string;
  mode: "panel" | "inline";
  onPick: (day: PlannerDay, label: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchRegions(query), [query]);
  const pick = (region: LRegion) => onPick(applyRegion(day, region), region.name);
  const typed = query.trim();
  return <SidePanel mode={mode} title={`Where is Day ${dayIndex + 1}?`} onClose={onClose}
    footer={typed && !results.some(({ name }) => name.toLowerCase() === typed.toLowerCase())
      ? <div className="lb-panel-actions"><Button leadingIcon="map-pin" onClick={() => onPick({ ...day, location: typed }, typed)}>Use “{typed}”</Button></div>
      : undefined}>
    <div className="lb-search">
      <SearchField value={query} onValueChange={setQuery} placeholder="Search a city or region" shortcut="" autoFocus />
    </div>
    {results.length === 0
      ? <EmptyState variant="no-results" size="sm" title={`No region called “${typed}”`} description="Use it as typed: the title and weather stay yours to fill in." />
      : <ul className="ls-list" aria-label="Regions">
        {results.map((region) => {
          const weather = date ? weatherFor(region.name, date) : undefined;
          const current = day.location.trim().toLowerCase() === region.name.toLowerCase();
          return <li key={region.name}>
            <button type="button" className="ls-card lr-card" aria-pressed={current} onClick={() => pick(region)}>
              <span className="ls-photo"><img src={region.image} alt="" loading="lazy" /></span>
              <span className="ls-text">
                <span className="ls-area">{region.area}</span>
                <strong className="ls-name">{region.name}</strong>
                <span className="lr-title">{region.title}</span>
                {weather && <span className="ls-facts"><span><WeatherIcon condition={weather.condition} />Typically {weather.highC}° / {weather.lowC}°</span></span>}
              </span>
              <span className="ls-check" aria-hidden="true">{current && <Icon name="check" size="sm" />}</span>
            </button>
          </li>;
        })}
      </ul>}
  </SidePanel>;
}
