import { createFormatters } from "@paryatech/format";
import type { CustomerStay } from "../v4b/contracts";
import { journeyCopy } from "./customer-copy";
import { publicMediaUrl } from "./customer-data";
import { isVariantC } from "../variant";
import { StaysC } from "./stays-transport-c";

const format = createFormatters();

export interface StaysListProps {
  stays: CustomerStay[];
  familyCount: number;
  selectedDay?: number;
}

export function StaysList({ stays, familyCount, selectedDay }: StaysListProps) {
  if (!stays.length) return null;
  if (isVariantC()) return <StaysC stays={stays} familyCount={familyCount} selectedDay={selectedDay} />;
  return <section id="stays" className="cx-b-stays cx-section cx-bound" aria-labelledby="cx-stays-heading">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-stays-heading">{journeyCopy.stays}</h2>
    <div className="cx-b-stay-list">{stays.map((stay) => {
      const filtered = Boolean(selectedDay && (selectedDay < stay.startDay || selectedDay >= stay.endDay));
      const photo = publicMediaUrl(stay.image);
      const date = stay.checkIn && stay.checkOut ? format.dateRange(stay.checkIn, stay.checkOut) : "";
      const rooms = stay.familyRooms.filter((family) => family.rooms > 0);
      return <article key={stay.id} id={stay.anchor} tabIndex={-1} className="cx-b-stay"
        aria-labelledby={stay.anchor + "-title"} data-filtered={filtered || undefined} aria-hidden={filtered || undefined}>
        {photo && <img src={photo} alt="" loading="lazy" onLoad={({ currentTarget: image }) => {
          image.toggleAttribute("data-panorama", image.naturalWidth >= image.naturalHeight * 2);
        }} />}
        <div className="cx-b-stay-copy">
          <p className="cx-b-when">{[`Days ${stay.startDay}–${stay.endDay}`, date, journeyCopy.nights(stay.nights)].filter(Boolean).join(" · ")}</p>
          {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
          <h3 id={stay.anchor + "-title"}>{stay.title}</h3>
          {stay.location && <p className="cx-meta">{stay.location}</p>}
          {(stay.roomType || stay.mealPlan) && <p>{[stay.roomType, stay.mealPlan].filter(Boolean).join(" · ")}</p>}
          {familyCount > 1 && rooms.length ? <dl className="cx-b-stay-rooms">
            {rooms.map(({ familyId, name, rooms, extraBeds }) => <div key={familyId}>
              <dt>{name}</dt><dd>{[journeyCopy.rooms(rooms), ...extraBeds.map(journeyCopy.extraBed)].join(" · ")}</dd>
            </div>)}
          </dl> : stay.rooms > 0 && <p className="cx-b-stay-rooms">
            {[journeyCopy.rooms(stay.rooms), ...rooms.flatMap(({ extraBeds }) => extraBeds.map(journeyCopy.extraBed))].join(" · ")}</p>}
        </div>
      </article>;
    })}</div>
  </section>;
}
