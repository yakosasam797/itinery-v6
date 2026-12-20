import type { CustomerStay } from "../v4b/contracts";

export function stayNightNumbers({ startDay, endDay }: Pick<CustomerStay, "startDay" | "endDay">): number[] {
  return Array.from({ length: Math.max(0, endDay - startDay) }, (_, index) => startDay + index);
}

export function uniqueStayNights(stays: readonly Pick<CustomerStay, "startDay" | "endDay">[]): number {
  return new Set(stays.flatMap(stayNightNumbers)).size;
}
