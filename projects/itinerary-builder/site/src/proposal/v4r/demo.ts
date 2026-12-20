import { travelMunkBrandKit } from "../../brand/example-brand-kit";
import type { StayRoomChoice } from "../../supply/engine/types";
import { freeze, operations, withVersionResponse } from "../l-model";
import type { AssignedRoom, FrozenVersion, OperationalProposal } from "../l-types";
import { deleteTier } from "../v4b/tiers-model";
import { roomPlanOf } from "../v4e/rooms-model";
import { isIllustrativeQuote, reconcileCommercialOptions } from "../v4o/commercial";
import { applyStayRoomPlan } from "../v4p/stay-rooms";
import { isQExample, qRajasthanProposal } from "../v4q/demo";

export const rRajasthanId = "v4r-rajasthan";
export const isRExample = (proposal: { id: string }) => proposal.id === rRajasthanId;

function historicalRajasthanProposal(): OperationalProposal {
  const { operations, ...proposal } = qRajasthanProposal();
  return {
    ...proposal,
    id: rRajasthanId,
    operations: operations && {
      ...operations,
      events: operations.events.map((event, index) => ({
        ...event,
        id: `${rRajasthanId}-event-${index + 1}`,
        at: proposal.updated,
      })),
    },
  };
}

const requestedRoom = (number: number, familyId: string, guests: Record<string, NonNullable<AssignedRoom["beds"]>[string]>): AssignedRoom => {
  const beds = Object.fromEntries(Object.entries(guests).map(([id, bed]) => [`edge-${id}`, bed]));
  return {
    id: `${rRajasthanId}-room-${String(number).padStart(2, "0")}`, familyId, beds,
    travellerIds: Object.keys(beds),
    childBeds: Object.fromEntries(Object.entries(guests).flatMap(([id, bed]) =>
      ["isha", "kabir", "tara", "riya"].includes(id) ? [[`edge-${id}`, bed === "cnb" ? "Without bed" as const : "With bed" as const]] : [])),
  };
};

const proposalRooms = () => [
  requestedRoom(1, "maya", { maya: "own", rohan: "own", tara: "cnb" }),
  requestedRoom(2, "maya", { isha: "own", kabir: "own" }),
  requestedRoom(3, "arjun", { arjun: "own", neha: "own" }),
  requestedRoom(4, "arjun", { vikram: "own", riya: "extra-bed", ved: "shares" }),
];

const sameStored = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

function applyRRooming(record: OperationalProposal, historical: OperationalProposal) {
  if (!record.l || !sameStored(record.l.rooms, historical.l?.rooms)) return record;
  const byId = new Map(historical.l?.travellers.map((guest) => [guest.id, guest]));
  const originalParty = record.l.travellers.length === byId.size && record.l.travellers.every((guest) => {
    const historical = byId.get(guest.id);
    return historical?.age === guest.age && historical.category === guest.category && historical.familyId === guest.familyId;
  });
  if (!originalParty) return record;
  const travellers = record.l.travellers.map((guest) => guest.id === "edge-kabir" ? { ...guest, age: 14 }
    : guest.id === "edge-tara" && guest.needs === byId.get(guest.id)?.needs ? { ...guest, needs: "Shares an existing bed with the parents." } : guest);
  const rooms = proposalRooms();
  const transfers = new Set(record.days.flatMap(({ services }) => services.filter(({ type }) => type === "Transfer").map(({ id }) => id)));
  const selections = Object.fromEntries(Object.entries(record.l.selections).map(([id, selection]) => {
    const original = historical.l?.selections[id];
    return transfers.has(id) && original && sameStored(selection.participantIds, original.participantIds)
      ? [id, { ...selection, participantIds: travellers.map(({ id }) => id) }]
      : [id, selection];
  }));
  let next: OperationalProposal = {
    ...record, childAges: travellers.filter(({ category }) => category === "Child").map(({ age }) => age),
    l: { ...record.l, travellers, rooms, selections },
  };
  for (const { services } of record.days) {
    for (const service of services) {
      if (service.type !== "Stay" || !service.customerStay) continue;
      const saved = roomPlanOf(record, service);
      if (!saved?.length || !sameStored(saved, roomPlanOf(historical, service))) continue;
      const plan: StayRoomChoice[] = rooms.flatMap((room) => {
        const prior = saved.filter(({ travellerIds }) => travellerIds.some((id) => byId.get(id)?.familyId === room.familyId));
        if (!prior.length) return [];
        const familyIndex = rooms.filter(({ familyId }) => familyId === room.familyId).indexOf(room);
        return [{ ...room, roomTypeName: (prior[familyIndex] ?? prior[0]).roomTypeName }];
      });
      next = applyStayRoomPlan(next, service.id, plan);
    }
  }
  return next;
}

