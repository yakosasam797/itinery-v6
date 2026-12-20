/**
 * V4 · G stay record (full page): the chosen hotel with its hotel status, "Requested vs Hotel proposed", and the
 * rooms with their resolved rates. Staff set the status after contacting the hotel and record a hotel-proposed
 * alternative without touching the requirement. Staff-only: supplier costs and notes.
 */
import { useEffect, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  ActivityTimeline, Button, DataTable, EmptyState, Menu, Modal, Money, PageHeader, Panel, RecordOverviewLayout, SelectField,
  TextArea, TextField, IconButton,
} from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { HotelAlternative } from "../v4g";
import { CandidateCard } from "./candidate-card";
import { requirementSummary, roomSummary } from "./requirement";
import { hotelStatuses, statusMeta, type GStayRecord, type HotelStatus } from "./stay-record";
import { setGStayAlternative, setGStayStatus } from "./stay-actions";
import { GStayStatusChip } from "./stay-status";
import "./stay-finder.css";

const format = createFormatters();

export function GStayPage({ proposal, serviceId, onBack, onFindAnother, onRemove, onSave, disabled }: {
  proposal: OperationalProposal;
  serviceId: string;
  onBack: () => void;
  onFindAnother: () => void;
  onRemove: () => void;
  onSave: (next: OperationalProposal, message: string) => void;
  disabled?: boolean;
}) {
  const record = proposal.gStays?.[serviceId];
  const [status, setStatus] = useState<HotelStatus>(record?.status ?? "awaiting");
  const [note, setNote] = useState("");
  const [altOpen, setAltOpen] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.closest("main")?.scrollTo?.(0, 0);
    page.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { if (record) setStatus(record.status); }, [record?.status]);
  if (!record) return <EmptyState variant="error" title="This stay no longer exists" action={<Button onClick={onBack}>Back to itinerary</Button>} />;
  const { offer, requirement } = record;
  const day = proposal.days.findIndex(({ id }) => id === requirement.dayId) + 1;
  const families = new Map(requirement.families.map(({ id, name }) => [id, name]));
  const rows = requirement.rooms.map((room) => {
    const assignment = offer.roomAssignments.find(({ requestedRoomId }) => requestedRoomId === room.id);
    const change = record.alternative?.roomChanges.find(({ requestedRoomId }) => requestedRoomId === room.id);
    return { room, family: families.get(room.familyId ?? "") ?? "", type: assignment?.resolution?.roomTypeName ?? "Not placed", change };
  });
  const saveStatus = () => {
    if (status === "alternative" && !record.alternative) { setAltOpen(true); return; }
    onSave(setGStayStatus(proposal, serviceId, status, note.trim()), `Hotel status: ${statusMeta(status).label}`);
    setNote("");
  };
  return <div ref={page} className="g-stay-page">
    <PageHeader title={offer.hotel.name}
      description={`Day ${day} · ${offer.hotel.city} · ${format.dateRange(record.checkIn, record.checkOut)} · ${offer.mealPlan} · ${requirementSummary(requirement)}`}
      status={<GStayStatusChip record={record} size="md" />}
      actions={<>
        <Button variant="tertiary" leadingIcon="arrow-left" onClick={onBack}>Back to itinerary</Button>
        <Button leadingIcon="search" disabled={disabled} onClick={onFindAnother}>Find another stay</Button>
        <Menu trigger={<IconButton icon="more-vertical" variant="ghost" label="More stay actions" />} items={[
          { id: "remove", label: "Remove stay", icon: "trash", destructive: true, disabled, onSelect: onRemove },
        ]} />
      </>} />
    <RecordOverviewLayout
      main={<>
        <Panel title="Requested vs hotel proposed" actions={<Button size="sm" variant="tertiary" leadingIcon={record.alternative ? "pencil" : "plus"}
          disabled={disabled} onClick={() => setAltOpen(true)}>{record.alternative ? "Edit alternative" : "Record hotel alternative"}</Button>}
          padding="none">
          <DataTable label="Requested vs hotel proposed" bleed={false} layout="fit" density="compact" mobileLayout="cards"
            rows={rows} getRowId={(row) => row.room.id} empty={<EmptyState size="sm" title="No rooms in the requirement" />}
            columns={[
              { id: "room", header: "Room", width: "minmax(9rem, 0.8fr)", mobile: "title", cell: (row) => <span className="g-cell-stack"><strong>{row.family}</strong><span className="g-muted">{row.room.label}</span></span> },
              { id: "requested", header: "Requested", width: "minmax(12rem, 1.4fr)", cell: (row) => <span className="g-cell-stack"><span>{roomSummary(row.room)}</span><span className="g-muted">{row.type}</span></span> },
              { id: "proposed", header: "Hotel proposed", width: "minmax(12rem, 1.4fr)", cell: (row) => row.change
                ? <span className="g-cell-stack g-proposed"><span>{row.change.note}</span></span>
                : <span className="g-muted">{record.alternative ? "No change" : record.status === "confirmed" ? "Confirmed as requested" : "—"}</span> },
            ]} />
          {record.alternative && <p className="g-panel-note"><strong>Hotel's note:</strong> {record.alternative.note}
            {record.alternative.proposedAt && <span className="g-muted"> · {format.dateTime(record.alternative.proposedAt)}</span>}</p>}
        </Panel>
        <Panel title="Rooms and rates" meta={offer.totalIsEstimate ? "Estimate" : "Resolved"}>
          <CandidateCard offer={offer} rooms={requirement.rooms} families={requirement.families} selected={false} onRoomType={() => undefined} readOnly />
        </Panel>
      </>}
      rail={<>
        <Panel title="Hotel status" footer={<Button variant="primary" disabled={disabled || (status === record.status && !note.trim())} onClick={saveStatus}>
          {status === "alternative" && !record.alternative ? "Record alternative" : "Update status"}</Button>}>
          <div className="g-status-form">
            <SelectField label="Status" value={status} onValueChange={(value) => setStatus(value as HotelStatus)} disabled={disabled}
              options={hotelStatuses.map(({ value, label, description }) => ({ value, label, description }))} />
            <TextField label="Note" optional value={note} disabled={disabled} placeholder="e.g. Spoke to the front office" onValueChange={setNote} />
            <p className="g-muted">{statusMeta(status).description}</p>
          </div>
        </Panel>
        <Panel title="Cost" meta="Staff only">
          <div className="g-cost">
            {offer.total !== undefined ? <Money value={offer.total} size="xl" /> : <span className="g-muted">No price</span>}
            <span className="g-muted">{offer.totalIsEstimate ? "Estimated supplier cost" : "Supplier cost"} · {offer.nights} {offer.nights === 1 ? "night" : "nights"}</span>
          </div>
        </Panel>
        <Panel title="History">
          <ActivityTimeline groupByDay={false} items={record.history.slice().reverse().map((entry, i) => ({
            id: String(i), at: entry.at, title: statusMeta(entry.status).label, description: entry.note,
            icon: entry.status === "confirmed" ? "check-circle" : entry.status === "declined" ? "x-circle" : "history",
          }))} />
        </Panel>
      </>} />
    {altOpen && <AlternativeModal record={record} onClose={() => setAltOpen(false)}
      onSave={(alternative) => {
        onSave(setGStayAlternative(proposal, serviceId, alternative), alternative ? "Recorded the hotel's alternative" : "Removed the hotel's alternative");
        setAltOpen(false);
      }} />}
  </div>;
}

