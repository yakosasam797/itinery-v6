/**
 * V4 · G stay finder. Checks run in a fixed order per requested room and room type:
 *   (A) occupancy policy, then (B) price: base + supplements by age band and bed + specials + tax.
 *   (C) special requests are reported for hotel confirmation and never priced.
 *
 * It never makes a number up: a part without a printed rule is listed in `unresolved`, its line has
 * `amount: null`, and the total is marked as an estimate.
 */
import {
  basisLabels,
  type AgeBand, type MealPlanCode, type OccupantSupplement, type RateCardG, type RoomTypeG, type SeasonG,
  type UnpricedSpan,
} from "./rate-card-types";
import type {
  CandidateOffer, FindStaysOptions, FrozenStay, HotelAlternative, MatchClass, RateLine, RequestedRoom,
  RoomAssignment, RoomOccupant, RoomResolution, RoomTypeChoice, SpecialRequestStatus, StayRequirement,
} from "./stay-types";

const DAY = 86_400_000;
const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);
const within = (night: string, span: { from: string; to: string }) => night >= span.from && night <= span.to;
const unique = (items: string[]) => [...new Set(items)];
const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** The nights of a stay: check-in up to, not including, check-out. */
export function stayNights(checkIn: string, checkOut: string): string[] {
  const nights: string[] = [];
  for (let time = toTime(checkIn); time < toTime(checkOut); time += DAY) nights.push(toIso(time));
  return nights;
}

interface NightInfo {
  night: string;
  season?: SeasonG;
  unpriced?: UnpricedSpan;
  outside: boolean;
}

function nightInfo(card: RateCardG, night: string): NightInfo {
  return {
    night,
    season: card.seasons.find(({ windows }) => windows.some((window) => within(night, window))),
    unpriced: card.unpriced.find((span) => within(night, span)),
    outside: !within(night, card.validity),
  };
}

export function inAgeBand(age: number, band: AgeBand): boolean {
  if (band.minAge !== undefined && (band.minInclusive === false ? age <= band.minAge : age < band.minAge)) return false;
  if (band.maxAge !== undefined && (band.maxInclusive === false ? age >= band.maxAge : age > band.maxAge)) return false;
  return true;
}

const label = (occupant: RoomOccupant, index: number) =>
  occupant.label || `${occupant.category === "adult" ? "Adult" : occupant.category === "child" ? "Child" : "Infant"}${occupant.age !== undefined ? `, ${occupant.age}` : ""} (guest ${index + 1})`;

/** Whether a guest prices as a child on this card. Adults by traveller type never do. */
function pricesAsChild(card: RateCardG, occupant: RoomOccupant) {
  if (occupant.category === "adult") return false;
  return card.adultFromAge === undefined || occupant.age === undefined || occupant.age < card.adultFromAge;
}

function bedFits(occupant: RoomOccupant, supplement: OccupantSupplement) {
  if (occupant.bed === "extra-bed") return supplement.bed !== "no-bed";
  return supplement.bed === "no-bed" || supplement.bed === "unspecified";
}

function ageFits(card: RateCardG, occupant: RoomOccupant, supplement: OccupantSupplement) {
  if (supplement.appliesTo === "children" && !pricesAsChild(card, occupant)) return false;
  if (!supplement.ageBand) return true;
  if (occupant.age === undefined) {
    // An adult with no recorded age clears any lower bound and fails any upper bound.
    return occupant.category === "adult" && supplement.ageBand.maxAge === undefined;
  }
  return inAgeBand(occupant.age, supplement.ageBand);
}

/** The amount a supplement prints for this cell: a number, "n/a", or undefined when not printed. */
export function supplementAmount(supplement: OccupantSupplement, roomTypeId: string, meal: string, seasonId: string) {
  const scoped = supplement.amounts.filter((entry) =>
    (!entry.roomTypeIds || entry.roomTypeIds.includes(roomTypeId))
    && (!entry.mealPlans || entry.mealPlans.includes(meal as MealPlanCode))
    && (!entry.seasonIds || entry.seasonIds.includes(seasonId)));
  // The most specific entry wins, so a room-type N/A beats a card-wide amount.
  const specificity = (entry: (typeof scoped)[number]) =>
    (entry.roomTypeIds ? 4 : 0) + (entry.mealPlans ? 2 : 0) + (entry.seasonIds ? 1 : 0);
  return scoped.sort((a, b) => specificity(b) - specificity(a))[0]?.amount;
}

