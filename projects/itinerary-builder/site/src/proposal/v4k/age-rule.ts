/**
 * V4 · K age rule: travellers of 12 and over are adults everywhere in K (Trip, Overview, the customer view, Add
 * hotel). Older records (the G Sikkim demo among them) saved 13–16-year-olds as "Child"; K reads them as adults on
 * load so every surface agrees with the travellers editor. Pure, and K only: other versions never call it.
 */
import type { OperationalProposal, Traveller } from "../l-types";

export const K_ADULT_MIN_AGE = 12;

const grownUp = (t: Pick<Traveller, "category" | "age">) => t.category !== "Adult" && Number.isInteger(t.age) && t.age >= K_ADULT_MIN_AGE;

export function withKAgeRule(p: OperationalProposal): OperationalProposal {
  const l = p.l;
  if (!l) return p;
  const grown = new Set(l.travellers.filter(grownUp).map(({ id }) => id));
  const requirementsGrown = (p.stayRequirements ?? []).some(({ rooms }) => rooms.some(({ occupants }) =>
    occupants.some((o) => o.category === "child" && o.age !== undefined && o.age >= K_ADULT_MIN_AGE)));
  if (!grown.size && !requirementsGrown) return p;
  const travellers = l.travellers.map((t): Traveller => grown.has(t.id) ? { ...t, category: "Adult" } : t);
  const rooms = l.rooms.map((room) => room.childBeds && Object.keys(room.childBeds).some((id) => grown.has(id))
    ? { ...room, childBeds: Object.fromEntries(Object.entries(room.childBeds).filter(([id]) => !grown.has(id))) } : room);
  const count = (category: Traveller["category"]) => travellers.filter((t) => t.category === category).length;
  const stayRequirements = p.stayRequirements?.map((requirement) => ({
    ...requirement,
    rooms: requirement.rooms.map((room) => ({
      ...room,
      occupants: room.occupants.map((o) => o.category === "child" && o.age !== undefined && o.age >= K_ADULT_MIN_AGE
        ? { ...(o.travellerId && { travellerId: o.travellerId }), category: "adult" as const, age: o.age,
          bed: o.bed === "cnb" || o.bed === "shares" ? "extra-bed" as const : o.bed }
        : o),
    })),
  }));
  return {
    ...p,
    children: count("Child"),
    infants: count("Infant"),
    l: { ...l, travellers, rooms, ...(l.party && { party: { adults: count("Adult"), children: count("Child"), infants: count("Infant") } }) },
    ...(stayRequirements && { stayRequirements }),
  };
}