/** Medium content that fits without scrolling for up to four rooms: one line per room plus the hotel's note. */
function AlternativeModal({ record, onClose, onSave }: {
  record: GStayRecord;
  onClose: () => void;
  onSave: (alternative: HotelAlternative | undefined) => void;
}) {
  const [note, setNote] = useState(record.alternative?.note ?? "");
  const [changes, setChanges] = useState<Record<string, string>>(() =>
    Object.fromEntries((record.alternative?.roomChanges ?? []).map(({ requestedRoomId, note: text }) => [requestedRoomId, text])));
  const [tried, setTried] = useState(false);
  const families = new Map(record.requirement.families.map(({ id, name }) => [id, name]));
  const filled = Object.entries(changes).filter(([, text]) => text.trim());
  const submit = () => {
    setTried(true);
    if (!note.trim() || !filled.length) return;
    onSave({ note: note.trim(), roomChanges: filled.map(([requestedRoomId, text]) => ({ requestedRoomId, note: text.trim() })), proposedAt: record.alternative?.proposedAt });
  };
  return <Modal open size="md" title="Hotel's alternative" description="What the hotel offered instead. The requirement stays as requested."
    onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={submit}
    footer={<>
      {record.alternative && <Button variant="ghost" onClick={() => onSave(undefined)}>Remove alternative</Button>}
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit">Save alternative</Button>
    </>}>
    <div className="g-alt-form">
      <TextArea label="Hotel's note" rows={2} value={note} placeholder="e.g. No 4th bed in Room 1 — move one adult into Room 2"
        error={tried && !note.trim() ? "Enter what the hotel said." : undefined} onValueChange={setNote} />
      {record.requirement.rooms.map((room) => <TextField key={room.id} size="sm"
        label={`${families.get(room.familyId ?? "")} ${room.label.toLowerCase()} · ${roomSummary(room)}`}
        placeholder="As requested" value={changes[room.id] ?? ""}
        onValueChange={(text) => setChanges((current) => ({ ...current, [room.id]: text }))} />)}
      {tried && !filled.length && <p className="g-error" role="alert">Describe the change for at least one room.</p>}
    </div>
  </Modal>;
}