interface Placement {
  included: number[];
  extras: number[];
}

/** Regular-bed guests fill the included places first; others fill what is left, then become extras. */
function place(occupants: RoomOccupant[], included: number): Placement {
  const order: Record<RoomOccupant["bed"], number> = { own: 0, "extra-bed": 1, cnb: 2, shares: 3 };
  const indexes = occupants.map((_, index) => index).sort((a, b) => order[occupants[a].bed] - order[occupants[b].bed]);
  return { included: indexes.slice(0, included), extras: indexes.slice(included) };
}

interface Classified {
  index: number;
  candidates: OccupantSupplement[];
  complimentary?: OccupantSupplement;
}

/** Resolve one requested room in one room type: policy (A), then price (B). */
export function resolveRoom(
  card: RateCardG, room: RequestedRoom, roomType: RoomTypeG, nights: NightInfo[], meal: string,
): RoomResolution {
  const policy = roomType.policy;
  const blockers: string[] = [];
  const needsConfirmation: string[] = [];
  const warnings: string[] = [];
  const unresolved: string[] = [];
  const lines: RateLine[] = [];
  const occupants = room.occupants;
  const adults = occupants.filter(({ category }) => category === "adult").length;
  const minors = occupants.length - adults;
  const basis = basisLabels[roomType.basis];

  // (A) Occupancy policy.
  if (!occupants.length) blockers.push("The room has no guests.");
  if (policy.maxTotal !== undefined && occupants.length > policy.maxTotal)
    blockers.push(`${occupants.length} guests; ${roomType.name} takes at most ${policy.maxTotal}.`);
  if (policy.maxAdults !== undefined && adults > policy.maxAdults)
    blockers.push(`${adults} adults; ${roomType.name} takes at most ${policy.maxAdults}.`);
  if (policy.maxChildren !== undefined && minors > policy.maxChildren)
    blockers.push(`${minors} children; ${roomType.name} takes at most ${policy.maxChildren}.`);
  if (policy.minAdults !== undefined && adults < policy.minAdults)
    blockers.push(`${roomType.name} needs at least ${policy.minAdults} adult${policy.minAdults === 1 ? "" : "s"}.`);
  if (occupants.length && !adults) {
    if (policy.minorsAlone === "not-allowed") blockers.push("Children may not stay in a room without an adult.");
    else if (policy.minorsAlone === "unknown")
      needsConfirmation.push(`${room.label}: no adult in the room. The sheet does not say whether minors may stay alone; confirm with the hotel.`);
  }
  const own = occupants.filter(({ bed }) => bed === "own").length;
  if (own > policy.includedOccupancy)
    blockers.push(`${own} guests need a regular bed; ${roomType.name} is priced ${basis} (${policy.includedOccupancy} included).`);
  const { included, extras } = place(occupants, policy.includedOccupancy);
  if (policy.maxExtraGuests !== undefined && extras.length > policy.maxExtraGuests)
    blockers.push(`${extras.length} extra guests; ${roomType.name} takes at most ${policy.maxExtraGuests}.`);
  else if (policy.maxExtraGuests === undefined && policy.maxTotal === undefined && extras.length > 1)
    needsConfirmation.push(`${room.label}: ${extras.length} extra guests in one ${roomType.name}. The sheet states no maximum; confirm with the hotel.`);
  const extraBedGuests = extras.filter((index) => occupants[index].bed === "extra-bed");
  if (extraBedGuests.length && policy.extraBedAllowed === false) {
    const printed = card.supplements.find(({ kind }) => kind === "extra-bed" || kind === "extra-mattress");
    blockers.push(`${printed ? `${printed.label}: N/A` : "No extra bed"} for ${roomType.name}; this room needs an extra bed.`);
  }
  for (const note of roomType.notes ?? []) if (note.needsConfirmation) needsConfirmation.push(`${roomType.name}: ${note.text}`);
  if (blockers.length) return result();

  // Which printed rule prices each extra guest. Complimentary places are counted per room.
  let complimentaryUsed = 0;
  const classified: Classified[] = extras.map((index) => {
    const occupant = occupants[index];
    const candidates = card.supplements.filter((supplement) => bedFits(occupant, supplement) && ageFits(card, occupant, supplement));
    const free = candidates.find((supplement) => supplement.kind === "complimentary-child");
    if (free && (free.maxCount === undefined || complimentaryUsed < free.maxCount)) {
      complimentaryUsed += 1;
      if (free.maxCountScope === "not-stated")
        needsConfirmation.push(`${label(occupant, index)}: "${free.label}" does not say per room or per booking; confirm.`);
      return { index, candidates: [free], complimentary: free };
    }
    return { index, candidates: candidates.filter(({ kind }) => kind !== "complimentary-child") };
  });
  for (const { index, candidates } of classified) {
    const occupant = occupants[index];
    if (candidates.length) continue;
    if (occupant.age === undefined && occupant.category !== "adult") unresolved.push(`${label(occupant, index)}: age missing, so no rule can price this guest.`);
    else if (occupant.age !== undefined) {
      warnings.push(`Pricing rule does not clearly cover age ${occupant.age} — confirm with hotel`);
      unresolved.push(`${label(occupant, index)}: no printed rule for age ${occupant.age} with ${occupant.bed === "extra-bed" ? "an extra bed" : "no bed"}.`);
    } else unresolved.push(`${label(occupant, index)}: no printed extra-adult rule.`);
  }

  // (B) Price, night by night.
  for (const info of nights) {
    const season = info.season;
    if (!season) {
      const why = info.unpriced ? info.unpriced.reason : info.outside ? "outside the card's validity" : "no season covers this date";
      lines.push({ night: info.night, kind: "base", label: `${roomType.name} · ${meal}`, amount: null, note: why });
      unresolved.push(`${info.night}: no rate (${why}).`);
      continue;
    }
    const cell = roomType.rates[meal as MealPlanCode]?.[season.id];
    if (!cell) {
      blockers.push(`No ${meal} rate in ${season.name}.`);
      continue;
    }
    lines.push({
      night: info.night, seasonId: season.id, seasonName: season.name, kind: "base",
      label: `${roomType.name} · ${basis} · ${meal}`, amount: cell.amount,
      note: included.length < policy.includedOccupancy
        ? `${included.length} of ${policy.includedOccupancy} included places used` : undefined,
    });
    if (cell.flag) {
      warnings.push(`${roomType.name} ${meal} (${season.name}): ${cell.flag}`);
      needsConfirmation.push(`${roomType.name} ${meal} (${season.name}): ${cell.flag}`);
    }
    for (const { index, candidates, complimentary } of classified) {
      const occupant = occupants[index];
      if (!candidates.length) {
        lines.push({ night: info.night, seasonId: season.id, seasonName: season.name, kind: "supplement", label: label(occupant, index), occupantIndex: index, amount: null, note: "No printed rule" });
        continue;
      }
      if (complimentary) {
        lines.push({ night: info.night, seasonId: season.id, seasonName: season.name, kind: "supplement", label: complimentary.label, occupantIndex: index, amount: 0, note: "Complimentary" });
        continue;
      }
      const priced = candidates.map((supplement) => ({ supplement, amount: supplementAmount(supplement, roomType.id, meal, season.id) }));
      const numbers = priced.filter((entry): entry is { supplement: OccupantSupplement; amount: number } => typeof entry.amount === "number");
      const values = unique(numbers.map(({ amount }) => String(amount)));
      if (!numbers.length && priced.every(({ amount }) => amount === "n/a")) {
        blockers.push(`${priced[0].supplement.label}: N/A for ${roomType.name} (${season.name}).`);
        continue;
      }
      if (!numbers.length) {
        unresolved.push(`${label(occupant, index)}: "${candidates[0].label}" has no printed ${meal} rate in ${season.name}.`);
        lines.push({ night: info.night, seasonId: season.id, seasonName: season.name, kind: "supplement", label: candidates[0].label, occupantIndex: index, amount: null, note: `No ${meal} rate printed` });
        continue;
      }
      if (values.length > 1) {
        const options = numbers.map(({ supplement, amount }) => `"${supplement.label}" ${money(amount)}`).join(" or ");
        needsConfirmation.push(`${label(occupant, index)}: two printed rules apply (${options}); confirm which one.`);
        unresolved.push(`${label(occupant, index)}: ambiguous between ${options}.`);
        lines.push({ night: info.night, seasonId: season.id, seasonName: season.name, kind: "supplement", label: label(occupant, index), occupantIndex: index, amount: null, note: "Two rules apply" });
        continue;
      }
      const chosen = numbers[0];
      const unpriced = priced.filter(({ amount }) => amount === undefined);
      if (unpriced.length) {
        const others = unpriced.map(({ supplement }) => `"${supplement.label}"`).join(", ");
        needsConfirmation.push(`${label(occupant, index)}: also matches ${others}, which prints no ${meal} rate; confirm "${chosen.supplement.label}" applies.`);
      }
      if (occupant.bed === "extra-bed" && chosen.supplement.bed === "unspecified" && policy.extraBedAllowed === "unknown")
        needsConfirmation.push(`${label(occupant, index)}: "${chosen.supplement.label}" is priced, but the sheet does not say an extra bed is provided; confirm with the hotel.`);
      lines.push({
        night: info.night, seasonId: season.id, seasonName: season.name, kind: "supplement", label: chosen.supplement.label,
        occupantIndex: index, amount: chosen.amount,
        note: chosen.supplement.bed === "extra-mattress" && occupant.bed === "extra-bed" ? "Extra mattress, not a rollaway bed" : undefined,
      });
    }
    for (const special of card.specialSupplements) {
      if (special.dates === "not-stated" || !special.dates.some((span) => within(info.night, span))) continue;
      const children = occupants.filter((occupant) => pricesAsChild(card, occupant)).length;
      for (const charge of special.charges) {
        const count = charge.per === "room" ? 1 : charge.per === "adult" ? occupants.length - children : children;
        if (count) lines.push({ night: info.night, seasonId: season.id, seasonName: season.name, kind: "special", label: special.name, amount: charge.amount * count, note: `${money(charge.amount)} per ${charge.per}${count > 1 ? ` × ${count}` : ""}` });
      }
    }
  }
  const tax = card.priceColumns.priced.tax;
  if (tax.mode === "gst-extra" && tax.ratePercent !== undefined) {
    const taxable = lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
    lines.push({ night: nights[0]?.night ?? "", kind: "tax", label: `GST ${tax.ratePercent}%`, amount: Math.round((taxable * tax.ratePercent) / 100) });
  }
  return result();

  function result(): RoomResolution {
    const match: MatchClass = blockers.length ? "none" : needsConfirmation.length || unresolved.length ? "potential" : "full";
    return {
      roomTypeId: roomType.id,
      roomTypeName: roomType.name,
      basis: roomType.basis,
      match,
      lines: match === "none" ? [] : lines,
      ...(match !== "none" && { total: lines.reduce((sum, line) => sum + (line.amount ?? 0), 0) }),
      blockers: unique(blockers),
      needsConfirmation: unique(needsConfirmation),
      warnings: unique(warnings),
      unresolved: unique(unresolved),
    };
  }
}

