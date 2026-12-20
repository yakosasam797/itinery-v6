/**
 * V4 · K customer room types for a stay chosen through Add hotel (G resolver). After "Make different" with split
 * rooms, each room has its own resolved type: the customer's room lines name that type ("Standard Room · 2 adults"),
 * and only the stay-level chip joins them ("Standard Room + Premium Room").
 */
import type { OperationalProposal } from "../l-types";

type WithStays = Pick<OperationalProposal, "gStays">;

/** The room type the stay's offer resolved for one of the proposal's rooms, if any. */
export function roomTypeAt(p: WithStays, serviceId: string, roomId: string): string | undefined {
  const assignment = p.gStays?.[serviceId]?.offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === roomId);
  return assignment?.resolution?.roomTypeName || undefined;
}

/** Every room type the stay uses, in room order, joined for the stay chip: "Standard Room + Premium Room". */
export function stayRoomTypeLabel(p: WithStays, serviceId: string): string | undefined {
  const names = [...new Set((p.gStays?.[serviceId]?.offer.roomAssignments ?? []).flatMap(({ resolution }) => resolution ? [resolution.roomTypeName] : []))];
  return names.length ? names.join(" + ") : undefined;
}
