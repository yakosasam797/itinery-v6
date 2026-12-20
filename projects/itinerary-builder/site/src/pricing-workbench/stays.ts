import type { PaxValue } from "@paryatech/ui";
import { quoteStay, type QuoteResult, type RateCardFor, type StayGuestRoom, type StayRequest } from "../supply";
import { civil, newId, ordinal, today } from "../vendors/model";

export type StayCard = RateCardFor<"stay">;
export type StayLine = {
  id: string;
  cardId: string;
  from: string;
  to: string;
  roomTypeId: string;
  mealPlanId: string;
  rooms: number;
  guests: PaxValue;
};
export type StayQuote = {
  id: string;
  card: StayCard;
  from: string;
  to: string;
  rooms: number;
  request: StayRequest;
  quote: QuoteResult;
};
export type StayPrice = { currency: string; supplier: number; gst: number; cost: number | null; sell: number | null };
export const maxStayNights = 90;

export function makeStay(card: StayCard, from?: string, to?: string): StayLine {
  const first = today() >= card.validFrom && today() <= card.validTo ? today() : card.validFrom;
  const start = from ?? first;
  return {
    id: newId(),
    cardId: card.id,
    from: start,
    to: to ?? civil(ordinal(start) + 1),
    roomTypeId: card.pricing.roomTypes[0]?.id ?? "",
    mealPlanId: card.pricing.mealPlans[0]?.id ?? "",
    rooms: 1,
    guests: { adults: 2, children: 0, infants: 0, childAges: [], extraBeds: 0 },
  };
}

export function stayExample(cards: StayCard[], example: "mixed" | "family"): StayLine[] {
  const lake = cards.find((card) => card.id === "rc-acc-2627");
  if (!lake) return cards[0] ? [makeStay(cards[0])] : [];
  if (example === "family")
    return [
      {
        ...makeStay(lake, "2026-10-12", "2026-10-15"),
        mealPlanId: "CP",
        guests: { adults: 2, children: 1, infants: 0, childAges: [8], extraBeds: 0 },
      },
    ];
  const hill = cards.find((card) => card.id === "rc-hill-2627");
  return [
    { ...makeStay(lake, "2026-10-12", "2026-10-13"), mealPlanId: "CP", rooms: 2 },
    { ...makeStay(lake, "2026-10-12", "2026-10-13"), mealPlanId: "CP", roomTypeId: "sea-view" },
    { ...makeStay(lake, "2026-10-13", "2026-10-15"), mealPlanId: "CP" },
    ...(hill ? [makeStay(hill, "2026-10-12", "2026-10-13")] : []),
  ];
}

function allocation(line: StayLine): StayGuestRoom {
  return {
    roomTypeId: line.roomTypeId,
    mealPlanId: line.mealPlanId,
    adults: line.guests.adults,
    infants: line.guests.infants,
    children: Array.from({ length: line.guests.children }, (_, i) => ({
      age: line.guests.childAges[i] ?? null,
      bed: i < (line.guests.extraBeds ?? 0) ? "extra-bed" : "no-bed",
    })),
  };
}

export function stayPricing(lines: StayLine[], cards: StayCard[]) {
  const errors = new Map<string, string>();
  const groups = new Map<string, { card: StayCard; lines: StayLine[] }>();
  const nightly = new Map<number, Map<string, number>>();
  for (const line of lines) {
    const card = cards.find(({ id }) => id === line.cardId);
    const start = ordinal(line.from),
      end = ordinal(line.to);
    if (!card) {
      errors.set(line.id, "Select an available rate card.");
      continue;
    }
    if (!Number.isFinite(end - start) || end <= start || end - start > maxStayNights) {
      errors.set(line.id, "Choose a check-out after check-in, within 90 nights.");
      continue;
    }
    if (!line.roomTypeId || !line.mealPlanId) {
      errors.set(line.id, "Choose a room type and meal plan.");
      continue;
    }
    if ((line.guests.extraBeds ?? 0) > line.guests.children) {
      errors.set(line.id, "Choose no more than one extra bed per child.");
      continue;
    }

    const key = JSON.stringify([card.id, line.from, line.to]);
    const group = groups.get(key);
    if (group) group.lines.push(line);
    else groups.set(key, { card, lines: [line] });
    for (let day = start; day < end; day++) {
      const properties = nightly.get(day) ?? new Map();
      properties.set(card.supplierId, (properties.get(card.supplierId) ?? 0) + line.rooms);
      nightly.set(day, properties);
    }
  }

  const quotes: StayQuote[] = [...groups.entries()]
    .map(([id, { card, lines: group }]) => {
      const first = group[0];
      const roomAllocations = group.flatMap((line) =>
        Array.from({ length: line.rooms }, () => allocation(line)),
      );
      const party = {
        adults: roomAllocations.reduce((total, room) => total + room.adults, 0),
        infants: roomAllocations.reduce((total, room) => total + room.infants, 0),
        children: roomAllocations.flatMap((room) => room.children),
      };
      const request: StayRequest = {
        kind: "stay", currency: card.currency, date: first.from,
        nights: ordinal(first.to) - ordinal(first.from),
        roomTypeId: first.roomTypeId, mealPlanId: first.mealPlanId,
        rooms: roomAllocations.length, roomAllocations, party,
      };
      return { id, card, from: first.from, to: first.to, rooms: request.rooms, request, quote: quoteStay(card, request) };
    })
    .sort((a, b) => a.from.localeCompare(b.from));

  const byCurrency = new Map<string, StayPrice>();
  for (const { quote } of quotes) {
    const before = byCurrency.get(quote.currency) ?? {
      currency: quote.currency,
      supplier: 0,
      gst: 0,
      cost: 0,
      sell: 0,
    };
    byCurrency.set(quote.currency, {
      currency: quote.currency,
      supplier: before.supplier + quote.subtotal,
      gst: before.gst + quote.taxRows.reduce((sum, row) => sum + (row.added ?? 0), 0),
      cost: before.cost === null || quote.total === null ? null : before.cost + quote.total,
      sell: before.sell === null || quote.sellEstimate === null ? null : before.sell + quote.sellEstimate,
    });
  }
  const review: string[] = [];
  for (const { card, id, from, to } of quotes) {
    const linkedWindows = quotes.some(
      (other) => other.id !== id && other.card.id === card.id && other.from <= to && other.to >= from,
    );
    if (!linkedWindows) continue;
    const applies = (range: { from: string; to: string }) => range.from < to && range.to >= from;
    const minimum = card.pricing.minimumNights.some(applies);
    const supplement = card.pricing.supplements.some(
      (row) =>
        row.required &&
        row.cadence !== "nightly" &&
        row.unit !== "night" &&
        row.unit !== "room-night" &&
        (!row.ranges || row.ranges.some(applies)),
    );
    if ((minimum || supplement) && !review.includes(card.id)) review.push(card.id);
  }
  return {
    quotes,
    errors,
    review,
    totals: [...byCurrency.values()],
    complete:
      lines.length > 0 &&
      !errors.size &&
      !review.length &&
      quotes.every(({ quote }) => quote.status === "priced"),
    nights: [...nightly.entries()]
      .sort(([a], [b]) => a - b)
      .map(([day, properties]) => ({
        date: civil(day),
        properties: properties.size,
        rooms: [...properties.values()].reduce((sum, count) => sum + count, 0),
      })),
  };
}
