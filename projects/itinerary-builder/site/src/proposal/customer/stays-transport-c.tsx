import { createFormatters } from "@paryatech/format";
import { Icon, type IconName } from "@paryatech/ui";
import type { CustomerMove, CustomerStay } from "../v4b/contracts";
import { copy, journeyCopy } from "./customer-copy";
import { publicMediaUrl } from "./customer-data";
import { CompareLine, CompareSectionButton } from "./compare-inline";
import { StayRoomsE } from "./stay-rooms-e";
import { isVariantE } from "../variant";
import { transportDefinition } from "../route-first/transport-mode";
import { uniqueStayNights } from "./stay-nights";
import { customerMovePhoto } from "./transport-media";
import "./stays-transport-c.css";

// V4 · C only: "Where you'll stay" and "Getting around" as photo cards. Each customer template restyles the
// same markup in its own visual language (stays-transport-c.css). B keeps StaysList / TransportList.

const format = createFormatters();
const two = (value: number) => String(value).padStart(2, "0");

export function stayDates({ checkIn, checkOut }: CustomerStay) {
  if (!checkIn || !checkOut) return "";
  const range = format.dateRange(checkIn, checkOut);
  // The trip dates are on the cover, so a stay inside one year reads "6–9 Feb".
  return checkIn.slice(0, 4) === checkOut.slice(0, 4) ? range.replace(/\s\d{4}$/, "") : range;
}

export function Placeholder({ icon, label }: { icon: IconName; label: string }) {
  return <span className="cx-c-placeholder" aria-hidden="true">
    <span className="cx-c-placeholder-mark"><Icon name={icon} size="lg" /></span>
    <span className="cx-c-placeholder-label">{label}</span>
  </span>;
}

/** The designed placeholder sits underneath, so a missing or broken photo never leaves an empty box. */
export function Photo({ src }: { src: string }) {
  return <img src={src} alt="" loading="lazy" onError={({ currentTarget }) => { currentTarget.hidden = true; }} />;
}

export function Fact({ icon, children }: { icon: IconName; children: string }) {
  return <li><Icon name={icon} size="sm" />{children}</li>;
}