const rank: Record<MatchClass, number> = { full: 0, potential: 1, none: 2 };
const byPreference = (a: RoomResolution, b: RoomResolution) =>
  rank[a.match] - rank[b.match] || (a.total ?? Infinity) - (b.total ?? Infinity);

function assign(card: RateCardG, room: RequestedRoom, nights: NightInfo[], meal: string, choice?: string): RoomAssignment {
  const all = card.roomTypes.map((roomType) => resolveRoom(card, room, roomType, nights, meal)).sort(byPreference);
  const eligible = all.filter(({ match }) => match !== "none");
  const ineligible = all.filter(({ match }) => match === "none");
  const picked = eligible.find(({ roomTypeId }) => roomTypeId === choice) ?? eligible[0];
  return {
    requestedRoomId: room.id,
    ...(picked && { roomTypeId: picked.roomTypeId, resolution: picked }),
    alternatives: eligible.filter((entry) => entry !== picked),
    ineligible,
  };
}

function requestStatuses(requirement: StayRequirement): SpecialRequestStatus[] {
  const requests = [...requirement.specialRequests, ...requirement.rooms.flatMap(({ specialRequests }) => specialRequests ?? [])];
  return requests.map((request) => ({
    request,
    status: request.status,
    note: request.status === "confirmed" ? "Confirmed by the hotel. Not priced."
      : request.status === "unable" ? "The hotel cannot do this. Not priced."
      : "Needs hotel confirmation. Not priced.",
  }));
}

