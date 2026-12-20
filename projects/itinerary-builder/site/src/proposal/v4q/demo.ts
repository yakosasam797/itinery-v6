import { travelMunkBrandKit } from "../../brand/example-brand-kit";
import { daysBetween } from "../../supply/dates";
import type { StayRoomChoice } from "../../supply/engine/types";
import { exampleRajasthanRoomPlans, withExampleRoomsE } from "../customer/example-rooms-e";
import { exampleTierIds, premiumServiceId } from "../customer/example-option-forks";
import type { PlannerDay } from "../direction-model";
import { customerTemplateExamples } from "../example-journey-atlas";
import type { OperationalProposal, RateSelection } from "../l-types";
import type { Service } from "../model";
import { newOperationalProposal, operations } from "../operations-model";
import { orderedServices } from "../service-order";
import { defaultSchedule } from "../v4b/payment-schedule";
import { daysForTier } from "../v4b/tiers-model";
import { twoFamilies, twoFamilyTravellers } from "../v4e/example-party";
import { withoutLegacyQScheduleCopy } from "../v4n/n-terms-model";
import { illustrativeQuoteNote, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { setDetailedSelling, type SellingCharge } from "../v4p/detailed";
import { applyStayRoomPlan } from "../v4p/stay-rooms";
import { qRajasthanHotels } from "./hotels";
import type { PackageLineDisplay } from "./selling-groups";
import { stayChargesTotal, type StaySupplierCharge } from "./supplier-stay-charges";

export const qRajasthanId = "v4q-rajasthan";
export const isQExample = (p: { id: string }) => p.id === qRajasthanId;

const editorialStops = new Set(["hawa", "stepwell", "jal", "old-town", "clock-tower"]);
const stopPhotos: Record<string, string> = {
  hawa: "journey/bapu.jpg", "amber-fort": "journey/sheesh.jpg", stepwell: "journey/stepwell.jpg",
  jal: "journey/jal.jpg", "city-palace": "rajasthan/peacock.jpg", "jantar-mantar": "journey/jantar.jpg",
  "old-town": "journey/pushkar-temple.jpg", fort: "rajasthan/mehrangarh.jpg", jaswant: "journey/jaswant.jpg",
  "clock-tower": "journey/ghanta.jpg", "jain-temple": "journey/ranakpur-ext.jpg",
  "udaipur-palace": "rajasthan/pichola.jpg", "pichola-boat": "services/pichola-boat.jpg", saheliyon: "journey/saheliyon.jpg",
};
const photoFor = ({ id, photo, image }: Service) => photo || (stopPhotos[id] && import.meta.env.BASE_URL + "proposal-media/" + stopPhotos[id]) || image;
const transportLegs = ["ajmer-drive", "jodhpur-drive", "aravalli-drive", "udaipur-drop"]
  .flatMap((id) => [id, premiumServiceId(id)]);
const coveredBy = new Map([
  ...transportLegs.map((id) => [id, "jaipur-pickup"] as const),
  ["jantar-mantar", "city-palace"], ["saheliyon", "jaswant"],
]);
const sampleCost = (selling: number) => selling * 0.72;

function sampleStayCharges(rows: SellingCharge[], nights: number): StaySupplierCharge[] {
  return rows.map(({ label, amount }) => {
    const paise = Math.round(sampleCost(amount) * 100);
    return nights > 0 && paise % nights === 0 ? { label, basis: "night", quantity: 1, rate: paise / nights / 100 }
      : { label, basis: "stay", quantity: 1, rate: paise / 100 };
  });
}

function roomPlans(people: ReturnType<typeof twoFamilyTravellers>) {
  const byId = new Map(people.map((person) => [person.id, person]));
  return Object.fromEntries(Object.entries(exampleRajasthanRoomPlans()).map(([id, rooms]) => [
    id, rooms.map((room, index): StayRoomChoice & { familyId: string } => {
      let adults = 0;
      const beds = Object.fromEntries(room.travellerIds.map((personId) => {
        const person = byId.get(personId)!;
        if (person.category === "Infant") return [personId, "shares"] as const;
        if (person.category === "Child" && person.age < 12) return [personId, room.childBeds?.[personId] === "Without bed" ? "cnb" : "extra-bed"] as const;
        return [personId, ++adults > 2 ? "extra-bed" : "own"] as const;
      }));
      return { id: `${id}-room-${index + 1}`, roomTypeName: room.type, familyId: room.familyId,
        travellerIds: room.travellerIds, childBeds: room.childBeds, beds };
    }),
  ]));
}

export function qRajasthanProposal(): OperationalProposal {
  const source = structuredClone(withExampleRoomsE(customerTemplateExamples["journey-rajasthan"]));
  const [comfort, premium] = source.tiers!;
  const options = [comfort, premium];
  const people = twoFamilyTravellers();
  const travellerIds = people.map(({ id }) => id);
  const seated = people.filter(({ category }) => category !== "Infant").map(({ id }) => id);
  const plans = roomPlans(people);
  const breakdowns = options.map((option) => new Map(option.priceBreakdown!.parts
    .flatMap(({ items }) => items.map((item) => [item.serviceId, item] as const))));
  const selections: Record<string, RateSelection> = {};
  const days: PlannerDay[] = comfort.days!.map((day, index) => {
    const inBoth = new Map([...day.services, ...premium.days![index].services].map((service) => [service.id, service]));
    const services = [...inBoth.values()].filter(({ id }) => !editorialStops.has(id)).map((service): Service => {
      const { id, title, type, customerStay, vehicle, optional } = service;
      const image = photoFor(service);
      const parent = coveredBy.get(id);
      const displayEntries = type === "Stay" ? [] : options.flatMap(({ id: optionId, days: optionDays }, optionIndex) => {
        const line = breakdowns[optionIndex].get(id);
        if (!line) return [];
        const coveredIds = optionDays?.flatMap(({ services }) => services.filter((service) => coveredBy.get(service.id) === id)
          .map(({ id: covered }) => covered));
        return [[optionId, { title: line.title, when: line.when, detail: line.detail, coveredIds } satisfies PackageLineDisplay]];
      });
      const display = displayEntries.length ? Object.fromEntries(displayEntries) : undefined;
      selections[id] = {
        tierId: "", startDay: index + 1,
        endDay: customerStay ? index + 1 + daysBetween(customerStay.checkIn, customerStay.checkOut) : id === "jaipur-pickup" ? 9 : index + 1,
        participantIds: optional || type === "Transfer" ? [...seated] : [...travellerIds],
        vehicles: vehicle ? 2 : 0, bags: 0, handBags: 0,
      };
      return { ...service, image, cost: 0, price: 0, internalNote: "",
        ...(parent || display ? { sellingPackage: { sourceTitle: title, coveredBy: parent, display } } : {}) };
    });
    // Option-specific rows are only shown in the selected option, in the same slot on the day.
    const plan = orderedServices([...inBoth.values()]).map((service) => ({
      id: `plan-${service.id}`, title: service.title, description: service.description, time: service.time,
      image: photoFor(service), ...(editorialStops.has(service.id) ? {} : { serviceId: service.id }),
    }));
    return { ...day, services, plan };
  });
  const seed = newOperationalProposal();
  const { priceBreakdown, customerQuote, quotedPrice, tiers, ...base } = source;
  const requestRooms = plans["jodhpur-stay"].map(({ id, familyId, travellerIds, beds, childBeds }) => ({
    id: `requested-${id}`, familyId, travellerIds: [...travellerIds], beds: { ...beds }, childBeds: { ...childBeds },
  }));
  let proposal: OperationalProposal = {
    ...seed, ...base, id: qRajasthanId, days, title: "Across Rajasthan, from forts to lakes", editMode: "Advanced",
    terms: withoutLegacyQScheduleCopy(base.terms),
    brandKit: structuredClone(travelMunkBrandKit), kind: "Trip", groups: 2, rooms: 4, start: "2027-02-06",
    requirements: { customerType: "Individual", departureCity: "Jaipur", destinationType: "Domestic", email: "", phone: "", preferences: "" },
    status: "Draft", recommendedTierId: exampleTierIds.comfort,
    tiers: options.map(({ id, name, note }) => ({ id, name, note, schedule: structuredClone(defaultSchedule) })),
    route: { startCity: "Jaipur", endCity: "Udaipur", finalDayCity: "Udaipur", stops: [
      { id: "jaipur", city: "Jaipur", nights: 3 }, { id: "ajmer", city: "Ajmer", nights: 0 },
      { id: "pushkar", city: "Pushkar", nights: 1 }, { id: "jodhpur", city: "Jodhpur", nights: 2 },
      { id: "ranakpur", city: "Ranakpur", nights: 0 }, { id: "udaipur", city: "Udaipur", nights: 2 },
    ] },
    l: { travellers: people, rooms: requestRooms, selections, budget: 0, preferences: "",
      coverage: { flights: false, hotels: true, transfers: true },
      families: structuredClone(twoFamilies), billing: "lead" },
    lRoomsPlanned: true, lServicesNeeded: ["hotels", "transfers", "activities"],
    lBookings: Object.fromEntries(days.flatMap(({ services }) => services.map(({ id }) => [id, { booked: false }]))),
    jHotels: Object.fromEntries(days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay").flatMap(({ id, title }) => {
      const hotel = qRajasthanHotels.find(({ name }) => name === title);
      return hotel ? [[id, { serviceId: id, hotelName: title, hotelKey: hotel.key, status: "not-asked", history: [], source: "on-request" }]] : [];
    }))),
    customerLayout: "journey-rajasthan",
  };
  const ops = operations({ ...proposal, operations: undefined });
  proposal = { ...proposal, operations: { ...ops, owner: source.customerContact?.name || ops.owner, rateQuotes: {} } };
  for (const [id, plan] of Object.entries(plans)) proposal = applyStayRoomPlan(proposal, id, plan);
  for (const [index, option] of options.entries()) {
    const charges: Record<string, SellingCharge[]> = {};
    for (const service of daysForTier(proposal, option.id).flatMap(({ services }) => services)) {
      const line = breakdowns[index].get(service.id);
      const extra = option.priceBreakdown!.optional.find(({ serviceId }) => serviceId === service.id);
      const rows = line?.rows.map(({ text, amount, travellerIds }) => ({ label: text, amount, travellerIds }))
        ?? (extra?.prices?.length === 1 ? [{ label: "Per traveller, infants free", amount: extra.prices[0].amount * seated.length, travellerIds: seated }]
          : [{ label: "Included in the package", amount: 0 }]);
      charges[service.id] = rows;
      const selling = rows.reduce((sum, { amount }) => sum + amount, 0);
      const stay = service.customerStay;
      const nights = stay ? daysBetween(stay.checkIn, stay.checkOut) : 0;
      const stayCharges = stay ? sampleStayCharges(rows, nights) : undefined;
      const amount = stayCharges ? stayChargesTotal(stayCharges, nights)! : Math.round(sampleCost(selling));
      proposal = { ...proposal, ...setCommercialManual(proposal, option.id, service.id, {
        supplier: "Sample supplier", amount, currency: "INR", note: illustrativeQuoteNote, illustrative: true, stayCharges,
      }) };
    }
    proposal = { ...proposal, ...setCommercialPrice(proposal, option.id, {
      mode: "package", amount: option.quote.total, taxPercent: option.priceBreakdown!.taxes[0]?.ratePercent ?? 0,
    }) };
    proposal = { ...proposal, ...setDetailedSelling(proposal, option.id, { mode: "detailed", charges }) };
  }
  return proposal;
}
