import { useMemo } from "react";
import {
  Button, DataTable, IconButton, Money, MultiSelect, SelectField, StatusChip, type DataTableColumn,
} from "@paryatech/ui";
import type { SupplyData } from "../../supply";
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { applicableV4Cards, reconcileV4Rates } from "../v4-rate-quotes";
import { familiesOf, familyIdOf } from "../v4b/families-model";
import { priceBandOf } from "./occupancy";
import {
  defaultRoomPlan, parallelStays, roomCostsForStay, roomPlanOf, type StayRoomChoice,
} from "./rooms-model";
import { travellerLabels } from "./traveller-labels";
import "./stay-rooms.css";

/** Room plans being edited, keyed by the stay service (hotel) that holds them. */
export type RoomPlans = Record<string, StayRoomChoice[]>;

/** The room plans of every hotel booked on this stay's nights: saved plans, else the trip's rooms. */
export function initialRoomPlans(p: OperationalProposal, service: Service): RoomPlans {
  const stays = parallelStays(p, service);
  return Object.fromEntries(stays.map((stay) => {
    const saved = roomPlanOf(p, stay);
    if (saved) return [stay.id, structuredClone(saved)];
    const options = p.operations?.rateQuotes?.[stay.id]?.options;
    const roomIds = options?.kind === "stay" ? options.roomIds : undefined;
    // A second hotel without a plan starts empty, so nobody is booked twice.
    return [stay.id, stay.id === service.id || stays.length === 1 ? defaultRoomPlan(p, roomIds) : []];
  }));
}

/** The proposal with these room plans saved on each hotel's rate options. */
export function withRoomPlans(p: OperationalProposal, plans: RoomPlans): OperationalProposal {
  const rateQuotes = { ...p.operations?.rateQuotes };
  for (const [id, roomPlan] of Object.entries(plans)) {
    const rate = rateQuotes[id] ?? {};
    const options = rate.options?.kind === "stay" ? rate.options : { kind: "stay" as const };
    rateQuotes[id] = { ...rate, options: { ...options, roomPlan } };
  }
  return p.operations ? { ...p, operations: { ...p.operations, rateQuotes } } : p;
}

interface Row {
  serviceId: string;
  room: StayRoomChoice;
  number: number;
}

const beds = [{ value: "With bed", label: "With bed" }, { value: "Without bed", label: "Without bed" }];

