import { DataTable, Money, type DataTableColumn } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { roomPlanOf } from "../v4e/rooms-model";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { hotelRoomGroups } from "../v4q/rooming";
import type { StaySupplierCharge } from "../v4q/supplier-stay-charges";
import { describeRoomOccupants, minorsOnlyRoom, minorsOnlyRoomNote } from "../v4r/rooming";
import { matchRoomRates, stayRoomRateKeys } from "./room-rate-coverage";
import "./room-rates-worksheet.css";

export { matchRoomRates } from "./room-rate-coverage";

export interface RoomRateContext {
  id: string;
  label: string;
  number: string;
  roomType?: string;
  travellers: string;
  family?: string;
  minorsOnly: boolean;
}

export function roomRateContexts(p: OperationalProposal, service: Service): RoomRateContext[] {
  const plan = roomPlanOf(p, service);
  if (!plan?.length) return [];
  const keys = stayRoomRateKeys(p, service);
  const families = new Map(hotelRoomGroups(p, plan).filter(({ key }) => key !== "unassigned")
    .flatMap(({ name, ids }) => ids.map((id) => [id, name] as const)));

  return stayInquiryRooms(p, plan).map(({ id, occupants }, index) => ({
    ...keys[index],
    travellers: describeRoomOccupants(occupants) || "No travellers assigned",
    family: families.get(id),
    minorsOnly: minorsOnlyRoom(occupants),
  }));
}

export function RoomRatesWorksheet({ rooms, charges, currency, allIn }: {
  rooms: RoomRateContext[];
  charges: readonly StaySupplierCharge[];
  currency: string;
  allIn: boolean;
}) {
  const rates = matchRoomRates(rooms, charges);
  const columns: DataTableColumn<RoomRateContext>[] = [
    { id: "room", header: "Room", width: "1fr", cell: (room) => <div className="room-rates-worksheet-cell">
      <strong>{room.number}</strong>
      {room.roomType && <span className="room-rates-worksheet-meta">{room.roomType}</span>}
    </div> },
    { id: "travellers", header: "Travellers", width: "1.9fr", cell: (room) => <div className="room-rates-worksheet-cell">
      {room.family && <span className="room-rates-worksheet-meta">{room.family}</span>}
      <span>{room.travellers}</span>
      {room.minorsOnly && <span className="room-rates-worksheet-warning">{minorsOnlyRoomNote}</span>}
    </div> },
    { id: "rate", header: "Supplier rate", width: "1.1fr", align: "end", cell: (room) => {
      const charge = allIn ? undefined : rates.get(room.id);
      return <div className="room-rates-worksheet-cell">{charge ? <>
        <Money value={charge.rate} currency={currency} />
        <span className="room-rates-worksheet-meta">{charge.basis === "night" ? "Per night" : "Once per stay"}</span>
      </> : <>
        <span className="jb-sr">{allIn ? "Included in all-in total" : "No separate room rate"}</span>
        <span aria-hidden="true">—</span>
      </>}</div>;
    } },
  ];
  return <div>
    {allIn && <p className="o-costing-muted room-rates-worksheet-note">All-in total for this stay</p>}
    <DataTable label="Room rates worksheet" columns={columns} rows={rooms} getRowId={({ id }) => id}
      getRowLabel={({ label }) => label} density="compact" layout="fit" mobileLayout="cards" bleed={false}
      loading={false} empty={<p className="o-costing-muted">No rooms assigned to this stay.</p>} />
  </div>;
}
