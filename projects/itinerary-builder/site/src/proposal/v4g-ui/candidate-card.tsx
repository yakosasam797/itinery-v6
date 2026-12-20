/**
 * V4 · G "Find a stay": one hotel in the matching list. Per requested room: the room type (switchable to the
 * other eligible types), the occupancy match, the rate status and the cost per night and for the stay, with
 * an expandable price breakdown that lists the resolver's lines exactly. Staff-only: these are supplier costs.
 */
import { useId, useState } from "react";
import { Button, DataTable, EmptyState, Icon, Money, MoneyCell, SelectField, StatusChip, Tag, TextLink } from "@paryatech/ui";
import { vendorHref } from "../../vendors/routes";
import type { CandidateOffer, RateLine, RequestedRoom, RoomAssignment, RoomResolution } from "../v4g";
import { occupantLabel, requestLabel, roomSummary } from "./requirement";

export const matchMeta = {
  full: { label: "Full match", tone: "success" },
  potential: { label: "Potential match", tone: "warning" },
  none: { label: "No match", tone: "neutral" },
} as const;

export interface PriceRow { key: string; kind: RateLine["kind"]; label: string; who?: string; season?: string; each: number | null; nights: number; amount: number | null; note?: string }

/** The resolver's per-night lines, grouped into "label × nights" rows without changing a single amount. */
export function priceRows(lines: readonly RateLine[], room?: Pick<RequestedRoom, "occupants">): PriceRow[] {
  const rows = new Map<string, PriceRow>();
  for (const line of lines) {
    const who = line.occupantIndex !== undefined && room?.occupants[line.occupantIndex] ? occupantLabel(room.occupants[line.occupantIndex]) : undefined;
    const key = [line.kind, line.label, line.occupantIndex ?? "", line.seasonName ?? "", line.amount ?? "null", line.note ?? ""].join("|");
    const row = rows.get(key);
    if (row) {
      row.nights += 1;
      row.amount = row.amount === null || line.amount === null ? null : row.amount + line.amount;
    } else rows.set(key, { key, kind: line.kind, label: line.label, who, season: line.seasonName, each: line.amount, nights: 1, amount: line.amount, note: line.note });
  }
  return [...rows.values()];
}

/**
 * The same amount every night, else undefined (seasons or specials change it). By default a null line leaves it
 * undefined; with `pricedOnly` nulls count as nothing, so an estimate still shows its priced part per night.
 */
export function nightlyAmount(lines: readonly RateLine[], pricedOnly = false): number | undefined {
  const nights = new Map<string, number | null>();
  for (const line of lines) {
    const current = nights.get(line.night);
    const amount = line.amount === null && pricedOnly ? 0 : line.amount;
    nights.set(line.night, current === null || amount === null ? null : (current ?? 0) + amount);
  }
  const values = [...nights.values()];
  return values.length && values.every((v) => v !== null && v === values[0]) ? values[0]! : undefined;
}

export interface SeasonTotal { key: string; label: string; nights: number; amount: number; unpriced: number }

/**
 * The offer's total split by the season that priced each night, plus tax, straight from the resolver's lines
 * (placed rooms only). The rows always add up to `offer.total`; `unpriced` counts lines with no amount.
 */
