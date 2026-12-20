import { daysBetween } from "../supply/dates";
import type { QuoteLine } from "../supply/engine/types";
import type { PlannerProposal } from "./direction-model";
import { calculateRate } from "./l-inventory";
import type { LDetails, OperationalProposal } from "./l-types";
import type { Service } from "./model";
import { v4RateFor } from "./v4-rate-quotes";
import { billingOf, customerFamilies, familiesOf, familyAllocationIssues, familyIdOf } from "./v4b/families-model";
import { stayRoomsOf } from "./v4e/rooms-model";
import { travellerLabels } from "./v4e/traveller-labels";
import { isVariantAH, isVariantE, isVariantQ } from "./variant";
import { customerSellingRows } from "./v4p/detailed";
import { sellingGroup } from "./v4q/selling-groups";
import { isInternationalTrip, proposalTcsRate } from "./package-tax";
import {
  buildPriceBreakdown, splitAmount, sum, type BreakdownPart,
  type BreakdownTraveller, type SellingRow, type SellingService,
} from "./customer/price-breakdown";

const parts: Partial<Record<Service["type"], BreakdownPart>> = {
  Stay: "stays", Transfer: "transfers", Experience: "activities", Flight: "flights", Visa: "visa", Meal: "other", Other: "other",
};
const order = { adult: 0, child: 1, infant: 2 } as const;
const category = (value: string) => value.toLowerCase() as BreakdownTraveller["kind"];
const ids = (people: BreakdownTraveller[]) => people.map(({ id }) => id);
const seats = (people: BreakdownTraveller[]) => people.filter(({ kind }) => kind !== "infant");
const roomShare = (people: BreakdownTraveller[]) => {
  const adults = people.filter(({ kind }) => kind === "adult");
  return adults.length ? adults : seats(people);
};
/** V4 · E labels ("Child · 9", "Infant · 1") already carry the age. */
const labelled = (name: string) => /^(Child|Infant) · /.test(name);
const personLabel = ({ name, age }: BreakdownTraveller) => age === undefined || name.startsWith("Child, age ") || labelled(name) ? name : name + " (" + age + ")";
/** "a child, age 9" for an E label, else the person's label. */
const guestPhrase = (person: BreakdownTraveller) => labelled(person.name)
  ? person.kind === "infant" ? "the infant" : "a child, age " + person.age : personLabel(person);
const percent = (value = 0) => Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
export const breakdownMismatch = "The price breakdown doesn't add up to the quote. Re-price, or report this.";
export const fixedBreakdownNote = "Line prices are hidden because the quote is a single fixed price.";
export const tcsStaffNote = "TCS rate and base follow our reading of section 394(1) of the Income-tax Act 2025 (2% on overseas tour packages from 1 Apr 2026). Check with your accountant before you invoice.";

function publicPeople(proposal: OperationalProposal, details: LDetails): BreakdownTraveller[] {
  const counters = { adult: 0, child: 0, infant: 0 };
  const sorted = [...details.travellers];
  // Keep the recorded family and guest order when settling ties in rupee allocation.
  if (!isVariantQ()) sorted.sort((a, b) =>
    order[category(a.category)] - order[category(b.category)] || (a.category === "Child" ? b.age - a.age : 0));
  if (!sorted.length) {
    return Array.from({ length: proposal.travelers }, (_, index) => {
      const kind = index >= proposal.travelers - (proposal.infants ?? 0) ? "infant"
        : index >= proposal.travelers - (proposal.infants ?? 0) - (proposal.children ?? 0) ? "child" : "adult";
      return { id: "traveller-" + index, name: kind[0].toUpperCase() + kind.slice(1) + " " + ++counters[kind], kind };
    });
  }
  // V4 · E: travellers have no names; label them by family, category and age.
  const labels = isVariantE() ? travellerLabels(details.travellers, (person) => familyIdOf(proposal, person)) : undefined;
  return sorted.map((person) => {
    const kind = category(person.category);
    counters[kind]++;
    const roomIndex = details.rooms.findIndex(({ travellerIds }) => travellerIds.includes(person.id));
    const room = details.rooms[roomIndex];
    const name = person.name.trim() || labels?.get(person.id) || (kind === "child" ? "Child, age " + person.age : person.category + " " + counters[kind]);
    return {
      id: person.id, name, kind, age: kind === "adult" ? undefined : person.age,
      bed: kind === "child" && room ? room.childBeds[person.id] === "With bed" ? "extra-bed" : "no-bed" : undefined,
      roomNote: room && !isVariantQ() ? "Room " + (roomIndex + 1) + (room.travellerIds.length === 1 ? ", on their own" : ", shared") : undefined,
    };
  });
}

