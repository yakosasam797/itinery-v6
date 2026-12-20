import { createFormatters } from "@paryatech/format";
import type { BrandKit } from "../../brand/brand-theme";
import { withBrandEmailDomain } from "../../brand/example-brand-kit";
import { usesLocationWeather, weatherFor } from "../../weather/weather-normals";
import { publicCustomerContact } from "../customer-contact";
import type { PlannerDay, PlannerProposal } from "../direction-model";
import type { Service } from "../model";
import { calculatePaymentPlan, defaultSchedule, resolvePaymentPlan, type CustomerMove, type CustomerProposalDocument,
  type CustomerStay, type CustomerTierView } from "../v4b/contracts";
import { coverPhotoUrl, publicCoverPhotos, type CoverPhoto } from "./cover-content";
import { copy } from "./customer-copy";
import { migratedDayMedia, publicMediaUrl, publicPastGuests, type DayMedia } from "./customer-data";
import { isVariantC, isVariantD, isVariantH, isVariantJ, isVariantK, isVariantL, isVariantQ } from "../variant";
import { peopleWords } from "../v4k/party-words";
import { dayPhotos, planEntries } from "../v4h/day-plan";
import { routePhotoCredits } from "../route-first/photos";
import { customerTransportMedia } from "./transport-media";

export type CustomerVariant = "guide" | "heritage" | "rajasthan" | "bali";
export type CustomerItinerary = ReturnType<typeof customerItinerary>;
export type CustomerDay = CustomerItinerary["days"][number];
export type CustomerPicture = DayMedia & { caption: string; focus?: CoverPhoto["focus"]; placeId?: string };
export type PhotoAttribution = { src: string; label: string; author?: string; source?: string; license?: string; licenseUrl?: string };
export interface CustomerOptionSelection {
  tier?: CustomerTierView;
  familyId?: string;
  locked: boolean;
  previewWhatsApp?: boolean;
  onTierSelect: (id: string) => void;
  onFamilySelect: (id: string) => void;
}

const format = createFormatters();
export const money = (amount: number) => format.money(amount, { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });
const cleanPlace = (place: string) => place.trim().toLowerCase();
const publicLeadName = (name: string | undefined) => {
  const value = name?.trim() ?? "";
  return /^unnamed caller$/i.test(value) ? "" : value;
};

/** Staff placeholders ("As quoted") never reach the customer: an unset room type or meal plan is left out. */
const placeholders = new Set(["as quoted", "confirmed supplier room"]);
export function customerFact(value: string | undefined) {
  const text = value?.trim() ?? "";
  return placeholders.has(text.toLowerCase()) ? "" : text;
}

export function dateAt(start: string, offset = 0) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return;
  const date = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(+date) || date.toISOString().slice(0, 10) !== start) return;
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

const isTransport = ({ type }: Service) => type === "Transfer" || type === "Flight";
const isArrangementMove = (service: Service) => isTransport(service) || service.type === "Train" || service.type === "Ferry";
const civil = (date: Date | undefined) => date?.toISOString().slice(0, 10) ?? "";

/** Earlier public documents keep their structured stays and transfers in the day plan. */
/** Optional V4 · C card media; keys are only added when present so B's records stay unchanged. */
function serviceMedia(service: Service) {
  const { photo, vehicle } = service;
  const src = publicMediaUrl(photo);
  const facts = vehicle && typeof vehicle.type === "string" && vehicle.type.trim()
    ? { type: vehicle.type.trim().slice(0, 40), seats: Math.max(0, Math.round(Number(vehicle.seats) || 0)),
      bags: Math.max(0, Math.round(Number(vehicle.bags) || 0)), ...(vehicle.ac ? { ac: true } : {}) } : undefined;
  return { ...(src ? { photo: src } : {}), ...(facts ? { vehicle: facts } : {}), ...(service.tierGroup && isVariantD() ? { tierGroup: service.tierGroup } : {}) };
}

