import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, FormGrid, Icon, Modal, SelectField, TextArea, TextField } from "@paryatech/ui";
import { LocationField } from "../../../../../../../apps/lab/src/topics/itinerary-builder/parts/LocationField";
import { useLocationForecast } from "../../../weather/weather-forecast";
import { forecastConditionWords, forecastSource, usesLocationWeather, weatherConditions, weatherDestination, weatherFor,
  type WeatherCondition, type WeatherOverride } from "../../../weather/weather-normals";
import { coverPhotoUrl } from "../../customer/cover-content";
import type { PlannerDay } from "../../direction-model";
import { MediaInventory } from "../../media-inventory";
import { dayDateLabel } from "../../v4-itinerary";
import { SidePanel } from "../../v4l/l-side-panel.gap";
import { lRegions, regionByName } from "../../v4l/regions";
import { conditionWords } from "../../v4m/m-inline";
import { isVariantAL } from "../../variant";
import { routePhoto } from "../photos";
import { applyDayCopy, dayCopyOverrides } from "./day-location-copy";
import "./day-editor.css";

interface JourneyDayEditorProps {
  day: PlannerDay;
  dayIndex: number;
  date: string;
  routeLocation?: string;
  mode: "panel" | "inline";
  onSave: (day: PlannerDay) => void;
  onClose: () => void;
}

const places = lRegions.map(({ name }) => ({ id: name, name, kind: "city" }));
const placesById = new Map(places.map((place) => [place.id, place]));
const routePlaces = [...places, ...["Alappuzha", "Kovalam", "Thekkady"].map((name) => ({ id: name, name, kind: "city" }))];
const routePlacesById = new Map(routePlaces.map((place) => [place.id, place]));
const skyOptions = weatherConditions.map((value) => ({ value, label: conditionWords[value] }));

interface WeatherDraft {
  high: string;
  low: string;
  condition: WeatherCondition | "";
}

const asWeatherDraft = (weather?: WeatherOverride): WeatherDraft => ({
  high: weather?.highC?.toString() ?? "", low: weather?.lowC?.toString() ?? "", condition: weather?.condition ?? "",
});

function temperature(value: string): number | undefined {
  const text = value.trim();
  if (!/^-?\d{1,2}$/.test(text)) return undefined;
  const number = Number(text);
  return number >= -60 && number <= 60 ? number : undefined;
}

function Suggestion({ children, label, onUse }: { children: ReactNode; label: string; onUse: () => void }) {
  return <div className="journey-day-suggestion">
    <div className="journey-day-suggestion-copy">{children}</div>
    <Button type="button" size="sm" variant="tertiary" onClick={onUse}>{label}</Button>
  </div>;
}