function guestKind(line: QuoteLine) {
  return line.category ?? (/^Extra adult/.test(line.label) ? "adult" : /^Child/.test(line.label) ? "child" : "infant");
}

function guestBed(line: QuoteLine) {
  return line.guestBed ?? (line.label.endsWith("extra bed") ? "extra-bed"
    : line.label.endsWith("existing bed") ? "existing-bed" : line.label.endsWith("cot") ? "cot" : "no-bed");
}

function guestText(line: QuoteLine, person: BreakdownTraveller) {
  const bed = guestBed(line);
  const name = guestPhrase(person);
  if (!line.amount) return name[0].toUpperCase() + name.slice(1) + " shares the bed, no charge";
  return ({ "extra-bed": "Extra bed for ", "existing-bed": "Existing bed for ", "no-bed": "Stay for ", cot: "Cot for " })[bed] + name;
}

function linesFor(p: OperationalProposal, details: LDetails, service: Service, people: BreakdownTraveller[], total: number, variantB: boolean) {
  const selection = details.selections[service.id];
  const rate = v4RateFor(p, service);
  const pin = rate?.mode !== "manual" ? rate?.pin : undefined;
  const request = pin?.request;
  const participants = request?.kind === "activity" ? request.participantIds : selection?.participantIds;
  const eligible = participants?.length && (service.type === "Experience" || service.type === "Transfer" || (variantB && (service.type === "Flight" || service.type === "Visa")))
    ? people.filter(({ id }) => participants.includes(id)) : people;
  const stayRooms = request?.kind === "stay" && (request.roomIds || request.roomPlan)
    ? stayRoomsOf(p, request) : details.rooms;
  // V4 · E room plans number rooms within the stay; trip rooms keep their trip number.
  const roomNumber = (room: (typeof stayRooms)[number]) =>
    (request?.kind === "stay" && request.roomPlan ? stayRooms : details.rooms).indexOf(room) + 1;
  const banded = request?.kind === "stay" && request.occupancy === "bands";
  const roomPeople = stayRooms.length ? people.filter(({ id }) => stayRooms.some((room) => room.travellerIds.includes(id))) : people;
  const shared = service.type === "Stay" ? roomShare(roomPeople)
    : service.type === "Flight" || service.type === "Visa" ? eligible : seats(eligible);
  const row = (text: string, value: number, assigned: BreakdownTraveller[]): SellingRow => ({ text, value, travellerIds: ids(assigned) });
  const childRows = (value: number, children: BreakdownTraveller[]) =>
    children.map((child) => row(personLabel(child), value / children.length, [child]));
  if (!pin) {
    // The seeded manual quotes preserve verified category prices from the sample inventory.
    const sample = selection?.manual?.reference === "Bali demo inventory quote";
    const legacy = selection && (!selection.manual || sample) ? calculateRate(p, { ...selection, manual: undefined }) : undefined;
    if (legacy?.source?.rateCard.basis === "person" && legacy.tier && !legacy.issues.length &&
        (!sample || legacy.sell === selection?.manual?.selling)) {
      const tier = legacy.tier;
      const selected = variantB && !selection!.participantIds.length ? people : people.filter(({ id }) => selection!.participantIds.includes(id));
      const weight = (person: BreakdownTraveller) => tier[person.kind === "adult" ? "adultRate" : person.kind === "child" ? "childRate" : "infantRate"];
      const all = sum(selected.map(weight));
      if (all > 0) {
        const rows = (["adult", "child", "infant"] as const).flatMap((kind) => {
          const group = selected.filter((person) => person.kind === kind);
          if (!group.length) return [];
          const value = sum(group.map(weight)) * total / all;
          return (service.type === "Experience" || service.type === "Flight") && kind === "child" ? childRows(value, group)
            : [row({ adult: "Adults", child: "Children", infant: "Infants" }[kind], value, group)];
        });
        return { rows };
      }
    }
    return { rows: [row("Shared equally between " + shared.length + " travellers", total, shared)], sharedEqually: true };
  }

  const result = pin.result;
  const rows: SellingRow[] = [];
  const taxRates = new Set<number>();
  if (result.total === null) return { rows };
  const denominator = result.total;
  const taxByLine = new Map(result.taxRows.map((tax) => [tax.lineId, tax]));
  const pinnedLines = result.lines.filter((line) => line.paidBy !== "customer");
  const visaCategories = (line: QuoteLine) => pinnedLines.filter((other) => other.role === line.role && other.category && other.category !== "all").map((other) => other.category);
  const roomFor = (line: QuoteLine) => request?.kind === "stay" && line.stayRoom
    ? request.roomAllocations?.[line.stayRoom.index - 1]?.id : undefined;
  for (const line of pinnedLines) {
    const tax = taxByLine.get(line.id);
    if (tax?.ratePercent && tax.amount && tax.amount > 0) taxRates.add(tax.ratePercent);
    const value = denominator ? ((line.amount ?? 0) + (tax?.added ?? 0)) * total / denominator : 0;
    const stamped = line.travellerIds && people.filter(({ id }) => line.travellerIds!.includes(id));
    if (line.stayRoom) {
      const room = stayRooms.find(({ id }) => id === roomFor(line)) ?? stayRooms[line.stayRoom.index - 1];
      const roomIndex = room ? roomNumber(room) : line.stayRoom.index;
      const occupants = room ? people.filter(({ id }) => room.travellerIds.includes(id)) : stamped?.length ? stamped : roomPeople;
      const nights = request?.kind === "stay" ? request.nights : 1;
      if (banded && stamped?.length) {
        // V4 · E: the occupancy engine names who each charge belongs to (a 13-year-old can be the room's adult).
        if (line.taxScope === "room") {
          const adults = stamped.every(({ kind }) => kind === "adult");
          rows.push(row("Room " + roomIndex + " · " + nights + (nights === 1 ? " night" : " nights") +
            (stamped.length === 1 ? ", one guest" : ", shared by " + stamped.length + (adults ? " adults" : " guests")), value, stamped));
        } else for (const guest of stamped) rows.push(row(guestText(line, guest), value / stamped.length, [guest]));
      } else if (line.taxScope === "room" || guestKind(line) === "adult") {
        const adults = roomShare(occupants);
        rows.push(row("Room " + roomIndex + " · " + nights + (nights === 1 ? " night" : " nights") +
          (adults.length === 1 ? ", one adult" : ", shared by " + adults.length + " adults"), value, adults));
      } else {
        const kind = guestKind(line);
        const ages = /^Child \(([\d, ]+)\)/.exec(line.label)?.[1].split(",").map(Number);
        const guests = stamped?.length ? stamped : occupants.filter((person) => person.kind === kind &&
          (!ages || ages.includes(person.age ?? -1)) &&
          (kind !== "child" || line.label.endsWith("cot") || (guestBed(line) === "extra-bed") ===
            ((selection?.childBeds?.[person.id] ?? room?.childBeds[person.id]) === "With bed")));
        if (!guests.length) rows.push(row("Room guest", value, []));
        for (const guest of guests) rows.push(row(guestText(line, guest), value / guests.length, [guest]));
      }
    } else if (request?.kind === "stay") {
      if ((line.unit === "room" || line.unit === "room-night") && stayRooms.length) {
        for (const room of stayRooms) {
          const guests = people.filter(({ id }) => room.travellerIds.includes(id));
          const roomIndex = roomNumber(room);
          rows.push(row("Stay extra for room " + roomIndex, value / stayRooms.length, roomShare(guests)));
        }
        continue;
      }
      const assigned = line.unit === "adult" ? roomPeople.filter(({ kind }) => kind === "adult")
        : line.unit === "guest" ? roomPeople
        : line.unit === "room" || line.unit === "room-night" ? roomShare(roomPeople) : seats(roomPeople);
      rows.push(row("Stay extra", value, assigned));
    } else if (request?.kind === "visa") {
      const kind = line.category;
      const applicants = variantB ? eligible : people;
      const assigned = stamped?.length ? stamped : kind === "all"
        ? applicants.filter((person) => !visaCategories(line).includes(person.kind))
        : kind ? applicants.filter((person) => person.kind === kind) : variantB && line.unit === "case" ? seats(applicants) : applicants;
      // Keep equal fees for an applicant together so the public row shows their whole visa share.
      rows.push(row(line.unit === "case" ? "Application fee" : "Visa applicants", value, assigned));
    } else if (request?.kind === "activity" && line.unit === "person") {
      const kind = line.category;
      const assigned = stamped?.length ? stamped : kind && kind !== "all" ? eligible.filter((person) => person.kind === kind) : eligible;
      if (kind === "child" && assigned.length) rows.push(...childRows(value, assigned));
      else rows.push(row(kind === "adult" ? "Adults" : kind === "infant" ? "Infants" : "Participants", value, assigned));
    } else rows.push(row(service.type === "Transfer" ? "Private transport" : "Shared between participants", value,
      variantB && (request?.kind === "transport" || request?.kind === "activity") ? shared : stamped?.length ? stamped : shared));
  }
  const combined = new Map<string, SellingRow>();
  for (const line of rows) {
    const key = JSON.stringify([line.text, line.travellerIds]);
    const existing = combined.get(key);
    if (existing) existing.value += line.value;
    else combined.set(key, line);
  }
  return { rows: [...combined.values()], taxRates };
}