export function seasonTotals(offer: CandidateOffer): SeasonTotal[] {
  const rows = new Map<string, SeasonTotal>();
  const nightsOf = new Map(offer.seasonNights.map((s) => [s.seasonId, s.nights.length]));
  for (const { resolution } of offer.roomAssignments) {
    if (!resolution || resolution.match === "none") continue;
    for (const line of resolution.lines) {
      const key = line.kind === "tax" ? "tax" : line.seasonId ?? "unpriced";
      const row = rows.get(key) ?? { key, label: line.kind === "tax" ? line.label : line.seasonName ?? "No rate",
        nights: key === "tax" ? offer.nights : nightsOf.get(key) ?? 0, amount: 0, unpriced: 0 };
      row.amount += line.amount ?? 0;
      if (line.amount === null) row.unpriced += 1;
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => (a.key === "tax" ? 1 : 0) - (b.key === "tax" ? 1 : 0));
}

const kindLabel: Record<RateLine["kind"], string> = { base: "Room", supplement: "Supplement", special: "Peak / special", tax: "Tax" };

export function PriceBreakdown({ resolution, room, id }: { resolution: RoomResolution; room?: RequestedRoom; id?: string }) {
  const rows = priceRows(resolution.lines, room);
  return <div className="g-breakdown" id={id}>
    <DataTable label={`Price breakdown for ${room?.label ?? "this room"} in ${resolution.roomTypeName}`} rows={rows} getRowId={(row) => row.key}
      bleed={false} layout="fit" density="compact" mobileLayout="cards"
      empty={<EmptyState size="sm" variant="no-results" title="No price lines" />}
      columns={[
        { id: "line", header: "Line", width: "minmax(12rem, 2fr)", mobile: "title", cell: (row) => <span className="g-line" data-unresolved={row.amount === null || undefined}>
          <span className="g-line-kind">{kindLabel[row.kind]}</span>
          <span className="g-line-label">{row.label}{row.who && <> · {row.who}</>}</span>
          {(row.season || row.note) && <small>{[row.season, row.note].filter(Boolean).join(" · ")}</small>}
        </span> },
        { id: "each", header: "Per night", align: "end", cell: (row) => row.each === null ? <span className="g-warn-text">Not priced</span> : <MoneyCell amount={row.each} /> },
        { id: "nights", header: "Nights", align: "end", width: "minmax(4rem, 0.5fr)", cell: (row) => <span className="g-num">{row.nights}</span> },
        { id: "amount", header: "Amount", align: "end", cell: (row) => row.amount === null ? <span className="g-warn-text">Not priced</span> : <MoneyCell amount={row.amount} /> },
      ]} />
    <p className="g-breakdown-total"><span>{resolution.unresolved.length ? "Estimated total" : "Total"}</span>
      {resolution.total === undefined ? "—" : <Money value={resolution.total} />}</p>
    {resolution.unresolved.length > 0 && <p className="g-warn-text"><Icon name="alert-triangle" size="sm" /> Not in the total: {resolution.unresolved.join("; ")}</p>}
  </div>;
}

function RoomRow({ room, family, assignment, nights, onRoomType }: {
  room: RequestedRoom;
  family?: string;
  assignment: RoomAssignment;
  nights: number;
  onRoomType?: (roomTypeId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const breakdownId = useId();
  const r = assignment.resolution;
  const options = [r, ...assignment.alternatives].filter((x): x is RoomResolution => !!x);
  const status = !r ? "blocked" : r.blockers.length ? "blocked" : r.unresolved.length || r.warnings.length ? "estimated" : "resolved";
  const perNight = r ? nightlyAmount(r.lines.filter(({ kind }) => kind !== "tax"), true) : undefined;
  const estimate = !!r && r.lines.some(({ amount }) => amount === null);
  return <li className="g-assignment" data-status={status}>
    <div className="g-assignment-main">
      <div className="g-assignment-who">
        <strong>{family ? `${family} · ${room.label}` : room.label}</strong>
        <span className="g-muted">{roomSummary(room)}</span>
      </div>
      <div className="g-assignment-type">
        {options.length > 1 && onRoomType
          ? <SelectField label={<span className="g-hidden">Room type for {room.label}</span>} value={r?.roomTypeId ?? ""}
            options={options.map((o) => ({ value: o.roomTypeId, label: o.roomTypeName, description: matchMeta[o.match].label }))}
            onValueChange={onRoomType} />
          : <span className="g-assignment-typename">{r?.roomTypeName ?? "No room type fits"}</span>}
        <span className="g-chips">
          {r && <StatusChip size="sm" tone={r.match === "full" ? "success" : r.match === "potential" ? "warning" : "neutral"}>
            {r.match === "full" ? "Occupancy fits" : r.match === "potential" ? "Occupancy to confirm" : "Occupancy doesn't fit"}
          </StatusChip>}
          <StatusChip size="sm" dot={false} tone={status === "resolved" ? "success" : status === "estimated" ? "warning" : "danger"}>
            {status === "resolved" ? "Rate resolved" : status === "estimated" ? "Estimated" : "No rate"}
          </StatusChip>
        </span>
      </div>
      <div className="g-assignment-price">
        {r?.total !== undefined ? <>
          <Money value={r.total} />
          {perNight !== undefined ? <small>{estimate ? "est. " : ""}<Money value={perNight} size="sm" tone="muted" /> / night</small>
            : nights > 1 && <small>Varies by night</small>}
        </> : <span className="g-muted">—</span>}
      </div>
    </div>
    {r && [...r.blockers, ...r.warnings].length > 0 && <ul className="g-notes">
      {r.blockers.map((text) => <li key={"b" + text} data-tone="danger"><Icon name="x-circle" size="sm" /> {text}</li>)}
      {r.warnings.map((text) => <li key={"w" + text} data-tone="warning"><Icon name="alert-triangle" size="sm" /> {text}</li>)}
    </ul>}
    {!r && assignment.ineligible.length > 0 && <ul className="g-notes">
      {assignment.ineligible.slice(0, 3).map((x) => <li key={x.roomTypeId} data-tone="danger"><Icon name="ban" size="sm" /> {x.roomTypeName}: {x.blockers[0] ?? "Not eligible"}</li>)}
    </ul>}
    {r && r.lines.length > 0 && <>
      <Button size="xs" variant="ghost" trailingIcon={open ? "chevron-up" : "chevron-down"} aria-expanded={open} aria-controls={breakdownId}
        onClick={() => setOpen(!open)}>{open ? "Hide price breakdown" : "Price breakdown"}</Button>
      {open && <PriceBreakdown resolution={r} room={room} id={breakdownId} />}
    </>}
  </li>;
}

export function CandidateCard({ offer, rooms, families = [], selected, onSelect, onRoomType, readOnly = false, embedded = false }: {
  offer: CandidateOffer;
  rooms: RequestedRoom[];
  /** Names the family a request belongs to ("Bose family: rooms near each other"). */
  families?: { id: string; name: string }[];
  selected: boolean;
  onSelect?: () => void;
  onRoomType: (requestedRoomId: string, roomTypeId: string) => void;
  /** The stay record shows the frozen offer: no room-type switch, no header (the page names the hotel). */
  readOnly?: boolean;
  /** Inside the rate card's test panel: no hotel header or frame (the panel names the card and the total). */
  embedded?: boolean;
}) {
  const match = matchMeta[offer.match];
  const confirmations = [...new Set(offer.needsConfirmation)];
  const whose = (roomIds: string[]) => {
    const owners = [...new Set(rooms.filter(({ id }) => roomIds.includes(id)).map(({ familyId, label }) =>
      families.find(({ id }) => id === familyId)?.name ?? label))];
    return owners.length ? owners.join(", ") + ": " : "";
  };
  return <article className="g-candidate" data-match={offer.match} data-selected={selected || undefined} data-readonly={readOnly || undefined} data-embedded={embedded || undefined} aria-label={offer.hotel.name}>
    {!readOnly && !embedded && <header className="g-candidate-head">
      <div className="g-candidate-identity">
        <span className="g-candidate-tile" aria-hidden="true"><Icon name="hotel" /></span>
        <div>
          <h4>{offer.hotel.name}</h4>
          <span className="g-muted">{offer.hotel.city} · {offer.hotel.vendorName} · {offer.mealPlan} · <TextLink
            href={vendorHref({ view: "rate-card", id: offer.hotel.cardId, tab: "prices", from: "vendor" })}>Rate card</TextLink></span>
        </div>
      </div>
      <div className="g-candidate-total">
        {offer.total !== undefined ? <>
          <span className="g-total-label">{offer.totalIsEstimate ? "Estimated cost" : "Cost"} · {offer.nights} {offer.nights === 1 ? "night" : "nights"}</span>
          <Money value={offer.total} size="lg" />
          {offer.perNight !== undefined && <small><Money value={offer.perNight} size="sm" tone="muted" /> per night</small>}
        </> : <span className="g-muted">No price</span>}
      </div>
    </header>}
    <div className="g-candidate-chips">
      {!embedded && <StatusChip tone={match.tone}>{match.label}</StatusChip>}
      {offer.totalIsEstimate && <StatusChip tone="warning" dot={false}>Rate estimated</StatusChip>}
      {confirmations.length > 0 && <StatusChip tone="info" dot={false}>{confirmations.length} to confirm with hotel</StatusChip>}
      {offer.seasonNights.map((s) => <Tag key={s.seasonId} size="sm" icon="calendar">{s.seasonName} · {s.nights.length} {s.nights.length === 1 ? "night" : "nights"}</Tag>)}
    </div>
    <ul className="g-assignments" aria-label={`Rooms at ${offer.hotel.name}`}>
      {rooms.map((room) => {
        const assignment = offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === room.id);
        if (!assignment) return <li key={room.id} className="g-assignment" data-status="blocked">
          <div className="g-assignment-main"><div className="g-assignment-who"><strong>{room.label}</strong><span className="g-muted">{roomSummary(room)}</span></div>
            <span className="g-muted">Not placed at this hotel</span></div>
        </li>;
        return <RoomRow key={room.id} room={room} family={families.find(({ id }) => id === room.familyId)?.name} assignment={assignment} nights={offer.nights}
          onRoomType={offer.match === "none" || readOnly ? undefined : (roomTypeId) => onRoomType(room.id, roomTypeId)} />;
      })}
    </ul>
    {(offer.blockers.length > 0 || offer.warnings.length > 0 || confirmations.length > 0 || offer.specialRequestStatus.length > 0) && <div className="g-candidate-notes">
      {offer.blockers.length > 0 && <NoteList title="Why it doesn't match" tone="danger" icon="x-circle" items={offer.blockers} />}
      {offer.warnings.length > 0 && <NoteList title="Warnings" tone="warning" icon="alert-triangle" items={offer.warnings} />}
      {confirmations.length > 0 && <NoteList title="Confirmation required" tone="info" icon="phone" items={confirmations} />}
      {offer.specialRequestStatus.length > 0 && <NoteList title="Special requests" tone="neutral" icon="message"
        items={offer.specialRequestStatus.map((s) => `${whose(s.request.roomIds)}${requestLabel(s.request)} — ${s.note || (s.status === "requested" ? "ask the hotel" : s.status === "confirmed" ? "confirmed" : "hotel unable")}`)} />}
    </div>}
    {onSelect && !readOnly && <footer className="g-candidate-foot">
      <Button variant={selected ? "brand" : "secondary"} leadingIcon={selected ? "check" : undefined} aria-pressed={selected} onClick={onSelect}>
        {selected ? "Selected" : "Select this hotel"}
      </Button>
    </footer>}
  </article>;
}

function NoteList({ title, items, tone, icon }: { title: string; items: string[]; tone: string; icon: "x-circle" | "alert-triangle" | "phone" | "message" }) {
  return <section className="g-note-list" data-tone={tone}>
    <h5><Icon name={icon} size="sm" /> {title}</h5>
    <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
  </section>;
}