export function itineraryLogistics(proposal: PlannerProposal, scoped = false) {
  const tripStart = dateAt(proposal.start);
  const stays: CustomerStay[] = [];
  const transport: CustomerMove[] = [];
  proposal.days.forEach((day, index) => {
    const date = civil(dateAt(proposal.start, index));
    for (const service of day.services) {
      const stay = service.customerStay;
      if (service.type === "Stay") {
        const checkIn = stay?.checkIn || date;
        const checkOut = stay?.checkOut || civil(dateAt(proposal.start, index + 1));
        const from = dateAt(checkIn);
        const to = dateAt(checkOut);
        const startDay = from && tripStart ? Math.round((+from - +tripStart) / 86400000) + 1 : index + 1;
        const nights = from && to ? Math.max(0, Math.round((+to - +from) / 86400000)) : 1;
        stays.push({ id: service.id, anchor: `stay-${service.id}`, title: service.title, image: service.image,
          location: day.location.split("→").at(-1)?.trim() ?? day.location,
          startDay, endDay: startDay + nights, checkIn, checkOut, nights, rooms: stay?.rooms ?? 0,
          roomType: customerFact(stay?.roomType), mealPlan: customerFact(stay?.mealPlan), familyRooms: [], ...serviceMedia(service) });
      }
      if ((scoped ? isArrangementMove : isTransport)(service)) {
        const flight = service.type === "Flight";
        transport.push({ id: service.id, type: flight ? "Flight" : "Transfer", day: index + 1, date, time: service.time,
          title: service.title, detail: "", description: service.description, ...serviceMedia(service),
          ...(scoped && !flight && customerTransportMedia(service)) });
      }
    }
  });
  stays.sort((a, b) => a.startDay - b.startDay);
  transport.sort((a, b) => a.day - b.day || (a.time || "").localeCompare(b.time || ""));
  const dayStays: CustomerTierView["dayStays"] = Object.fromEntries(proposal.days.map((_, index) => {
    const day = index + 1;
    const stay = index < proposal.days.length - 1 && stays.find(({ startDay, endDay }) => day >= startDay && day < endDay);
    return [day, stay ? { title: stay.title, anchor: stay.anchor } : null];
  }));
  return { stays, transport, dayStays };
}

function dayPictures(day: PlannerDay, credits: Map<string, PhotoAttribution>, isTransportPhoto: (src: string) => boolean,
  staffAuthored?: true, logisticsOnly = false): CustomerPicture[] {
  const photo = (value: string | undefined, caption: string, validate = publicMediaUrl): CustomerPicture[] => {
    const src = validate(value);
    return src ? [{ kind: "photo", src, caption: credits.get(src)?.label || caption }] : [];
  };
  const uploads = migratedDayMedia(day).map((asset) => ({ ...asset, caption: asset.caption || credits.get(asset.src)?.label || day.title }));
  const services = (entries: Service[]) => entries.flatMap((service) => photo(service.image, service.title));
  const candidates = [
    // V4 · L: the day's main photo is its region photo, captioned with the place.
    ...photo(day.image, isVariantL() && day.location ? day.location : day.title, staffAuthored ? coverPhotoUrl : publicMediaUrl),
    ...services(day.services.filter(({ type }) => type === "Experience")),
    ...(logisticsOnly ? [] : services(day.services.filter(({ type }) => type === "Stay"))),
    ...uploads,
    ...services(day.services.filter((service) => !(logisticsOnly ? isArrangementMove : isTransport)(service) && service.type !== "Experience" && service.type !== "Stay")),
  ];
  const seen = new Set<string>();
  return candidates.filter(({ src, kind }) => {
    if (seen.has(src) || (kind === "photo" && isTransportPhoto(src))) return false;
    seen.add(src);
    return true;
  });
}

function placePictures(day: Pick<PlannerDay, "plan" | "services">): CustomerPicture[] {
  const placeLines = (day.plan ?? []).filter((line) => !line.serviceId);
  const places = day.services.filter(({ type }) => type === "Place");
  return [...placeLines, ...places].flatMap(({ id, title, image }) => {
    const src = publicMediaUrl(image);
    const caption = title.trim();
    return src && caption ? [{ kind: "photo", src, caption, placeId: id }] : [];
  });
}