export function JourneyDayEditor({ day, dayIndex, date, routeLocation, mode, onSave, onClose }: JourneyDayEditorProps) {
  const automatic = usesLocationWeather();
  const suggestionsInFields = isVariantAL();
  const formId = useId();
  const weatherId = useId();
  const form = useRef<HTMLFormElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);
  const choosePhotoButton = useRef<HTMLButtonElement>(null);
  const photoLink = useRef<HTMLDetailsElement>(null);
  const highInput = useRef<HTMLInputElement>(null);
  const weatherToggle = useRef<HTMLButtonElement>(null);
  const [overrides, setOverrides] = useState(() => dayCopyOverrides(day));
  const [draft, setDraft] = useState(() => {
    const current = { location: day.location, title: day.title ?? "", description: day.description ?? "", image: day.image ?? "" };
    return suggestionsInFields ? applyDayCopy(current, day.location || routeLocation || "", overrides) : current;
  });
  const [manualWeather, setManualWeather] = useState(() => automatic && (!day.weatherOverride || day.weatherOverride.forecast)
    ? undefined : asWeatherDraft(day.weatherOverride));
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const [photoPicker, setPhotoPicker] = useState(false);
  const [photoPickerError, setPhotoPickerError] = useState("");
  const suggestionPlace = draft.location.trim() || routeLocation?.trim() || "";
  const destination = suggestionPlace.split("→").at(-1)?.split(",")[0].trim() ?? "";
  const region = regionByName(destination) ?? (destination.toLowerCase() === "alappuzha" ? regionByName("Alleppey") : undefined);
  const suggestedPhoto = routePhoto(destination, 0) ?? region?.image;
  const suggestedWeather = weatherFor(suggestionPlace, date);
  const location = weatherDestination(draft.location);
  const forecast = useLocationForecast(location, date, automatic && !manualWeather);
  const savedForecast = day.weatherOverride?.forecast && weatherFor(location, date, day.weatherOverride)?.forecastDate
    ? day.weatherOverride : undefined;
  const forecastOverride = forecast.status === "ready" ? forecast.weather : savedForecast;
  const automaticWeather = automatic ? weatherFor(location, date, forecastOverride) : undefined;
  const weather = manualWeather ?? asWeatherDraft(automaticWeather);
  const loadingWeather = forecast.status === "loading" && !savedForecast;
  const waitForWeather = loadingWeather && !suggestionsInFields;
  const automaticMessage = !location ? "Enter a location to look up weather."
    : loadingWeather ? "Looking up weather…"
    : automaticWeather?.forecastDate ? `Forecast · ${forecastSource}`
    : automaticWeather ? "Typical weather for the month"
    : forecast.status === "out-of-range" ? "A daily forecast isn’t available for this date."
    : forecast.status === "unmatched" ? "Location not found. Try a nearby city."
    : "Weather is unavailable for this location.";
  const draftPhoto = coverPhotoUrl(draft.image.trim());
  const hasLocalUpload = draftPhoto?.startsWith("data:image/");
  const locationError = !draft.location.trim() ? "Enter a location for this day." : draft.location.trim().length > 160 ? "Use 160 characters or fewer." : undefined;
  const photoError = draft.image.trim() && !draftPhoto ? "Enter an image URL starting with https:// or choose a day photo." : undefined;
  const highC = temperature(weather.high);
  const lowC = temperature(weather.low);
  const weatherStarted = Boolean(weather.high.trim() || weather.low.trim() || weather.condition);
  const completeWeather = Boolean(manualWeather) && weatherStarted && Boolean(draft.location.trim()) && !suggestedWeather;
  const rangeError = highC !== undefined && lowC !== undefined && highC < lowC;
  const highError = rangeError ? "High must be at least as warm as low."
    : (completeWeather || weather.high.trim()) && highC === undefined ? "Enter a whole number from −60 to 60." : undefined;
  const lowError = (completeWeather || weather.low.trim()) && lowC === undefined ? "Enter a whole number from −60 to 60." : undefined;
  const conditionError = completeWeather && !weather.condition ? "Choose the weather conditions." : undefined;
  const weatherTemperatures = highC !== undefined && lowC !== undefined ? `${highC}° / ${lowC}°`
    : highC !== undefined ? `High ${highC}°` : lowC !== undefined ? `Low ${lowC}°` : "";
  const conditions = automaticWeather?.forecastDate && !manualWeather ? forecastConditionWords : conditionWords;
  const weatherSummary = [weatherTemperatures, weather.condition && conditions[weather.condition]].filter(Boolean).join(" · ");

  const update = (patch: Partial<typeof draft>) => {
    if (automatic && patch.location !== undefined && weatherDestination(patch.location).toLowerCase() !== location.toLowerCase()) {
      setManualWeather(undefined);
    }
    if (suggestionsInFields && patch.location === undefined) {
      const edited = (["title", "description", "image"] as const).filter((field) => patch[field] !== undefined);
      setOverrides((previous) => [...new Set([...previous, ...edited])]);
    }
    setDraft((previous) => suggestionsInFields && patch.location !== undefined
      ? applyDayCopy(previous, patch.location, overrides) : { ...previous, ...patch });
    setSaveError("");
  };
  const apply = (field: "title" | "description" | "image", value: string) => {
    update({ [field]: value });
    setNotice(`Suggested ${field === "image" ? "photo" : field} applied.`);
    const target = { title: titleInput, description: descriptionInput, image: choosePhotoButton }[field];
    requestAnimationFrame(() => target.current?.focus());
  };
  const applyWeather = () => {
    if (!suggestedWeather) return;
    setManualWeather(asWeatherDraft(suggestedWeather));
    setNotice("Suggested weather applied.");
    setSaveError("");
    requestAnimationFrame(() => weatherToggle.current?.focus());
  };

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waitForWeather) return;
    setSubmitted(true);
    if (locationError || photoError || highError || lowError || conditionError) {
      if (photoError && suggestionsInFields) setPhotoPicker(true);
      if (photoError && photoLink.current) photoLink.current.open = true;
      if (highError || lowError || conditionError) setWeatherOpen(true);
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const override: WeatherOverride | undefined = automatic && !manualWeather ? forecastOverride
      : weatherStarted ? {
        ...(!automatic && day.weatherOverride),
        highC, lowC, condition: weather.condition || undefined,
      } : undefined;
    try {
      onSave({ ...day, location: draft.location.trim(), title: draft.title.trim(), description: draft.description.trim(), image: draftPhoto, weatherOverride: override,
        ...(suggestionsInFields && { locationCopyOverrides: overrides }),
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Couldn’t save this day. Try again.");
    }
  }

  const weatherSection = <section className="journey-day-editor-weather" data-automatic={automatic || undefined} aria-label="Weather">
    <div className="journey-day-editor-weather-heading">
      <h3>Weather</h3>
      {(!automatic || location) && <Button ref={weatherToggle} type="button" size="sm" variant="tertiary" aria-controls={weatherId} aria-expanded={weatherOpen}
        onClick={() => {
          setWeatherOpen(!weatherOpen);
          if (!weatherOpen) requestAnimationFrame(() => highInput.current?.focus());
        }}>{weatherOpen ? "Hide weather fields" : weatherStarted ? "Edit weather" : "Add weather"}</Button>}
    </div>
    {automatic ? <p className="journey-day-editor-source" role="status">
      {[!weatherOpen && !loadingWeather && weatherSummary, manualWeather ? "Edited manually" : automaticMessage].filter(Boolean).join(" · ")}
    </p> : !weatherOpen && weatherSummary && <p className="journey-day-editor-source">{weatherSummary}</p>}
    {weatherOpen && <div className="journey-day-editor-field" id={weatherId}>
      <FormGrid columns={2}>
        <TextField ref={highInput} label="High temperature" required={completeWeather} optional={!completeWeather} suffix="°C" inputMode="numeric" maxLength={3} value={weather.high}
          error={submitted ? highError : undefined} onValueChange={(high) => setManualWeather({ ...weather, high })} />
        <TextField label="Low temperature" required={completeWeather} optional={!completeWeather} suffix="°C" inputMode="numeric" maxLength={3} value={weather.low}
          error={submitted ? lowError : undefined} onValueChange={(low) => setManualWeather({ ...weather, low })} />
        <SelectField label="Conditions" span="full" required={completeWeather} optional={!completeWeather} value={weather.condition} options={skyOptions} placeholder="Choose conditions"
          error={submitted ? conditionError : undefined}
          onValueChange={(condition) => setManualWeather({ ...weather, condition: condition as WeatherCondition })} />
      </FormGrid>
      <Button type="button" size="sm" variant="tertiary" onClick={() => {
        setManualWeather(automatic ? undefined : asWeatherDraft());
        setWeatherOpen(false);
        requestAnimationFrame(() => weatherToggle.current?.focus());
      }}>{automatic ? "Use automatic weather" : "Clear weather"}</Button>
    </div>}
  </section>;

  const photoUrl = <TextField label="Photo URL" optional value={hasLocalUpload ? "" : draft.image} placeholder="https://…" inputMode="url" maxLength={2000}
    error={submitted ? photoError : undefined} onValueChange={(image) => update({ image })} />;
  const photoInventory = <>
    <MediaInventory label="Day photo" value="" onChange={(src) => {
      const selected = coverPhotoUrl(src);
      if (!selected) { setPhotoPickerError("Choose a smaller photo or use a photo URL."); return; }
      update({ image: selected });
      setNotice("Photo selected.");
      setPhotoPicker(false);
      if (suggestionsInFields) requestAnimationFrame(() => choosePhotoButton.current?.focus());
    }} />
    {photoPickerError && <p className="lb-error" role="alert">{photoPickerError}</p>}
  </>;

  return <SidePanel title={`Edit day ${dayIndex + 1}`} description={date ? dayDateLabel(date, " ") : undefined} mode={mode} onClose={onClose}
    footer={<div className="lb-panel-actions">
      <Button type="button" onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit" form={formId} disabled={waitForWeather}>Save day</Button>
    </div>}>
    <form ref={form} className="journey-day-editor" id={formId} onSubmit={save} noValidate>
      <div className="journey-day-editor-field">
        <LocationField label="Location" placeholder="Enter a city or place" value={draft.location}
          places={suggestionsInFields ? routePlaces : places} placesById={suggestionsInFields ? routePlacesById : placesById}
          error={submitted ? locationError : undefined} onValueChange={(location) => update({ location })} />
        {routeLocation && <p className="journey-day-editor-context"><Icon name="route" size="xs" />
          {suggestionsInFields && draft.location.trim() === routeLocation ? "From route" : `Route stop · ${routeLocation}`}
        </p>}
      </div>
      {automatic && !suggestionsInFields && weatherSection}
      {!suggestionsInFields && <details className="journey-day-editor-suggestions">
        <summary>Suggestions</summary>
        <div className="journey-day-editor-field">
          {region || suggestedPhoto || (!automatic && suggestedWeather) ? <>
            <p className="journey-day-editor-source">
              For <strong>{destination}</strong>{!draft.location.trim() && <span> · From the route stop</span>}
            </p>
            {region && <>
              <Suggestion label="Use title" onUse={() => apply("title", region.title)}>{region.title}</Suggestion>
              <Suggestion label="Use description" onUse={() => apply("description", region.intro)}>{region.intro}</Suggestion>
            </>}
            {suggestedPhoto && <Suggestion label="Use photo" onUse={() => apply("image", suggestedPhoto)}>
              <img src={suggestedPhoto} alt="" /> <span>{destination} photo</span>
            </Suggestion>}
            {!automatic && suggestedWeather && <Suggestion label="Use weather" onUse={applyWeather}>
              <span>{suggestedWeather.highC}° / {suggestedWeather.lowC}° · {conditionWords[suggestedWeather.condition]}</span>
            </Suggestion>}
          </> : <p className="journey-day-editor-source">{suggestionPlace ? `No suggestions for ${destination}.` : "Enter a location to see suggestions."}</p>}
        </div>
      </details>}
      <TextField ref={titleInput} label="Day title" optional maxLength={90} value={draft.title} onValueChange={(title) => update({ title })} />
      <TextArea ref={descriptionInput} label="Description" optional rows={2} maxLength={600} value={draft.description} onValueChange={(description) => update({ description })} />
      <div className="journey-day-editor-field">
        <div className="journey-day-editor-photo-actions">
          {draftPhoto && <img className="journey-day-editor-preview" src={draftPhoto} alt="Day photo preview" />}
          <Button ref={choosePhotoButton} type="button" size="sm" leadingIcon="image"
            aria-expanded={suggestionsInFields ? photoPicker : undefined}
            onClick={() => { setPhotoPickerError(""); setPhotoPicker(!suggestionsInFields || !photoPicker); }}>
            {suggestionsInFields && photoPicker ? "Hide photo options" : suggestionsInFields && draftPhoto ? "Change photo" : "Choose photo"}
          </Button>
          {draftPhoto && <Button type="button" size="sm" variant="tertiary" onClick={() => {
            update({ image: "" });
            choosePhotoButton.current?.focus();
          }}>Remove photo</Button>}
        </div>
        {suggestionsInFields ? photoPicker && <div className="journey-day-editor-field">{photoUrl}{photoInventory}</div>
          : <details ref={photoLink} className="journey-day-editor-photo-link">
          <summary>Use a photo link</summary>
          {photoUrl}
        </details>}
      </div>
      {(!automatic || suggestionsInFields) && weatherSection}
      <span className="lb-sr" role="status">{notice}</span>
      {saveError && <p className="lb-error" role="alert">{saveError}</p>}
    </form>
    {!suggestionsInFields && photoPicker && <Modal open title="Choose day photo" description="Upload a photo or choose one from your media."
      onOpenChange={setPhotoPicker} onCloseAutoFocus={(event) => {
        event.preventDefault();
        requestAnimationFrame(() => choosePhotoButton.current?.focus());
      }} footer={<Button type="button" onClick={() => setPhotoPicker(false)}>Close</Button>}>
      {photoInventory}
    </Modal>}
  </SidePanel>;
}