export { isInternationalTrip } from "./package-tax";

export function customerPriceBreakdown(p: OperationalProposal, doc: PlannerProposal, l: LDetails, quote: {
  base: number; margin: number; tax: number; total: number; complete: boolean;
}, fixed: boolean, variantB = false, presentation?: { optionId: string; safe: (value: string) => string }, tcsRate?: number) {
  const people = publicPeople(p, l);
  const publicServices = doc.days.flatMap((day, index) => day.services.map((service) => ({ ...service, day: index + 1 })));
  const sourceById = new Map(p.days.flatMap((day) => day.services).map((service) => [service.id, service]));
  const included = publicServices.filter(({ optional }) => !optional);
  const packageFamilies = isVariantAH() && variantB && familiesOf(p).length > 1;
  const review = presentation && customerSellingRows(p, presentation.optionId, people, presentation.safe, packageFamilies);
  const isFixed = review ? review.mode === "package" : fixed;
  const pending = included.filter(({ pricePending }) => pricePending).map(({ id, title }) => ({ serviceId: id, title }));
  const common = {
    travellers: people, tripBeforeTax: quote.base + quote.margin, taxTotal: quote.tax, total: quote.total,
    taxPercent: percent(p.pricing?.taxPercent), complete: (fixed || quote.complete) && !review?.issues.length,
    pending: isFixed ? [] : pending, fixed: isFixed,
  };
  if (!common.complete) return buildPriceBreakdown({ ...common, services: [] });
  const eligiblePackage = included.some(({ type }) => type !== "Flight" && type !== "Visa") ||
    Boolean(variantB && (fixed || review) && (!p.kind || p.kind === "Trip"));
  const tcsPercent = tcsRate ?? proposalTcsRate(p, eligiblePackage);
  const hasFamilyPricing = variantB && (!isFixed || Boolean(review && packageFamilies));
  const families = hasFamilyPricing ? customerFamilies(p) : [];
  if (hasFamilyPricing && familyAllocationIssues(p).length) return;
  const familyAllocation = families.length > 1 ? {
    families,
    byTraveller: new Map(l.travellers.map((person) => [person.id, familyIdOf(p, person)])),
    billing: isFixed ? "lead" as const : billingOf(p),
  } : undefined;
  const describeService = (service: (typeof included)[number]) => {
    const stay = service.customerStay;
    const nights = stay ? daysBetween(stay.checkIn, stay.checkOut) : 0;
    const lastFlightDay = service.type === "Flight" ? l.selections[service.id]?.endDay : undefined;
    const when = nights > 0 ? "Days " + service.day + "–" + (service.day + nights)
      : lastFlightDay && lastFlightDay > service.day ? "Days " + service.day + " and " + lastFlightDay : "Day " + service.day;
    const detail = stay && nights > 0
      ? [stay.roomType, stay.mealPlan, nights + (nights === 1 ? " night" : " nights"), stay.rooms + (stay.rooms === 1 ? " room" : " rooms")].filter(Boolean).join(" · ") : "";
    return { serviceId: service.id, title: service.title, part: parts[service.type] ?? "other", when, detail };
  };
  if (review) {
    const optionId = presentation!.optionId;
    const safe = presentation!.safe;
    const byId = new Map(review.services.map((service) => [service.id, service]));
    const groups = new Map(included.map(({ id }) => [id, sellingGroup(sourceById.get(id), optionId)]));
    const services: SellingService[] = isFixed && !familyAllocation ? [] : included.flatMap((service) => {
      const approved = byId.get(service.id)!;
      const group = groups.get(service.id);
      const parentId = group?.coveredBy;
      const parent = parentId ? byId.get(parentId) : undefined;
      if (parent && parent.total > 0 && approved.total === 0 && groups.get(parent.id)?.display?.coveredIds?.includes(service.id)) return [];
      const current = describeService(service);
      const display = group?.display;
      const members = display?.coveredIds;
      const stillCovered = (id: string) => byId.get(id)?.total === 0 && groups.get(id)?.coveredBy === service.id;
      const changedGroup = members?.some((id) => !stillCovered(id));
      const remainingGroup = changedGroup && members?.some(stillCovered);
      const coveredServiceIds = approved.total > 0 ? members?.filter(stillCovered) : undefined;
      return [{ ...current, rows: approved.rows, total: approved.total,
        ...(coveredServiceIds?.length && { coveredServiceIds }),
        ...(display && !changedGroup && {
          title: safe(display.title) || current.title,
          when: safe(display.when) || current.when,
          detail: safe(display.detail) || current.detail,
        }),
        ...(remainingGroup && service.type === "Transfer" && { title: "Private transport package" }),
      }];
    });
    const optional = publicServices.filter(({ optional }) => optional).map(({ id, title }) =>
      ({ serviceId: id, title, prices: byId.get(id)?.prices ?? null }));
    return buildPriceBreakdown({ ...common, services, optional, tcsPercent, familyAllocation });
  }
  const marginRate = (id: string) => percent(p.pricing?.marginMode === "service" ? p.pricing.serviceMargins?.[id] : p.pricing?.marginPercent);
  // Manual rates may contain paise. Match the existing quote's single rupee rounding of the subtotal.
  const selling = splitAmount(quote.base, included.map(({ price }) => price));
  const increments = splitAmount(quote.margin, included.map(({ id, price }) => price * (p.pricing?.marginMode === "service" ? marginRate(id) : 1)));
  if (!fixed && (!selling || !increments)) return;
  const rates = new Map<BreakdownPart, Set<number>>();
  const services: SellingService[] = fixed ? [] : included.map((service, index) => {
    const total = selling![index] + increments![index];
    const display = describeService(service);
    const { rows, sharedEqually, taxRates } = linesFor(p, l, sourceById.get(service.id)!, people, total, variantB);
    if (taxRates?.size) rates.set(display.part, new Set([...(rates.get(display.part) ?? []), ...taxRates]));
    return { ...display, rows, sharedEqually, total };
  });
  const taxLabels: Record<BreakdownPart, string> = {
    stays: "hotels", transfers: "transport", activities: "activities", flights: "flights", visa: "visa handling", other: "other providers",
  };
  const rateCopy = [...rates].map(([part, values]) =>
    [...values].sort((a, b) => a - b).map((value) => value + "%").join(" or ") + " on " + taxLabels[part]);
  const includedTaxNote = [
    isInternationalTrip(p) ? "local taxes charged by hotels and service providers" : "",
    rateCopy.length ? "GST on services, including " + rateCopy.join(", ") : "",
  ].filter(Boolean).join(" and ");
  const optional = publicServices.filter(({ optional }) => optional).map((service) => {
    const { id: serviceId, title } = service;
    if (service.pricePending) return { serviceId, title, prices: null };
    const { rows } = linesFor(p, l, sourceById.get(serviceId)!, people, service.price, variantB);
    const factor = (1 + marginRate(serviceId) / 100) * (1 + common.taxPercent / 100);
    const quotedPeople = people.filter(({ id }) => rows.some((row) => row.travellerIds.includes(id)));
    const amounts = quotedPeople.map(({ id }) => Math.round(factor * sum(rows.map((row) =>
      row.travellerIds.includes(id) ? row.value / row.travellerIds.length : 0))));
    const prices = amounts.length && amounts.every((value) => value === amounts[0])
      ? [{ who: "per person", amount: amounts[0] }]
      : [...new Map(quotedPeople.map((person, i) => {
        const sameKind = quotedPeople.every((other, j) => other.kind !== person.kind || amounts[j] === amounts[i]);
        const who = sameKind ? "per " + person.kind + (person.kind === "child" && person.age !== undefined ? " (age " + person.age + ")" : "")
          : "for " + guestPhrase(person);
        return [who, { who, amount: amounts[i] }];
      })).values()];
    return { serviceId, title, prices: prices.length ? prices : null };
  });
  return buildPriceBreakdown({ ...common, services, optional, tcsPercent, familyAllocation,
    includedTaxNote: includedTaxNote ? "Already in the prices above: " + includedTaxNote + ". You don’t pay it again." : undefined });
}
