import { useEffect, useId, useRef, useState } from "react";
import { Button, Icon, type IconName } from "@paryatech/ui";
import { WeatherIcon } from "../../weather/weather-icon";
import { forecastConditionWords, forecastSource, type WeatherNormal } from "../../weather/weather-normals";
import type { Service } from "../model";
import { copy, journeyCopy } from "./customer-copy";
import { isVariantE, isVariantL } from "../variant";
import { customerFact, dateAt, money, type CustomerDay, type CustomerPicture, type CustomerVariant } from "./customer-itinerary";

export type OpenPictures = (photos: CustomerPicture[], selected: number) => void;

const conditions = {
  sunny: "mostly sunny", "partly-cloudy": "sun and some cloud", cloudy: "often cloudy",
  "light-showers": "light showers likely", rainy: "rain most days", storms: "afternoon storms likely",
  hazy: "hazy and warm", cold: "cold, dry days", snow: "snow possible",
};
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function WeatherChip({ weather, place, compact = false, plain = false }: {
  weather?: WeatherNormal; place: string; compact?: boolean; plain?: boolean;
}) {
  if (!weather) return null;
  const { highC, lowC, condition, month, advice, forecastDate } = weather;
  const conditionPhrase = (forecastDate ? forecastConditionWords : conditions)[condition];
  const monthName = months[month - 1];
  const placeName = place.split("→").at(-1)?.trim();
  const label = `${forecastDate ? `Forecast for ${placeName} on ${Number(forecastDate.slice(-2))} ${monthName} by ${forecastSource}`
    : `Typical weather in ${placeName} in ${monthName}`}: high ${highC} degrees, low ${lowC} degrees, ${conditionPhrase}.`;
  const line = forecastDate ? `Forecast ${highC}° / ${lowC}° · ${conditionPhrase}` : copy.weather(highC, lowC, conditionPhrase);
  return <div className="cx-weather" data-compact={compact || undefined} data-plain={plain || undefined}>
    {plain ? <p>{line}</p> : <span className="cx-weather-chip" role="img" aria-label={label}>
      <WeatherIcon condition={condition} />{compact ? `${highC}°/${lowC}°` : line}
    </span>}
    {/* V4 · L round 4: no packing tip under the weather. */}
    {!compact && advice && !isVariantL() && <p>{advice}</p>}
  </div>;
}

export function DayMeta({ day, withNumber = true }: { day: CustomerDay; withNumber?: boolean }) {
  return <p className="cx-day-meta">
    {withNumber ? [copy.day(day.number), day.date, day.location].filter(Boolean).join(" · ") : <>
      {day.date && <span>{day.date}</span>}
      {day.date && day.location && <span className="cx-screen" aria-hidden="true"> · </span>}
      {day.location && <span>{day.location}</span>}
    </>}
  </p>;
}

export function DayHeader({ day, weather = true, meta = true }: { day: CustomerDay; weather?: boolean; meta?: boolean }) {
  const hasTitle = !day.storyOnly || Boolean(day.title.trim() && day.title.trim().toLowerCase() !== day.location.trim().toLowerCase());
  if (!hasTitle && !meta && !(weather && day.weather)) return null;
  return <header className="cx-day-header">
    {meta && <DayMeta day={day} />}
    {hasTitle && <h3>{day.title}</h3>}
    {weather && <WeatherChip weather={day.weather} place={day.location} />}
  </header>;
}

export function dayRange(day: CustomerDay, pendingDays?: CustomerDay[]) {
  const last = pendingDays?.at(-1)?.number ?? day.number;
  return last === day.number ? copy.day(day.number) : `Days ${day.number}–${last}`;
}

export function PendingDays({ days, className = "", filtered }: { days: CustomerDay[]; className?: string; filtered?: boolean }) {
  const [first, ...rest] = days;
  const places = [...new Set(days.map(({ location }) => location.trim()).filter(Boolean))];
  return <article id={`day-${first.number}`} className={`cx-day cx-pending-days ${className}`} data-filtered={filtered || undefined}>
    {rest.map(({ number }) => <span key={number} id={`day-${number}`} className="cx-pending-day-anchor" aria-hidden="true" />)}
    <p><strong>{dayRange(first, days)}</strong>{places.length > 0 && ` · ${places.join(" → ")}`} · Details coming soon</p>
  </article>;
}

import { objectPosition } from "./cover-content";