/** V4 · E staff Rooms table for a stay. Room prices are internal and never reach customer pages. */
export function StayRoomsEditor({ proposal, service, supply, plans, onChange }: {
  proposal: OperationalProposal;
  service: Service;
  supply: SupplyData;
  plans: RoomPlans;
  onChange: (plans: RoomPlans) => void;
}) {
  const stays = parallelStays(proposal, service).filter(({ id }) => id in plans);
  const travellers = proposal.l?.travellers ?? [];
  const families = new Map(familiesOf(proposal).map(({ id, name }) => [id, name]));
  const multipleFamilies = families.size > 1;
  const familyName = (familyId: string) => families.get(familyId) ?? "";
  const people = new Map(travellers.map((person) => [person.id, person]));
  // The agency records family names only: travellers are "Adult 1", "Child · 9", "Infant · 1" within their family.
  const labels = travellerLabels(travellers, (person) => familyIdOf(proposal, person));
  const labelOf = (person: { id: string; category: string }) => labels.get(person.id) ?? person.category;
  const rows: Row[] = [];
  for (const stay of stays) for (const room of plans[stay.id] ?? []) rows.push({ serviceId: stay.id, room, number: rows.length + 1 });

  const cards = useMemo(() => new Map(stays.map((stay) => {
    const pinned = proposal.operations?.rateQuotes?.[stay.id]?.pin?.cardId;
    const card = supply.rateCards.find(({ id }) => id === pinned) ?? applicableV4Cards(proposal, stay, supply)[0];
    return [stay.id, card?.kind === "stay" ? card : undefined] as const;
  })), [proposal, stays.map(({ id }) => id).join(), supply]);

  const priced = useMemo(() => reconcileV4Rates(withRoomPlans(proposal, plans), supply, new Date().toISOString()),
    [proposal, plans, supply]);
  const costs = useMemo(() => new Map(stays.flatMap((stay) =>
    roomCostsForStay(priced, stay).map((cost) => [cost.roomId, cost] as const))), [priced]);

  const update = (serviceId: string, roomId: string, change: (room: StayRoomChoice) => StayRoomChoice) =>
    onChange(Object.fromEntries(Object.entries(plans).map(([id, rooms]) =>
      [id, id === serviceId ? rooms.map((room) => room.id === roomId ? change(room) : room) : rooms])));

  function setGuests(row: Row, ids: string[]) {
    const added = ids.filter((id) => !row.room.travellerIds.includes(id));
    // Choosing someone already in another room moves them here.
    onChange(Object.fromEntries(Object.entries(plans).map(([serviceId, rooms]) => [serviceId, rooms.map((room) => {
      if (serviceId === row.serviceId && room.id === row.room.id) {
        const childBeds = Object.fromEntries(ids.flatMap((id) => people.get(id)?.category === "Child"
          ? [[id, row.room.childBeds?.[id] ?? (/without bed|shares/i.test(people.get(id)!.needs) ? "Without bed" : "With bed")]] : []));
        return { ...room, travellerIds: ids, childBeds };
      }
      if (!room.travellerIds.some((id) => added.includes(id))) return room;
      const travellerIds = room.travellerIds.filter((id) => !added.includes(id));
      const childBeds = Object.fromEntries(Object.entries(room.childBeds ?? {}).filter(([id]) => travellerIds.includes(id)));
      return { ...room, travellerIds, childBeds };
    })])));
  }

  function moveHotel(row: Row, serviceId: string) {
    if (serviceId === row.serviceId) return;
    const card = cards.get(serviceId);
    const roomTypeId = card?.pricing.roomTypes.some(({ id }) => id === row.room.roomTypeId) ? row.room.roomTypeId : card?.pricing.roomTypes[0]?.id;
    onChange(Object.fromEntries(Object.entries(plans).map(([id, rooms]) => [id,
      id === row.serviceId ? rooms.filter((room) => room.id !== row.room.id)
        : id === serviceId ? [...rooms, { ...row.room, roomTypeId }] : rooms])));
  }

  function addRoom() {
    const roomTypeId = cards.get(service.id)?.pricing.roomTypes[0]?.id;
    onChange({ ...plans, [service.id]: [...(plans[service.id] ?? []), { id: uid(), travellerIds: [], roomTypeId, childBeds: {} }] });
  }

  const removeRoom = (row: Row) => onChange({ ...plans, [row.serviceId]: plans[row.serviceId].filter(({ id }) => id !== row.room.id) });

  const hidden = (text: string) => <span className="v4e-rooms-hidden">{text}</span>;
  // Guests from the room's own family show their name; anyone else also shows their family.
  const guestOptions = (row: Row) => {
    const own = row.room.travellerIds.length ? familyIdOf(proposal, people.get(row.room.travellerIds[0]) ?? {}) : undefined;
    return travellers.map((person) => {
      const family = familyIdOf(proposal, person);
      return {
        value: person.id,
        label: [labelOf(person), multipleFamilies && family !== own ? familyName(family) : ""].filter(Boolean).join(" · "),
        ...(multipleFamilies && { description: familyName(family) }),
      };
    });
  };
  const chargeNotes: Record<string, string> = {
    room: "Room rate", single: "Single", "extra-adult": "Extra adult",
    "child-with-bed": "Child bed", "child-without-bed": "Child, no bed", infant: "Infant",
  };
  const placed = new Set(rows.flatMap(({ room }) => room.travellerIds));
  const unplaced = travellers.filter(({ id }) => !placed.has(id));
  const empty = rows.filter(({ room }) => !room.travellerIds.length);
  const total = rows.reduce<number | null>((sum, { room }) => {
    const cost = costs.get(room.id)?.total;
    return sum === null || cost == null ? null : sum + cost;
  }, 0);

  const columns: DataTableColumn<Row>[] = [
    {
      id: "room", header: "Room", width: "6.5rem", mobile: "title",
      cell: ({ room, number }) => {
        const familyIds = [...new Set(room.travellerIds.flatMap((id) => people.has(id) ? [familyIdOf(proposal, people.get(id)!)] : []))];
        return <div className="v4e-rooms-name"><strong>Room {number}</strong>
          {multipleFamilies && familyIds.length > 0 && <small>{familyIds.map(familyName).join(" + ")}</small>}</div>;
      },
    },
    {
      id: "guests", header: "Who's in it", width: "minmax(15rem, 2fr)",
      cell: (row) => <MultiSelect label={hidden(`Room ${row.number} guests`)} value={row.room.travellerIds}
        options={guestOptions(row)} placeholder="Choose travellers" max={3}
        onValueChange={(ids) => setGuests(row, ids)} />,
    },
    {
      id: "type", header: "Room type", width: "minmax(9.5rem, 1fr)",
      cell: (row) => {
        const card = cards.get(row.serviceId);
        return card ? <SelectField label={hidden(`Room ${row.number} type`)}
          value={row.room.roomTypeId ?? card.pricing.roomTypes[0]?.id ?? ""}
          options={card.pricing.roomTypes.map(({ id, name }) => ({ value: id, label: name }))}
          onValueChange={(roomTypeId) => update(row.serviceId, row.room.id, (room) => ({ ...room, roomTypeId }))} />
          : <span className="v4e-rooms-muted">No rate card</span>;
      },
    },
    {
      id: "beds", header: "Child beds", width: "minmax(9.5rem, 1fr)",
      cell: (row) => {
        const children = row.room.travellerIds.flatMap((id) => {
          const person = people.get(id);
          return person && person.category !== "Adult" && priceBandOf(person) === "child" ? [person] : [];
        });
        const adultPriced = row.room.travellerIds.flatMap((id) => {
          const person = people.get(id);
          return person?.category === "Child" && priceBandOf(person) === "adult" ? [person] : [];
        });
        if (!children.length) return <span className="v4e-rooms-muted">
          {adultPriced.length ? `${adultPriced.map(labelOf).join(", ")} priced as adult` : "—"}</span>;
        return <div className="v4e-rooms-beds">{children.map((child) => <SelectField key={child.id}
          label={labelOf(child)}
          value={row.room.childBeds?.[child.id] ?? "Without bed"} options={beds}
          onValueChange={(bed) => update(row.serviceId, row.room.id, (room) => ({
            ...room, childBeds: { ...room.childBeds, [child.id]: bed as "With bed" | "Without bed" },
          }))} />)}
          {adultPriced.length > 0 && <small className="v4e-rooms-muted">
            {adultPriced.map(labelOf).join(", ")} priced as adult</small>}</div>;
      },
    },
    ...(stays.length > 1 ? [{
      id: "hotel", header: "Hotel", width: "minmax(11rem, 1fr)",
      cell: (row: Row) => <SelectField label={hidden(`Room ${row.number} hotel`)} value={row.serviceId}
        options={stays.map(({ id, title }) => ({ value: id, label: title }))} onValueChange={(id) => moveHotel(row, id)} />,
    }] : []),
    {
      id: "price", header: "Room price", width: "minmax(8rem, 0.8fr)", align: "end",
      cell: ({ room }) => {
        const cost = costs.get(room.id);
        if (!room.travellerIds.length) return <span className="v4e-rooms-muted">Add guests</span>;
        if (cost?.total == null) return <span className="v4e-rooms-muted">Not priced</span>;
        return <div className="v4e-rooms-price"><Money value={cost.total} />
          <small>{cost.charges.map(({ kind, amount }) => kind === "infant" && !amount ? "infant free" : chargeNotes[kind]).join(" + ")}</small></div>;
      },
    },
    {
      id: "remove", header: "Remove", headerHidden: true, width: "3rem", align: "end",
      cell: (row) => <IconButton icon="trash" variant="ghost" size="sm" label={`Remove room ${row.number}`} onClick={() => removeRoom(row)} />,
    },
  ];

  return <section className="v4e-rooms" aria-labelledby="v4e-rooms-title">
    <div className="v4e-rooms-heading">
      <div>
        <h3 id="v4e-rooms-title">Rooms on {stays.length > 1 ? "these nights" : "this stay"}</h3>
        <p className="v4e-rooms-muted">
          {stays.length > 1
            ? `${stays.map(({ title }) => title).join(" and ")} share these nights. Move a room with its Hotel column.`
            : `At ${stays[0]?.title ?? service.title}: who sleeps where, each room's type and the children's beds.`} Room prices are for staff only.
        </p>
      </div>
      <Button leadingIcon="plus" onClick={addRoom}>Add room</Button>
    </div>
    {(unplaced.length > 0 || empty.length > 0) && <div className="v4e-rooms-status" role="status">
      {unplaced.length > 0 && <StatusChip tone="warning">Not in a room: {unplaced.map((person) =>
        multipleFamilies ? `${labelOf(person)} (${familyName(familyIdOf(proposal, person))})` : labelOf(person)).join(", ")}</StatusChip>}
      {empty.length > 0 && <StatusChip tone="warning">{empty.map(({ number }) => `Room ${number}`).join(", ")} {empty.length === 1 ? "has" : "have"} no guests</StatusChip>}
    </div>}
    <DataTable className="v4e-rooms-table" label="Rooms" rows={rows} getRowId={({ room }) => room.id}
      getRowLabel={({ number }) => `Room ${number}`} columns={columns} density="compact" mobileLayout="cards" bleed={false} />
    {total !== null && rows.length > 0 && <p className="v4e-rooms-total">
      <span>Hotel price for these rooms</span><Money value={total} />
    </p>}
  </section>;
}
