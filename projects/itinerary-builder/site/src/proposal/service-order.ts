import type { Service } from "./model";

const timed = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

export function orderedServices<T extends Pick<Service, "time">>(
  services: T[],
  order?: "chronological" | "manual",
): T[] {
  if (order === "manual") return [...services];
  return [...services].sort((a, b) => {
    const left = timed(a.time) ? a.time : "99:99";
    const right = timed(b.time) ? b.time : "99:99";
    return left.localeCompare(right);
  });
}

export function serviceStartTime(services: Pick<Service, "time">[]): string {
  return orderedServices(services).find((s) => timed(s.time))?.time || "";
}