/** One hotel's offer for the whole requirement. Pass `choice` to switch a room's room type. */
export function resolveOffer(requirement: StayRequirement, card: RateCardG, choice: RoomTypeChoice = {}): CandidateOffer {
  const nights = stayNights(requirement.checkIn, requirement.checkOut).map((night) => nightInfo(card, night));
  const blockers: string[] = [];
  const warnings: string[] = [];
  const needsConfirmation: string[] = [];
  const meal = requirement.mealPlan;
  const base = {
    hotel: {
      cardId: card.id, hotelId: card.hotel.id, name: card.hotel.name, city: card.hotel.city,
      vendorId: card.vendor.id, vendorName: card.vendor.name, source: card.source.file,
    },
    mealPlan: meal,
    currency: card.currency,
    nights: nights.length,
    seasonNights: groupSeasons(nights),
    tax: card.priceColumns.priced.tax,
    specialRequestStatus: requestStatuses(requirement),
  };
  if (!nights.length) blockers.push("Check-out must be after check-in.");
  if (!card.mealPlans.includes(meal as MealPlanCode))
    blockers.push(`Meal plan ${meal} is not offered (${card.mealPlans.join(", ")}).`);
  const outside = nights.filter(({ outside }) => outside);
  if (outside.length)
    blockers.push(`${outside.length === nights.length ? "Stay dates" : `${outside.length} night${outside.length === 1 ? "" : "s"}`} outside the card's validity (${card.validity.from} to ${card.validity.to}).`);
  if (blockers.length) {
    return { ...base, roomAssignments: [], match: "none", totalIsEstimate: false, warnings, blockers, needsConfirmation, uncoveredRoomIds: requirement.rooms.map(({ id }) => id) };
  }

  for (const span of card.unpriced) {
    if (nights.some(({ night }) => within(night, span))) needsConfirmation.push(`No rate printed for ${span.from} to ${span.to}: ${span.reason}`);
  }
  for (const special of card.specialSupplements) {
    if (special.dates === "not-stated") warnings.push(`"${special.asWritten}": the sheet gives no dates; check whether the stay falls in it.`);
  }
  const tax = card.priceColumns.priced.tax;
  if (tax.mode === "not-stated") warnings.push("Tax: the sheet prints no GST line. Confirm whether rates include GST.");
  if (tax.mode === "gst-inclusive" && !tax.confirmed) warnings.push(`Tax: ${tax.note ?? "GST treated as included."} Not confirmed by the hotel.`);

  const roomAssignments = requirement.rooms.map((room) => assign(card, room, nights, meal, choice[room.id]));
  const uncovered = roomAssignments.filter(({ resolution }) => !resolution);
  for (const assignment of uncovered) {
    const room = requirement.rooms.find(({ id }) => id === assignment.requestedRoomId)!;
    const reasons = unique(assignment.ineligible.flatMap(({ roomTypeName, blockers: why }) => why.map((text) => `${roomTypeName}: ${text}`)));
    blockers.push(`${room.label}: no room type fits. ${reasons.join(" ")}`.trim());
  }
  const placed = roomAssignments.filter(({ resolution }) => resolution);
  for (const { resolution, requestedRoomId } of placed) {
    const room = requirement.rooms.find(({ id }) => id === requestedRoomId)!;
    needsConfirmation.push(...resolution!.needsConfirmation.map((text) => text.startsWith(room.label) ? text : `${room.label}: ${text}`));
    warnings.push(...resolution!.warnings);
  }
  const blocked = requirement.sameHotel ? uncovered.length > 0 : placed.length === 0;
  if (!requirement.sameHotel && uncovered.length && placed.length)
    warnings.push(`This hotel places ${placed.length} of ${requirement.rooms.length} rooms; the rest need another hotel.`);
  const match: MatchClass = blocked ? "none"
    : placed.some(({ resolution }) => resolution!.match === "potential") || needsConfirmation.length ? "potential" : "full";
  const total = blocked ? undefined : placed.reduce((sum, { resolution }) => sum + (resolution!.total ?? 0), 0);
  return {
    ...base,
    roomAssignments,
    match,
    ...(total !== undefined && { total, perNight: nights.length ? total / nights.length : total }),
    totalIsEstimate: !blocked && placed.some(({ resolution }) => resolution!.unresolved.length > 0),
    warnings: unique(warnings),
    blockers: requirement.sameHotel || blocked ? unique(blockers) : [],
    needsConfirmation: unique(needsConfirmation),
    uncoveredRoomIds: uncovered.map(({ requestedRoomId }) => requestedRoomId),
  };
}