export function customerItinerary(source: CustomerProposalDocument, kit: BrandKit, complete: boolean, attributions: PhotoAttribution[], onlineUrl: string,
  variant?: CustomerVariant, stopPhotos?: ReadonlyMap<string, PhotoAttribution>, selection?: CustomerOptionSelection) {
  const tier = selection?.tier;
  const client = selection ? publicLeadName(source.client) : source.client;
  const scoped = source.itineraryPresentation === "route-first";
  const proposal = tier ? { ...source, client, days: scoped ? source.days : tier.days ?? source.days, customerQuote: tier.quote, priceBreakdown: tier.priceBreakdown }
    : client !== source.client ? { ...source, client } : source;
  const options = selection ? source.tiers ?? [] : [];
  const logistics = selection ? tier ?? itineraryLogistics(source, scoped) : undefined;
  const optionName = options.length > 1 ? tier?.name : undefined;
  complete = tier ? tier.priceBreakdown.status === "ready" : complete || Boolean(proposal.priceBreakdown?.fixed);
  const creditMap = new Map([...routePhotoCredits, ...attributions].map((credit) => [credit.src, credit]));
  const transportPhotos = new Set(proposal.days.flatMap(({ services }) => services.filter(scoped ? isArrangementMove : isTransport).map(({ image }) => publicMediaUrl(image))));
  const isTransportPhoto = (src: string) => transportPhotos.has(src) || /\/sample-transfer\.jpg(?:[?#]|$)/i.test(src);
  const h = scoped || isVariantH();
  const days = proposal.days.map((day, index) => {
    const date = dateAt(proposal.start, index);
    const dateLabel = date?.toISOString().slice(0, 10);
    // V4 · L: a flight also shows on its own day (time, from → to, airline) — transfers stay in Getting around only.
    const dayServices = selection ? day.services.filter((service) => service.type !== "Stay"
      && (!(scoped ? isArrangementMove : isTransport)(service) || ((scoped || isVariantL()) && service.type === "Flight"))) : day.services;
    // V4 · H: the day plan reads the editor's timed lines in order, with the day's activities placed among them.
    const services = h ? planEntries(day.plan, dayServices) : dayServices;
    const pictures = dayPictures(day, creditMap, isTransportPhoto, proposal.staffAuthoredDays, scoped && Boolean(selection));
    return { ...day, services, number: index + 1, date: dateLabel ? format.dayLabel(dateLabel).replace(",", "") : "",
      tonight: (!scoped || options.length < 2) && index < proposal.days.length - 1 ? logistics?.dayStays[index + 1] : null,
      storyOnly: Boolean(selection),
      pending: Boolean(selection && (scoped || !complete) && !(scoped ? services : day.services).length && !day.description?.trim() && !pictures.length
        && (!day.title.trim() || cleanPlace(day.title) === cleanPlace(day.location))),
      weather: dateLabel && (!proposal.staffAuthoredDays || day.weatherOverride || usesLocationWeather())
        ? weatherFor(day.location, dateLabel, day.weatherOverride) : undefined,
      pictures, hasLead: false, optionalPrices: (scoped ? source : proposal).priceBreakdown?.optional };
  });
  const start = dateAt(proposal.start);
  const end = dateAt(proposal.start, Math.max(0, days.length - 1));
  const dates = start && end ? format.dateRange(proposal.start, end.toISOString().slice(0, 10)) : "";
  const nights = proposal.route?.stops.reduce((total, stop) => total + stop.nights, 0) ?? Math.max(0, days.length - 1);
  const length = days.length ? `${days.length} ${days.length === 1 ? "day" : "days"} · ${nights} ${nights === 1 ? "night" : "nights"}` : "";
  const children = proposal.children || 0;
  const infants = proposal.infants || 0;
  const adults = Math.max(0, proposal.travelers - children - infants);
  const ageLabel = children === 1 && selection ? "age\u00a0" : children === 1 ? "age " : "ages ";
  // V4 · K: the same words as the staff surfaces ("4 adults · 2 children (4, 6)"); infants count as children.
  const travellers = isVariantK() && !isVariantQ() ? peopleWords(adults, (proposal.childAges?.length === children + infants ? proposal.childAges
    : Array.from({ length: children + infants }, () => null)), { flagMissing: false }) : [
    adults && `${adults} ${adults === 1 ? "adult" : "adults"}`,
    children && `${children} ${children === 1 ? "child" : "children"}${proposal.childAges?.length === children ? ` (${ageLabel}${proposal.childAges.join(", ")})` : ""}`,
    infants && `${infants} ${infants === 1 ? "infant" : "infants"}`,
  ].filter(Boolean).join(" · ");
  const routeStart = proposal.route?.startCity || days[0]?.location;
  const routeEnd = proposal.route?.endCity || days.at(-1)?.location;
  const route = routeStart && routeEnd ? routeStart === routeEnd ? `Round trip from ${routeStart}` : `${routeStart} → ${routeEnd}` : routeStart;
  const coverUrl = publicMediaUrl(proposal.cover);
  const cover = coverUrl && !isTransportPhoto(coverUrl) ? coverUrl : undefined;
  const itineraryPlaces = new Map<string, {
    name: string; nights: number; day: number; dayCount: number; lastDay: number; picture?: CustomerPicture;
  }>();
  for (const day of days) {
    for (const piece of day.location.split("→")) {
      const name = piece.trim();
      if (!name) continue;
      const key = cleanPlace(name);
      const place = itineraryPlaces.get(key);
      if (place) {
        if (place.lastDay !== day.number) place.dayCount += 1;
        place.lastDay = day.number;
        continue;
      }
      const stopPhoto = stopPhotos?.get(name);
      const picture: CustomerPicture | undefined = stopPhoto && { kind: "photo", src: stopPhoto.src, caption: stopPhoto.label };
      itineraryPlaces.set(key, { name, nights: 0, day: day.number, dayCount: 1, lastDay: day.number, picture });
    }
  }
  if (isVariantJ()) {
    // V4 · J: a place's nights come from the day plan (the night after a day belongs to where that day ends), so a
    // place with booked nights never reads as a day visit, even when the stored route's stops name other cities.
    days.slice(0, -1).forEach((day) => {
      const place = itineraryPlaces.get(cleanPlace(day.location.split("→").at(-1) ?? ""));
      if (place) place.nights += 1;
    });
  } else for (const stop of proposal.route?.stops ?? []) {
    const place = itineraryPlaces.get(cleanPlace(stop.city));
    if (place) place.nights += stop.nights;
    else itineraryPlaces.set(cleanPlace(stop.city), { name: stop.city, nights: stop.nights, day: 1, dayCount: 0, lastDay: 0 });
  }
  const places = [...itineraryPlaces.values()];
  const gallery = [...(cover ? [{ kind: "photo" as const, src: cover, caption: creditMap.get(cover)?.label || proposal.destination }] : []),
    ...places.flatMap((place) => place.picture && variant !== "rajasthan" ? [place.picture] : []),
    ...days.flatMap((day) => day.pictures.filter((picture) => picture.kind === "photo"))];
  const coverChoices = [...new Map(gallery.map((photo) => [photo.src, photo])).values()];
  const editedPhotos = proposal.coverPhotos && publicCoverPhotos(proposal.coverPhotos).slice(0, variant === "rajasthan" ? 3 : 1).map(({ src, alt, focus }): CustomerPicture => ({ kind: "photo", src, caption: alt, focus }));
  const routePhotos = new Set(places.flatMap(({ picture }) => picture ? [picture.src] : []));
  // V4 · L round 3: until staff choose a cover, it is Day 1's first photo (its region photo); Day 1 keeps it too.
  const lCover = isVariantL() && !editedPhotos ? days[0]?.pictures.find(({ kind }) => kind === "photo") : undefined;
  const coverCandidates = editedPhotos ?? (lCover
    ? [lCover, ...(variant === "rajasthan" ? coverChoices.filter(({ src }) => src !== lCover.src && !routePhotos.has(src)).slice(0, 2) : [])]
    : variant === "rajasthan"
    ? coverChoices.filter(({ src }) => !routePhotos.has(src)).slice(0, 3) : coverChoices.slice(0, 1));
  const placed = new Set<string>();
  const claim = (src: string) => {
    if (placed.has(src)) return false;
    placed.add(src);
    return true;
  };
  const primaryCoverPhotos = coverCandidates.filter(({ src }) => claim(src));
  if (lCover) placed.delete(lCover.src);
  const freshPhoto = (photo: CustomerPicture) => photo.kind === "photo" && !placed.has(photo.src);
  // V4 · C shows a photo for every route stop. Trip guide stop photos double as its cover alternates, so they are not claimed.
  const routeEverywhere = isVariantC();
  const unclaimedRoute = routeEverywhere && variant === "guide";
  for (const place of places) {
    if (!routeEverywhere && (variant === "guide" || (variant === "bali" && !place.nights))) place.picture = undefined;
    if (place.picture && !unclaimedRoute && !claim(place.picture.src)) place.picture = undefined;
  }
  for (const day of days) {
    const lead = day.pictures.find(freshPhoto);
    if (!lead) continue;
    claim(lead.src);
    day.hasLead = true;
    day.pictures = [lead, ...day.pictures.filter(({ src }) => src !== lead.src)];
  }
  for (const place of places) {
    if (place.picture || (!routeEverywhere && (variant === "guide" || (variant === "bali" && !place.nights)))) continue;
    if (unclaimedRoute) {
      place.picture = days[place.day - 1]?.pictures.find(({ kind }) => kind === "photo");
      continue;
    }
    const picture = days[place.day - 1]?.pictures.find(freshPhoto);
    if (picture) {
      place.picture = picture;
      claim(picture.src);
    }
  }
  const guestCandidates = variant === "rajasthan" || variant === "bali"
    ? publicPastGuests(proposal.pastGuests).filter(({ src, place }) =>
      !placed.has(src) && itineraryPlaces.has(cleanPlace(place))) : [];
  const guests = guestCandidates.length >= 4 ? guestCandidates.filter(({ src }) => claim(src)) : [];
  const coverPhotos = variant === "guide" && !editedPhotos
    ? [...primaryCoverPhotos, ...coverChoices.filter(freshPhoto).slice(0, 4)] : primaryCoverPhotos;
  coverPhotos.forEach(({ src }) => claim(src));
  for (const day of days) {
    day.pictures = day.pictures.flatMap((picture, index) => {
      if (index === 0 && day.hasLead) return [picture];
      if (!claim(picture.src)) return [];
      return [picture.poster && !claim(picture.poster) ? { ...picture, poster: undefined } : picture];
    });
  }
  // V4 · H: a day's own gallery (chosen in the day editor) always shows in that day, main photo first,
  // even when the cover or a route stop also uses one of its photos.
  if (h) for (const day of days) {
    const own = dayPhotos(day).map((media) => day.pictures.find(({ src }) => src === media.src)
      ?? { ...media, caption: media.caption || (isVariantL() && day.location ? day.location : day.title) });
    if (!own.length) continue;
    const ownSources = new Set(own.map(({ src }) => src));
    day.pictures = [...own, ...day.pictures.filter(({ src }) => !ownSources.has(src))];
    day.hasLead = own[0].kind === "photo";
  }
  if (proposal.itineraryPresentation === "route-first") for (const day of days) {
    const places = placePictures(proposal.days[day.number - 1]);
    if (!places.length) continue;
    // Keep each place's caption even when its image is also on the cover or another day.
    const photos = new Set(places.map(({ src }) => src));
    const existing = day.pictures.filter(({ src }) => !photos.has(src));
    const lead = existing[0]?.kind === "photo" ? existing[0] : undefined;
    day.pictures = lead ? [lead, ...places, ...existing.slice(1)] : [...places, ...existing];
    day.hasLead = true;
  }
  const contact = withBrandEmailDomain(publicCustomerContact(proposal.customerContact), kit);
  const firstName = contact?.name.split(/\s+/)[0] || "your planner";
  const destination = proposal.destination.split(",")[0] || proposal.title;
  const whatsapp = contact?.whatsapp?.replace(/\D/g, "");
  const previewNumber = selection?.previewWhatsApp
    ? [contact?.phone, kit.helpline].map((number) => number?.replace(/[\s()-]/g, ""))
      .find((number) => number && /^\+[1-9]\d{6,14}$/.test(number))?.slice(1)
    : undefined;
  const chatNumber = whatsapp ?? previewNumber;
  const wa = (message: string) => chatNumber ? `https://wa.me/${chatNumber}?text=${encodeURIComponent(message)}` : undefined;
  const phone = contact?.phone || (!whatsapp && !contact?.email ? kit.helpline : undefined);
  const quote = complete ? proposal.customerQuote : undefined;
  const total = quote?.total ?? (complete ? proposal.quotedPrice : undefined);
  const acceptedAt = proposal.decision?.status === "Accepted" ? proposal.decision.at : undefined;
  const plan = tier?.priceBreakdown.status === "ready" ? tier.payments
    : selection && !tier && total && total > 0
      ? calculatePaymentPlan(defaultSchedule, [{ familyId: "all", name: "Your trip", total, tcs: proposal.priceBreakdown?.tcs?.amount ?? 0 }],
        "lead", proposal.start)
      : undefined;
  const payments = plan && acceptedAt && !plan.acceptedAt
    ? resolvePaymentPlan(plan, { acceptedAt, travelStart: proposal.start }) : plan;
  const proxy = " · nearby climate proxy";
  const sourceNames = days.flatMap((day) => day.weather?.source || []);
  const weatherNote = days.some(({ weather }) => weather?.forecastDate)
    ? "Forecasts can change. Typical weather shows monthly estimates." : copy.weatherFooter;
  const sources = [...new Set(sourceNames.map((source) => source.replace(proxy, "")))].map((source) =>
    sourceNames.includes(source + proxy) ? source + " (includes nearby climate estimates)." : source + ".");
  const usedSources = new Set([...days.flatMap(({ pictures }) => pictures.map(({ src }) => src)),
    ...places.flatMap(({ picture }) => picture ? [picture.src] : []), ...coverPhotos.map(({ src }) => src), ...guests.map(({ src }) => src)]);
  const credits = [...creditMap.values()].filter(({ src, author }) => author && usedSources.has(src));
  const dayRows: { day: (typeof days)[number]; pendingDays?: typeof days }[] = [];
  for (const day of days) {
    const previous = dayRows.at(-1)?.pendingDays;
    if (day.pending && previous) previous.push(day);
    else dayRows.push({ day, pendingDays: day.pending ? [day] : undefined });
  }
  return { proposal, kit, days, dayRows, dates, length, travellers, route, places, coverPhotos, coverChoices, contact, firstName, destination, phone,
    whatsapp: wa(copy.whatsappTrip(firstName, destination, dates)),
    whatsappChanges: wa(copy.whatsappChanges(firstName, destination)),
    quote, hasTax: (proposal.priceBreakdown?.taxTotal ?? quote?.tax ?? 0) > 0,
    total: typeof total === "number" && total > 0 ? total : undefined, guests, sources, weatherNote, credits, onlineUrl,
    selection, options, optionName, logistics, families: selection ? source.families ?? [] : [],
    leadName: selection ? publicLeadName(source.leadName) || client : source.leadName ?? client, acceptedDate: acceptedAt && format.date(acceptedAt),
    familyPrices: tier?.priceBreakdown, payments };
}
