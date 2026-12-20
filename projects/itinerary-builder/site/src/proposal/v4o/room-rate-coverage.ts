import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { roomPlanOf } from "../v4e/rooms-model";
import type { StaySupplierCharge } from "../v4q/supplier-stay-charges";
import { stayRoomLabels } from "../v4r/rooming";

type RoomRateKey = { id: string; label: string; roomType?: string };
type RoomCharge = Pick<StaySupplierCharge, "label" | "quantity" | "kind">;

export function stayRoomRateKeys(p: OperationalProposal, service: Service) {
  const plan = roomPlanOf(p, service) ?? [];
  const numbers = stayRoomLabels(p, plan);
  return plan.map(({ id, roomTypeName }, index) => {
    const number = numbers.get(id) ?? `Room ${index + 1}`;
    const roomType = roomTypeName || service.customerStay?.roomType;
    return { id, number, roomType, label: [number, roomType].filter(Boolean).join(" · ") };
  });
}

export function matchRoomRates<T extends RoomCharge>(rooms: readonly RoomRateKey[], charges: readonly T[]) {
  const roomCounts = new Map<string, number>();
  for (const { label } of rooms) {
    const key = label.trim();
    roomCounts.set(key, (roomCounts.get(key) ?? 0) + 1);
  }
  const chargeByLabel = new Map<string, T | null>();
  for (const charge of charges) {
    if (charge.kind) continue;
    const label = charge.label.trim();
    chargeByLabel.set(label, chargeByLabel.has(label) ? null : charge);
  }
  const matches = new Map<string, T>();
  for (const { id, label } of rooms) {
    const key = label.trim();
    const charge = chargeByLabel.get(key);
    if (roomCounts.get(key) === 1 && charge?.quantity === 1) matches.set(id, charge);
  }
  return matches;
}

/** Older quotes grouped rooms by exact room type and quantity. Only match an entire, unambiguous group. */
export function matchQuotedRooms<T extends RoomCharge>(rooms: readonly RoomRateKey[], charges: readonly T[]) {
  const matches = matchRoomRates(rooms, charges);
  const roomLabels = new Set(rooms.map(({ label }) => label.trim()));
  const namedCharges = new Set(charges.filter(({ kind }) => !kind).map(({ label }) => label.trim()));
  const byRoomType = new Map<string, RoomRateKey[]>();
  for (const room of rooms) {
    const type = room.roomType?.trim();
    if (!type) continue;
    const group = byRoomType.get(type) ?? [];
    group.push(room);
    byRoomType.set(type, group);
  }
  for (const [type, group] of byRoomType) {
    if (roomLabels.has(type) || group.some(({ label }) => namedCharges.has(label.trim()))) continue;
    const rows = charges.filter(({ kind, label }) => !kind && label.trim() === type);
    const [charge] = rows;
    if (rows.length === 1 && charge.quantity === group.length) {
      for (const { id } of group) matches.set(id, charge);
    }
  }
  return matches;
}