function groupSeasons(nights: NightInfo[]): CandidateOffer["seasonNights"] {
  const groups: CandidateOffer["seasonNights"] = [];
  for (const { night, season } of nights) {
    const id = season?.id ?? "unpriced";
    const group = groups.find(({ seasonId }) => seasonId === id);
    if (group) group.nights.push(night);
    else groups.push({ seasonId: id, seasonName: season?.name ?? "No rate", nights: [night] });
  }
  return groups;
}

const normalise = (text: string) => text.trim().toLowerCase();

/** Every hotel in `rateCards` that matches the destination, best first: full, potential, none. */
export function findStays(
  requirement: StayRequirement,
  rateCards: readonly RateCardG[],
  options: FindStaysOptions = {},
): CandidateOffer[] {
  const destination = normalise(requirement.destination);
  return rateCards
    .filter(({ hotel }) => !destination || [hotel.city, hotel.region].some((place) => normalise(place) === destination))
    .map((card) => resolveOffer(requirement, card, options.choices?.[card.id]))
    .filter(({ match }) => options.includeNone !== false || match !== "none")
    .sort((a, b) => rank[a.match] - rank[b.match] || (a.total ?? Infinity) - (b.total ?? Infinity));
}

/** Attach a hotel's proposed alternative without touching the requirement or the priced rooms. */
export function withAlternative(offer: CandidateOffer, alternative: HotelAlternative): CandidateOffer {
  return { ...offer, alternative: structuredClone(alternative) };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Snapshot an accepted stay: the hotel, room types and rate lines as priced today. */
export function freezeStay(offer: CandidateOffer, requirement: StayRequirement, card: RateCardG, at: string): FrozenStay {
  if (offer.match === "none") throw new Error("Cannot freeze an offer that does not fit the requirement.");
  const rooms = offer.roomAssignments.filter(({ resolution }) => resolution).map(({ requestedRoomId, resolution }) => ({
    requestedRoomId,
    roomTypeId: resolution!.roomTypeId,
    roomTypeName: resolution!.roomTypeName,
    lines: resolution!.lines,
    total: resolution!.total,
  }));
  return deepFreeze(structuredClone({
    frozenAt: at,
    cardId: card.id,
    cardRevision: card.revision,
    source: card.source.file,
    hotel: offer.hotel,
    requirement,
    mealPlan: offer.mealPlan,
    rooms,
    total: offer.total,
    totalIsEstimate: offer.totalIsEstimate,
    tax: offer.tax,
  }));
}
