/**
 * V4 · J hotel status on a stay: the status chip is a Menu of the five statuses (Not asked → Asked hotel →
 * Confirmed / Declined / Alternative offered), one click each. "Add note / history" opens a small Modal that
 * records the status with a date and a note and shows the last few changes. Focus returns to the chip.
 */
import { useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, DateField, Icon, Menu, Modal, SelectField, StatusChip, TextField, type MenuItem } from "@paryatech/ui";
import { jHotelStatuses, jStatusMeta, today, type JHotelRecord, type JHotelStatus } from "./hotel-status";
import "./v4j.css";

const format = createFormatters();
const shortDate = (iso: string) => format.dayMonth(iso);

export function JHotelStatusChip({ status }: { status: JHotelStatus }) {
  const meta = jStatusMeta(status);
  // paryatech-ignore-next-line status-chip-domain -- DS-GAP: StatusBadge has no "hotel" domain yet; tones come from jHotelStatuses, one place.
  return <StatusChip size="sm" tone={meta.tone}>{meta.label}</StatusChip>;
}

export interface HotelStatusButtonProps {
  record: Pick<JHotelRecord, "status" | "history" | "hotelName">;
  onChange: (status: JHotelStatus, details: { on: string; note: string }) => void;
  disabled?: boolean;
}

export function HotelStatusButton({ record, onChange, disabled }: HotelStatusButtonProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState(false);
  const meta = jStatusMeta(record.status);
  const items: MenuItem[] = [
    { type: "radio-group", id: "status", label: "Hotel status", value: record.status,
      onValueChange: (value) => { if (value !== record.status) onChange(value as JHotelStatus, { on: today(), note: "" }); },
      items: jHotelStatuses.map(({ value, label }) => ({ value, label })) },
    { type: "separator", id: "sep" },
    { id: "history", label: "Add note / history", icon: "history", onSelect: () => setDialog(true) },
  ];
  return <>
    <Menu align="start" aria-label={`Hotel status for ${record.hotelName}`} items={items}
      trigger={<button ref={trigger} type="button" className="j-status-trigger" disabled={disabled}
        aria-label={`Hotel status: ${meta.label}. Change`}>
        <JHotelStatusChip status={record.status} /><Icon name="chevron-down" size="xs" />
      </button>} />
    {dialog && <HotelStatusModal record={record} onChange={onChange} onClose={() => setDialog(false)}
      returnFocus={() => trigger.current?.focus()} />}
  </>;
}

function HotelStatusModal({ record, onChange, onClose, returnFocus }: HotelStatusButtonProps & { onClose: () => void; returnFocus: () => void }) {
  const [status, setStatus] = useState<JHotelStatus>(record.status);
  const [on, setOn] = useState(today());
  const [note, setNote] = useState("");
  const history = [...record.history].reverse().slice(0, 3);
  const unchanged = status === record.status && !note.trim();
  return <Modal open size="sm" title="Update hotel status" description={record.hotelName}
    onOpenChange={(next) => { if (!next) onClose(); }}
    onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus(); }}
    onSubmit={() => { if (unchanged) return; onChange(status, { on, note }); onClose(); }}
    footer={<div className="j-popover-actions">
      <Button onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={unchanged}>Save status</Button>
    </div>}>
    <div className="j-status">
      <SelectField label="Status" value={status} onValueChange={(value) => setStatus(value as JHotelStatus)}
        options={jHotelStatuses.map(({ value, label }) => ({ value, label }))} hint={jStatusMeta(status).description} />
      <div className="j-status-fields">
        <DateField label="On" value={on} onValueChange={setOn} max={today()} />
        <TextField label="Note" optional value={note} maxLength={140} placeholder="e.g. Spoke to Priya, holding till Fri"
          onValueChange={setNote} />
      </div>
      <div className="j-history">
        <h3 className="j-subhead">History</h3>
        {history.length ? <ol>
          {history.map((entry, index) => <li key={entry.at + index}>
            <span className="j-mono j-muted">{shortDate(entry.on)}</span>
            <span><strong>{jStatusMeta(entry.status).label}</strong>{entry.note && <span className="j-muted"> · {entry.note}</span>}</span>
          </li>)}
        </ol> : <p className="j-muted">No changes recorded yet.</p>}
      </div>
    </div>
  </Modal>;
}
