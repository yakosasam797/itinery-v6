import { Icon } from "@paryatech/ui";
import type { CustomerFamilyRooms, CustomerStay, CustomerStayRoom } from "../v4b/contracts";
import { stayNightNumbers } from "./stay-nights";
import "./stay-rooms-e.css";

// V4 · E only: who sleeps where at each stay, family by family, and which nights part of the group sleeps at another
// hotel. Customer copy only: room types and who by count (agencies record family names, not each traveller's), never a room price.

export const roomsCopy = {
  label: "Rooms",
  room: (type: string) => type || "Room",
  single: (type: string) => `${type || "Room"}, single use`,
  adults: (count: number) => `${count} ${count === 1 ? "adult" : "adults"}`,
  children: (count: number, withoutBed = 0) => {
    const children = `${count} ${count === 1 ? "child" : "children"}`;
    if (!withoutBed) return children;
    return withoutBed >= count ? `${children} without bed` : `${children}, ${withoutBed} without bed`;
  },
  infant: (count: number) => count === 1 ? "+ infant" : `+ ${count} infants`,
  nights: (nights: number[]) => nightsText(nights),
  elsewhere: (nights: number[], family: string, hotel: string) => `${nightsText(nights)}: ${family} at ${hotel}`,
  partly: (nights: number[]) => `Here ${nightsText(nights).toLowerCase()}`,
} as const;

/** "Night 3", "Nights 3–4", "Nights 2 and 4". Nights are trip nights: night n starts on day n. */
function nightsText(nights: readonly number[]) {
  const sorted = [...new Set(nights)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    runs.push(i === j ? `${sorted[i]}` : `${sorted[i]}–${sorted[j]}`);
    i = j;
  }
  return `${sorted.length === 1 ? "Night" : "Nights"} ${new Intl.ListFormat("en").format(runs)}`;
}

const familyNights = (stay: CustomerStay, family: CustomerFamilyRooms) => family.nights?.length ? family.nights : stayNightNumbers(stay);

/** "2 adults", "3 children, 1 without bed", "2 adults, 1 child + infant". */
export function roomGuests(room: CustomerStayRoom) {
  const people = [room.adults ? roomsCopy.adults(room.adults) : "", room.children ? roomsCopy.children(room.children, room.withoutBed) : ""]
    .filter(Boolean).join(", ");
  if (!people) return room.infants ? `${room.infants} ${room.infants === 1 ? "infant" : "infants"}` : "";
  return [people, room.infants ? roomsCopy.infant(room.infants) : ""].filter(Boolean).join(" ");
}

/** Families who sleep at another hotel on some of this stay's nights, grouped by family and hotel. */
export function elsewhereRows(stay: CustomerStay, stays: readonly CustomerStay[]) {
  const here = stay.roomsByFamily ?? [];
  const rows = new Map<string, { family: string; hotel: string; anchor: string; nights: number[] }>();
  for (const night of stayNightNumbers(stay)) {
    const present = new Set(here.filter((family) => familyNights(stay, family).includes(night)).map(({ familyId }) => familyId));
    for (const other of stays) {
      if (other === stay || other.id === stay.id) continue;
      for (const family of other.roomsByFamily ?? []) {
        if (present.has(family.familyId) || !familyNights(other, family).includes(night)) continue;
        const key = `${family.familyId}/${other.id}`;
        const row = rows.get(key) ?? { family: family.name, hotel: other.title, anchor: other.anchor, nights: [] };
        row.nights.push(night);
        rows.set(key, row);
      }
    }
  }
  return [...rows.values()];
}

/** Rooms per family under a stay card, plus a row for each family staying at another hotel on some nights. `compact` tightens it for the compare columns. */
export function StayRoomsE({ stay, stays, compact = false }: { stay: CustomerStay; stays: readonly CustomerStay[]; compact?: boolean }) {
  const families = (stay.roomsByFamily ?? []).filter(({ rooms }) => rooms.length > 0);
  if (!families.length) return null;
  const all = stayNightNumbers(stay);
  const named = families.length > 1 || stays.some((other) => (other.roomsByFamily ?? []).some(({ familyId }) => familyId !== families[0].familyId));
  const away = elsewhereRows(stay, stays);
  return <div className="cx-e-rooms" aria-label={roomsCopy.label} role="group" data-compact={compact || undefined}>
    {families.map((family) => {
      const nights = familyNights(stay, family);
      const partial = nights.length < all.length;
      return <section className="cx-e-rooms-family" key={family.familyId}>
        {named && <p className="cx-e-rooms-name"><Icon name="users" size="sm" /><strong>{family.name}</strong>
          {partial && <span className="cx-e-rooms-partly">{roomsCopy.partly(nights)}</span>}</p>}
        <ul>{family.rooms.map((room, index) => <li key={index}>
          <Icon name="bed" size="sm" />
          <span><strong>{room.single ? roomsCopy.single(room.type) : roomsCopy.room(room.type)}</strong>
            <span className="cx-e-rooms-guests">{roomGuests(room)}</span></span>
        </li>)}</ul>
      </section>;
    })}
    {away.map((row) => <p className="cx-e-rooms-away" key={row.family + row.anchor}>
      <Icon name="hotel" size="sm" />
      <span>{roomsCopy.elsewhere(row.nights, row.family, "")}{compact ? <strong>{row.hotel}</strong> : <a href={"#" + row.anchor}>{row.hotel}</a>}</span>
    </p>)}
  </div>;
}