/** Upgrade the demo's untouched requirements and remove its generated draft pricing. */
export function updateRDemoDraft(record: OperationalProposal, historical?: OperationalProposal): OperationalProposal {
  if (!isRExample(record)) return record;
  const sampleCosts = Object.values(record.commercialOptions ?? {}).some(({ lines }) => Object.values(lines).some(({ manual }) => isIllustrativeQuote(manual)));
  if (!sampleCosts && record.l?.rooms.some(({ id }) => id.startsWith(`${rRajasthanId}-room-`))) return record;
  const previous = historical ?? historicalRajasthanProposal();
  const next = applyRRooming(record, previous);
  if (next === record && !sampleCosts) return record;
  if (!next.commercialOptions) return next;
  const commercialOptions = Object.fromEntries(Object.entries(next.commercialOptions).map(([id, option]) => {
    const example = previous.commercialOptions?.[id];
    const lines = Object.fromEntries(Object.entries(option.lines).flatMap(([key, line]) => {
      if (!isIllustrativeQuote(line.manual)) return [[key, line]];
      return line.rateCard ? [[key, { ...line, source: "rate-card" as const, manual: undefined }]] : [];
    }));
    const price = sameStored(option.price, example?.price) ? undefined : option.price;
    const presentation = sameStored(option.presentation, example?.presentation) ? undefined : option.presentation;
    return [id, { ...option, lines, price, presentation }];
  }));
  return reconcileCommercialOptions({ ...next, commercialOptions });
}

export function rRajasthanProposal(): OperationalProposal {
  const historical = historicalRajasthanProposal();
  return updateRDemoDraft(historical, historical);
}

/** Add example history to the Rajasthan demo when it has no saved versions yet. */
export function withRDemoVersions(record: OperationalProposal): OperationalProposal {
  if (!isRExample(record) || record.operations?.versions.length) return record;

  const draft = historicalRajasthanProposal();
  const firstOffer = deleteTier(draft, "premium");
  const finalOffer: OperationalProposal = {
    ...draft,
    l: { ...draft.l!, billing: "per-family" },
    tiers: draft.tiers!.map((tier) => ({
      ...tier,
      schedule: { ...tier.schedule, source: "edited", balance: { label: "Balance", due: { kind: "before-travel", days: 3 } } },
    })),
  };
  const versions: FrozenVersion[] = [];
  const name = "Maya";
  const save = (proposal: OperationalProposal, created: string, response: NonNullable<FrozenVersion["response"]>) => {
    const version = freeze({ ...proposal, operations: { ...operations(proposal), versions } }, proposal.customerLayout, true, {
      id: `${rRajasthanId}-version-${versions.length + 1}`,
      created,
      brandKit: travelMunkBrandKit,
    });
    versions.push(withVersionResponse(version, response));
  };
  save(firstOffer, "2026-11-16T09:00:00.000Z", {
    name, at: "2026-11-17T09:00:00.000Z", status: "Declined",
    note: "We’d like to compare the Comfort hotels with an upgraded room option before deciding.",
  });
  save(draft, "2026-11-23T09:00:00.000Z", {
    name, at: "2026-11-24T09:00:00.000Z", status: "Changes requested",
    note: "Please let each family pay separately and move the final balance to three days before we travel.",
  });
  save(finalOffer, "2026-11-30T09:00:00.000Z", {
    name, at: "2026-12-01T09:00:00.000Z", status: "Accepted", tierId: "comfort", note: "",
  });
  return { ...record, operations: { ...operations(record), versions } };
}

/** Another Lab tab can update its own Rajasthan demo while this record is open. */
export function sameComparisonRecords(previous: string | null, current: string | null, r: boolean) {
  if (!previous || !current) return false;
  const otherDemo = r ? isQExample : isRExample;
  const ownDemo = r ? isRExample : isQExample;
  try {
    const ordered = (raw: string) => {
      const rows = JSON.parse(raw) as OperationalProposal[];
      const visible = rows.filter((record) => !otherDemo(record));
      return [...visible.filter(ownDemo), ...visible.filter((record) => !ownDemo(record))];
    };
    return JSON.stringify(ordered(previous)) === JSON.stringify(ordered(current));
  } catch {
    return false;
  }
}