export function Picture({ photos, index, open, eager = false, decorative = false, captionPlace = false, srcSet, sizes }: {
  photos: CustomerPicture[]; index: number; open?: OpenPictures; eager?: boolean; decorative?: boolean;
  captionPlace?: boolean; srcSet?: string; sizes?: string;
}) {
  const photo = photos[index];
  if (!photo) return null;
  const image = photo.kind === "photo" ? photo.src : photo.poster;
  const captioned = captionPlace && Boolean(photo.placeId) && Boolean(photo.caption);
  const length = photo.durationS ? `${Math.floor(photo.durationS / 60)}:${String(photo.durationS % 60).padStart(2, "0")}` : "";
  const children = <>
    {image && <img src={image} srcSet={srcSet} sizes={sizes} alt={decorative ? "" : photo.caption}
      style={photo.focus ? { objectPosition: objectPosition(photo.focus) } : undefined}
      loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" />}
    {photo.kind === "video" && <span className="cx-video-badge" aria-hidden="true">▶ {length}</span>}
    {captioned && <span className="cx-photo-name" aria-hidden="true">{photo.caption}</span>}
  </>;
  return open ? <button type="button" className="cx-picture" data-kind={photo.kind} data-place-caption={captioned || undefined}
    aria-label={photo.kind === "video" ? `Play video${length ? `, ${length}` : ""}` : `See photo: ${photo.caption}`}
    onClick={() => open(photos, index)}>{children}</button>
    : <span className="cx-picture" data-place-caption={captioned || undefined}>{children}</span>;
}

function visibleMediaCount(day: CustomerDay, variant: CustomerVariant) {
  return variant === "rajasthan" ? 4 : variant === "heritage" ? Number(day.hasLead) : 3;
}

export function DayPhotos({ day, variant, open, part = "all" }: {
  day: CustomerDay; variant: CustomerVariant; open: OpenPictures; part?: "all" | "lead" | "strip";
}) {
  const shown = visibleMediaCount(day, variant);
  const lead = day.hasLead;
  const strip = day.pictures.slice(lead ? 1 : 0, shown);
  return <>
    {part !== "strip" && lead && <figure className="cx-day-lead"><Picture photos={day.pictures} index={0} open={open} captionPlace /></figure>}
    {part !== "lead" && strip.length > 0 && <div className="cx-day-strip">
      {strip.map((photo, index) => <Picture key={photo.placeId ?? photo.src} photos={day.pictures} index={index + Number(Boolean(lead))} open={open} captionPlace />)}
    </div>}
  </>;
}

export function DayMediaExpander({ day, variant, open, onlineUrl }: {
  day: CustomerDay; variant: CustomerVariant; open: OpenPictures; onlineUrl: string;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const shown = visibleMediaCount(day, variant);
  const extra = day.pictures.slice(shown);
  if (!extra.length) return null;
  const placeCaptions = extra.some(({ placeId }) => Boolean(placeId));
  const label = copy.moreMedia(extra.length, extra.filter(({ kind }) => kind === "video").length);
  const url = onlineUrl ? `${onlineUrl}#day-${day.number}` : `#day-${day.number}`;
  return <div className="cx-day-media" data-place-photos={placeCaptions || undefined}>
    <div className="cx-screen">
      <Button className="cx-control cx-more" fullWidth aria-expanded={expanded} aria-controls={id}
        trailingIcon={expanded ? "chevron-up" : "chevron-down"}
        onClick={() => setExpanded(!expanded)}><span className="cx-control-label">{expanded ? copy.lessMedia : label}</span></Button>
      {variant === "bali" && !placeCaptions && <Button className="cx-control cx-more cx-more-viewer" fullWidth
        trailingIcon="chevron-right" onClick={() => open(day.pictures, shown)}>
        <span className="cx-control-label">{label}</span>
      </Button>}
      <div className="cx-extra-grid" id={id} hidden={!expanded}>{expanded && extra.map(({ src, placeId }, index) =>
        <Picture key={placeId ?? src} photos={day.pictures} index={shown + index} open={open} captionPlace />)}</div>
    </div>
    {onlineUrl && <div className="cx-paper cx-print-extras">
      <p>{copy.printMedia(day.number)} <a href={url}>{url.replace(/^https?:\/\//, "")}</a></p>
    </div>}
  </div>;
}

/**
 * V4 · D+ day gallery (designer feedback 2026-11-25): one large photo with every photo as a thumbnail row under it.
 * The large photo advances on its own; hover, focus or reduced motion pause it, and a thumbnail picks one directly.
 */
export function DayGallery(props: { day: CustomerDay; open: OpenPictures; onlineUrl: string }) {
  return isVariantL() ? <CaptionedDayGallery {...props} /> : <PlainDayGallery {...props} />;
}

function PlainDayGallery({ day, open, onlineUrl }: { day: CustomerDay; open: OpenPictures; onlineUrl: string }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = day.pictures.length;
  const captioned = false;
  useEffect(() => {
    if (count < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setCurrent((index) => (index + 1) % count), 5000);
    return () => window.clearInterval(timer);
  }, [count, paused]);
  if (!count) return null;
  const index = Math.min(current, count - 1);
  const url = onlineUrl ? `${onlineUrl}#day-${day.number}` : `#day-${day.number}`;
  return <div className="cx-day-gallery" ref={root} data-captioned={captioned || undefined}
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={(event) => { if (!root.current?.contains(event.relatedTarget as Node)) setPaused(false); }}>
    <figure className="cx-day-lead" aria-live={paused ? "polite" : "off"} data-captioned={captioned || undefined}>
      <Picture key={day.pictures[index].src} photos={day.pictures} index={index} open={open} />
      {/* V4 · L: the place's name on the photo, on a soft scrim that leaves the image readable. */}
      {captioned && day.pictures[index].caption && <figcaption className="cx-photo-name" aria-hidden="true">{day.pictures[index].caption}</figcaption>}
    </figure>
    {count > 1 && <div className="cx-day-thumbs cx-screen" role="group" aria-label={`Day ${day.number} photos`}>
      {day.pictures.map((photo, thumb) => <button key={photo.src} type="button" className="cx-day-thumb"
        aria-pressed={thumb === index} aria-label={`Show photo ${thumb + 1} of ${count}: ${photo.caption}`}
        onClick={() => setCurrent(thumb)}>
        {photo.src && <img src={photo.src} alt="" loading="lazy" decoding="async" />}
        {photo.kind === "video" && <span className="cx-video-badge" aria-hidden="true">▶</span>}
        {captioned && photo.caption && <span className="cx-photo-name" aria-hidden="true">{photo.caption}</span>}
      </button>)}
    </div>}
    {count > 1 && onlineUrl && <div className="cx-paper cx-print-extras">
      <p>{copy.printMedia(day.number)} <a href={url}>{url.replace(/^https?:\/\//, "")}</a></p>
    </div>}
  </div>;
}

/**
 * V4 · L day gallery: the photos sit stacked and cross-fade, each with its own place name on it, so the caption
 * always fades in and out with its own image and there is never an empty frame under a new caption. The slideshow
 * only moves on to a photo that has finished loading; the selected thumbnail follows and scrolls into view.
 */
export function CaptionedDayGallery({ day, open, onlineUrl = "", autoAdvance = true }: {
  day: CustomerDay; open: OpenPictures; onlineUrl?: string; autoAdvance?: boolean;
}) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const count = day.pictures.length;
  const index = Math.min(current, Math.max(0, count - 1));
  const ready = (n: number) => {
    const image = lead.current?.querySelector<HTMLImageElement>(`[data-layer="${n}"] img`);
    return !image || (image.complete && image.naturalWidth > 0);
  };
  useEffect(() => {
    if (!autoAdvance || count < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setCurrent((n) => {
      const next = (Math.min(n, count - 1) + 1) % count;
      return ready(next) ? next : n;
    }), 5000);
    return () => window.clearInterval(timer);
  }, [autoAdvance, count, paused]);
  // Keep the selected thumbnail in view inside its own row (never scroll the page).
  useEffect(() => {
    const row = thumbs.current;
    const thumb = row?.children[index] as HTMLElement | undefined;
    if (!row || !thumb) return;
    const left = thumb.offsetLeft;
    if (left < row.scrollLeft || left + thumb.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollTo({ left: Math.max(0, left - (row.clientWidth - thumb.offsetWidth) / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [index]);
  if (!count) return null;
  const url = onlineUrl ? `${onlineUrl}#day-${day.number}` : `#day-${day.number}`;
  return <div className="cx-day-gallery" ref={root} data-captioned=""
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={(event) => { if (!root.current?.contains(event.relatedTarget as Node)) setPaused(false); }}>
    <figure ref={lead} className="cx-day-lead" data-captioned="" data-layered="" aria-live={!autoAdvance || paused ? "polite" : "off"}>
      {day.pictures.map((photo, n) => <div key={photo.placeId ?? (photo.src || n)} className="cx-lead-layer" data-layer={n} data-current={n === index || undefined}
        inert={n !== index} aria-hidden={n !== index || undefined}>
        <Picture photos={day.pictures} index={n} open={open} eager={autoAdvance && (n === index || n === (index + 1) % count)} />
        {photo.caption && <span className="cx-photo-name" aria-hidden="true">{photo.caption}</span>}
      </div>)}
    </figure>
    {count > 1 && <div ref={thumbs} className="cx-day-thumbs cx-screen" role="group" aria-label={`Day ${day.number} photos`}>
      {day.pictures.map((photo, thumb) => <button key={photo.placeId ?? (photo.src || thumb)} type="button" className="cx-day-thumb"
        data-place-caption={Boolean(photo.placeId) || undefined}
        aria-pressed={thumb === index} aria-label={`Show photo ${thumb + 1} of ${count}: ${photo.caption}`}
        onClick={() => setCurrent(thumb)}>
        {(photo.kind === "video" ? photo.poster : photo.src) &&
          <img src={photo.kind === "video" ? photo.poster : photo.src} alt="" loading="lazy" decoding="async" />}
        {photo.kind === "video" && <span className="cx-video-badge" aria-hidden="true">▶</span>}
        {photo.caption && <span className="cx-photo-name" aria-hidden="true">{photo.caption}</span>}
      </button>)}
    </div>}
    {count > 1 && onlineUrl && <div className="cx-paper cx-print-extras">
      <p>{copy.printMedia(day.number)} <a href={url}>{url.replace(/^https?:\/\//, "")}</a></p>
    </div>}
  </div>;
}

const serviceIcons: Record<string, IconName> = {
  Stay: "bed", Transfer: "car", Flight: "plane", Experience: "compass", Meal: "utensils", Place: "map-pin",
  Train: "train", Ferry: "ship", Extra: "ticket",
};
function stayDetails(stay: Service["customerStay"]) {
  if (!stay) return "";
  const start = dateAt(stay.checkIn);
  const end = dateAt(stay.checkOut);
  const nights = start && end ? Math.round((+end - +start) / 86400000) : 0;
  return [nights > 0 ? `${nights} ${nights === 1 ? "night" : "nights"}` : "", customerFact(stay.roomType), customerFact(stay.mealPlan)].filter(Boolean).join(" · ");
}

function EntryList({ items, variant, firstName, optionalPrices }: { items: Service[]; variant: CustomerVariant; firstName: string; optionalPrices?: CustomerDay["optionalPrices"] }) {
  return <ul className="cx-entries">
    {items.map((item) => {
      const stay = stayDetails(item.customerStay);
      return <li key={item.id} className="cx-entry">
        {variant === "guide" && <span className="cx-entry-icon"><Icon name={serviceIcons[item.type] ?? "compass"} size="lg" /></span>}
        {variant !== "bali" && <span className="cx-entry-time">{item.time || (item.type === "Stay" && variant === "guide" ? "Check-in" : item.type === "Highlight" ? "" : item.type)}</span>}
        <div>
          <strong>{item.title}</strong>{variant === "bali" && item.time && <span className="cx-meta"> · {item.time}</span>}
          {stay && <p>{stay}</p>}
          {item.description && <p>{item.description}</p>}
          {item.optional && <p className="cx-optional">{isVariantE() ? copy.optionalNoPrice : optionalPrices?.find(({ serviceId }) => serviceId === item.id)?.prices?.map(({ who, amount }) => money(amount) + " " + who).join(" · ")
            ?? copy.optional(optionalPrices ? "" : item.price > 0 ? money(item.price) : "", firstName)}</p>}
        </div>
      </li>;
    })}
  </ul>;
}

export function DayEntries({ day, variant, firstName }: { day: CustomerDay; variant: CustomerVariant; firstName: string }) {
  const entries = day.services.length === 0
    ? day.storyOnly && day.description?.trim() ? null : <p className="cx-free">{day.pending ? copy.pendingDay : copy.free(firstName)}</p>
    : <DayServiceEntries day={day} variant={variant} firstName={firstName} />;
  return <>{entries}
    {day.tonight && <p className="cx-b-tonight">
      <Icon name="bed" />{journeyCopy.tonight}
      <a className="cx-screen" href={`#${day.tonight.anchor}`}
        onClick={() => document.getElementById(day.tonight!.anchor)?.focus({ preventScroll: true })}>
        {day.tonight.title}<Icon name="arrow-down" size="sm" />
      </a>
      <span className="cx-paper">{day.tonight.title} (see Where you'll stay)</span>
    </p>}
  </>;
}

function DayServiceEntries({ day, variant, firstName }: { day: CustomerDay; variant: CustomerVariant; firstName: string }) {
  if (variant !== "bali") return <EntryList items={day.services} variant={variant} firstName={firstName} optionalPrices={day.optionalPrices} />;
  const groups = { Morning: [] as Service[], Afternoon: [] as Service[], Evening: [] as Service[], "During the day": [] as Service[] };
  for (const item of day.services) {
    const hour = item.time && /^\d{2}:\d{2}$/.test(item.time) ? Number(item.time.slice(0, 2)) : undefined;
    const group = hour === undefined ? item.type === "Stay" ? "Afternoon" : "During the day"
      : hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
    groups[group].push(item);
  }
  return <div className="cx-entry-groups">{Object.entries(groups).map(([group, items]) => items.length > 0 &&
    <div key={group}><h4>{group}</h4><EntryList items={items} variant={variant} firstName={firstName} optionalPrices={day.optionalPrices} /></div>)}</div>;
}