export function StaysC({ stays, familyCount, selectedDay }: { stays: CustomerStay[]; familyCount: number; selectedDay?: number }) {
  const nights = uniqueStayNights(stays);
  return <section id="stays" className="cx-b-stays cx-c-stays cx-section cx-bound" aria-labelledby="cx-stays-heading">
    <header className="cx-c-heading">
      {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
      <h2 id="cx-stays-heading">{journeyCopy.stays}</h2>
      <p>{[`${stays.length} ${stays.length === 1 ? "stay" : "stays"}`, nights ? journeyCopy.nights(nights) : ""].filter(Boolean).join(" · ")}</p>
      <CompareSectionButton kind="stays" />
    </header>
    <div className="cx-c-stay-list" data-count={stays.length}>{stays.map((stay, index) => {
      const filtered = Boolean(selectedDay && (selectedDay < stay.startDay || selectedDay >= stay.endDay));
      const photo = publicMediaUrl(stay.photo) ?? publicMediaUrl(stay.image);
      const rooms = stay.familyRooms.filter((family) => family.rooms > 0);
      const extraBeds = rooms.flatMap(({ extraBeds }) => extraBeds.map(journeyCopy.extraBed));
      return <article key={stay.id} id={stay.anchor} tabIndex={-1} className="cx-c-stay"
        aria-labelledby={stay.anchor + "-title"} data-filtered={filtered || undefined} aria-hidden={filtered || undefined}>
        <div className="cx-c-media">
          <Placeholder icon="hotel" label={stay.location || stay.title} />
          {photo && <Photo src={photo} />}
          {stay.nights > 0 && <span className="cx-c-badge">{journeyCopy.nights(stay.nights)}</span>}
        </div>
        <div className="cx-c-body">
          <span className="cx-c-index" aria-hidden="true">{two(index + 1)}</span>
          {stay.location && <p className="cx-c-place"><Icon name="map-pin" size="sm" />{stay.location}</p>}
          {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
          <h3 id={stay.anchor + "-title"}>{stay.title}</h3>
          <p className="cx-c-when">{[`Days ${stay.startDay}–${stay.endDay}`, stayDates(stay), journeyCopy.nights(stay.nights)].filter(Boolean).join(" · ")}</p>
          {(stay.roomType || stay.mealPlan) && <ul className="cx-c-chips" aria-label="Room and meals">
            {stay.roomType && <Fact icon="bed">{stay.roomType}</Fact>}
            {stay.mealPlan && <Fact icon="utensils">{stay.mealPlan}</Fact>}
          </ul>}
          {isVariantE() && stay.roomsByFamily?.length ? <StayRoomsE stay={stay} stays={stays} />
          : familyCount > 1 && rooms.length ? <ul className="cx-c-rooms" aria-label="Rooms">
            {rooms.map(({ familyId, name, rooms, extraBeds }) => <li key={familyId}>
              <Icon name="users" size="sm" /><span><strong>{name}</strong>{` · ${[journeyCopy.rooms(rooms), ...extraBeds.map(journeyCopy.extraBed)].join(" · ")}`}</span>
            </li>)}
          </ul> : stay.rooms > 0 && <ul className="cx-c-rooms" aria-label="Rooms">
            <li><Icon name="users" size="sm" /><span>{[journeyCopy.rooms(stay.rooms), ...extraBeds].join(" · ")}</span></li>
          </ul>}
          <CompareLine id={stay.id} kind="stays" />
        </div>
      </article>;
    })}</div>
  </section>;
}

export function TransportC({ moves, selectedDay, scoped }: { moves: CustomerMove[]; selectedDay?: number; scoped?: boolean }) {
  const transfers = moves.filter(({ type }) => type === "Transfer").length;
  const flights = moves.length - transfers;
  const transferKind = scoped && moves.some(({ mode }) => mode && mode !== "private-transfer") ? "transport leg" : "private transfer";
  return <section id="transport" className="cx-b-transport cx-c-transport cx-section cx-bound" aria-labelledby="cx-transport-heading">
    <header className="cx-c-heading">
      {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
      <h2 id="cx-transport-heading">{journeyCopy.moves}</h2>
      <p>{[transfers ? `${transfers} ${transferKind}${transfers === 1 ? "" : "s"}` : "",
        flights ? `${flights} ${flights === 1 ? "flight" : "flights"}` : ""].filter(Boolean).join(" · ")}</p>
      <CompareSectionButton kind="moves" />
    </header>
    <ol className="cx-c-moves">{moves.map((move) => {
      const filtered = Boolean(selectedDay && move.day !== selectedDay);
      const flight = move.type === "Flight";
      const photo = customerMovePhoto(move, scoped);
      const fleet = scoped ? move.fleetPhotos?.flatMap(({ name, src }) => {
        const image = publicMediaUrl(src);
        return image ? [{ name, src: image }] : [];
      }) : undefined;
      const vehicle = move.vehicle;
      const mode = move.mode ? transportDefinition(move.mode).label : undefined;
      const icon = flight ? "plane" : move.mode === "train" ? "train" : move.mode === "boat" ? "ship" : "car";
      const when = [copy.day(move.day), move.date && format.dayLabel(move.date).replace(",", ""), move.time].filter(Boolean).join(" · ");
      const note = (move.description !== move.route ? move.description : "") || (flight && !move.time ? journeyCopy.flightTimes : "");
      return <li key={move.id} className="cx-c-move" data-flight={flight || undefined}
        aria-hidden={filtered || undefined} data-filtered={filtered || undefined}>
        <div className="cx-c-media">
          <Placeholder icon={icon} label={vehicle?.type || move.detail || mode || (flight ? "Flight" : "Private car")} />
          {fleet && fleet.length > 1 ? <div className="cx-c-fleet-images">
            {fleet.map(({ src, name }) => <span key={src} title={name}><Photo src={src} /></span>)}
          </div> : photo && <Photo src={photo} />}
        </div>
        <div className="cx-c-body">
          <p className="cx-c-when">{when}</p>
          {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
          <h3>{move.title}</h3>
          {move.route && move.route !== move.title && <p className="cx-c-move-leg">{move.route}</p>}
          {vehicle ? <ul className="cx-c-facts" aria-label="Vehicle">
            <Fact icon={vehicle.seats > 6 ? "van" : "car"}>{vehicle.type}</Fact>
            {vehicle.seats > 0 && <Fact icon="users">{`${vehicle.seats} seats`}</Fact>}
            {vehicle.bags > 0 && <Fact icon="luggage">{`${vehicle.bags} ${vehicle.bags === 1 ? "bag" : "bags"}`}</Fact>}
            {vehicle.ac && <Fact icon="snowflake">AC</Fact>}
          </ul> : move.detail && <ul className="cx-c-facts"><Fact icon={icon}>{move.detail}</Fact></ul>}
          {(note || move.participants) && <div className="cx-c-note">
            {note && <p>{note}</p>}{move.participants && <p>{move.participants}</p>}
          </div>}
        </div>
        <CompareLine id={move.id} kind="moves" />
      </li>;
    })}</ol>
  </section>;
}
