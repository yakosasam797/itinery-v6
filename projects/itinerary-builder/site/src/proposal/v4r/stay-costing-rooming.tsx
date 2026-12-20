import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, FormFooter, ItemList, Pagination } from "@paryatech/ui";
import type { SupplyData } from "../../supply";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { roomSetupIssue, stayInquiryRooms } from "../v4p/stay-rooms";
import { qRajasthanHotelRoomTypes } from "../v4q/hotels";
import { hotelRoomGroups } from "../v4q/rooming";
import { QStayRoomFields } from "../v4q/stay-room-fields";
import { describeRoomOccupants, minorsOnlyRoom, minorsOnlyRoomNote, requestedTripRooms, stayRoomLabels } from "./rooming";
import { costingStayRooming, updateCostingStayRooms } from "./stay-costing-rooming-model";
import { StayRoomList } from "../v4s/stay-room-list";
import { useEditorDirty } from "../v4s/use-editor-dirty";
import { isVariantS } from "../variant";

export function RStayCostingRooms({ proposal, service, optionId, supply, disabled, onSave, onAddAnotherStay, onDirtyChange, sectionId, onCloseInlineEdit, roomRateValue, focused = false, directRooms = false, footerFormId, onSaveAvailabilityChange }: {
  proposal: OperationalProposal;
  service: Service;
  optionId: string;
  supply: SupplyData;
  disabled: boolean;
  onSave: (proposal: OperationalProposal, serviceId: string) => void;
  onAddAnotherStay?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  sectionId?: string;
  onCloseInlineEdit?: (saved?: boolean) => void;
  roomRateValue?: (roomId: string) => ReactNode;
  focused?: boolean;
  directRooms?: boolean;
  footerFormId?: string;
  onSaveAvailabilityChange?: (canSave: boolean) => void;
}) {
  const { rooms, saved, otherStays, unavailable } = costingStayRooming(proposal, service, optionId);
  const editingInline = Boolean(onCloseInlineEdit);
  const editingDirectly = editingInline && directRooms;
  const [draft, setDraft] = useState<StayRoomChoice[] | undefined>(() => editingInline && !editingDirectly ? rooms : undefined);
  const editingRooms = editingDirectly ? draft ?? rooms : draft;
  const [error, setError] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const editButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLFormElement>(null);
  const s = isVariantS();
  const guests = proposal.l?.travellers ?? [];
  const assigned = new Set(rooms.flatMap(({ travellerIds }) => travellerIds));
  const groupNames = new Map(hotelRoomGroups(proposal, rooms).flatMap(({ name, ids }) => ids.map((id) => [id, name])));
  const roomLabels = stayRoomLabels(proposal, rooms);
  const requestedCount = requestedTripRooms(proposal).length;
  const hotelKey = proposal.jHotels?.[service.id]?.hotelKey;
  const property = supply.suppliers.find(({ id }) => hotelKey === `supplier:${id}`)
    ?? supply.suppliers.find(({ name }) => name.trim().toLowerCase() === service.title.trim().toLowerCase());
  const roomTypes = [...qRajasthanHotelRoomTypes(service.title), ...(property?.kind === "stay" ? property.roomTypes.map(({ name }) => name) : [])];
  const issue = editingRooms && roomSetupIssue(proposal, editingRooms, unavailable, true);
  const unchanged = saved && JSON.stringify(editingRooms) === JSON.stringify(rooms);
  const canSave = Boolean(service.customerStay && guests.length && editingRooms && !issue && !disabled && !unchanged);
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(rooms));
  useEditorDirty(onDirtyChange, dirty);
  useLayoutEffect(() => {
    if (!footerFormId || !onSaveAvailabilityChange) return;
    onSaveAvailabilityChange(canSave);
    return () => { if (canSave) onSaveAvailabilityChange(false); };
  }, [canSave, footerFormId, onSaveAvailabilityChange]);
  useEffect(() => {
    if (!editingInline) return;
    const form = editor.current;
    if (editingDirectly) {
      const firstField = form?.querySelector<HTMLElement>('[role="combobox"]:not([disabled]), input:not([disabled])');
      (firstField ?? form?.querySelector<HTMLButtonElement>("button:not([disabled])"))?.focus({ preventScroll: true });
      return;
    }
    form?.querySelector("button")?.focus();
  }, [editingDirectly, editingInline]);
  const closeEdit = (didSave?: boolean) => {
    if (onCloseInlineEdit) {
      if (editingDirectly) {
        setDraft(undefined);
        setError("");
      }
      onCloseInlineEdit(didSave);
      return;
    }
    setDraft(undefined);
    setError("");
    requestAnimationFrame(() => editButton.current?.focus());
  };

  function save(event: FormEvent) {
    event.preventDefault();
    if (!editingRooms || !canSave) return;
    try {
      const next = updateCostingStayRooms(proposal, optionId, service.id, editingRooms, supply);
      onSave(next.proposal, next.serviceId);
      closeEdit(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save these rooms.");
    }
  }

  if (!service.customerStay || !guests.length) return null;
  const displayed = editingRooms ?? rooms;
  const activeIndex = Math.max(0, displayed.findIndex(({ id }) => id === activeRoom));
  const roomId = displayed[activeIndex]?.id;
  const inquiryRooms = saved ? stayInquiryRooms(proposal, focused ? rooms.filter(({ id }) => id === roomId) : rooms) : [];
  const content = <>
    {!editingDirectly && requestedCount > 0 && (!focused || !draft) && (!editingInline || !saved) && <p className="o-costing-muted">Trip room request · {requestedCount} {requestedCount === 1 ? "room" : "rooms"}</p>}
    {!editingDirectly && focused && displayed.length > 1 && <Pagination aria-label="Rooms" page={activeIndex + 1} pageCount={displayed.length}
      onPageChange={(page) => setActiveRoom(displayed[page - 1].id)} />}
    {editingRooms ? <form ref={editor} id={footerFormId} className="o-costing-form" onSubmit={save} onReset={footerFormId ? (event) => {
      event.preventDefault();
      closeEdit(false);
    } : undefined} noValidate>
      {!editingDirectly && !focused && (!editingInline || (saved && dirty)) && <p className="o-costing-muted">{editingInline
        ? "Room changes apply to this option. Review pricing after saving."
        : "Room changes apply to this option. Review the supplier quote and customer selling lines after saving."}</p>}
      {!editingDirectly && otherStays.length > 0 && (editingInline ? <details className="q-costing-disclosure">
        <summary>Other hotels on these dates</summary>
        <p className="o-costing-muted">{otherStays.map(({ service: other }) => other.title).join(", ")}</p>
      </details> : <p className="o-costing-muted">Other stays on these dates · {otherStays.map(({ service: other }) => other.title).join(", ")}</p>)}
      <QStayRoomFields p={proposal} rooms={editingRooms} unavailable={unavailable} roomTypes={roomTypes}
        showBeddingOnDemand={focused || editingInline} visibleRoomId={focused && !editingDirectly ? roomId : undefined}
        onRoomAdded={focused && !editingDirectly ? setActiveRoom : undefined}
        inlineFields={editingInline} initialRoomId={editingInline && !editingDirectly ? editingRooms[0]?.id : undefined}
        directRooms={editingDirectly} disabled={editingDirectly && disabled}
        otherHotelNames={editingDirectly ? [...new Set(otherStays.map(({ service: other }) => other.title))] : undefined}
        roomRateValue={editingInline ? roomRateValue : undefined}
        onChange={(next) => { setDraft(next); setError(""); }} />
      {issue && <p role="status" className="q-stay-room-help">{issue}</p>}
      {error && <p role="alert" className="o-costing-error">{error}</p>}
      {editingDirectly && dirty && <p className="o-costing-muted">Review pricing after saving.</p>}
      {!footerFormId && <FormFooter sticky={!sectionId}>
        <Button type="button" size="sm" variant="secondary" onClick={() => closeEdit(false)}>Cancel</Button>
        <Button type="submit" size="sm" variant="primary" disabled={!canSave}>Save rooms</Button>
      </FormFooter>}
    </form> : <>
      {saved ? s ? <StayRoomList proposal={proposal} rooms={inquiryRooms} roomLabels={roomLabels} />
        : <ItemList items={inquiryRooms.map(({ id, occupants }) => ({
        id,
        label: [roomLabels.get(id), rooms.find((room) => room.id === id)?.roomTypeName].filter(Boolean).join(" · "),
        meta: <>{[groupNames.get(id), describeRoomOccupants(occupants)].filter(Boolean).join(" · ")}
          {minorsOnlyRoom(occupants) && <span className="q-stay-room-review">{minorsOnlyRoomNote}</span>}
        </>,
      }))} /> : <p className="o-costing-muted">Assign travellers and room types for this hotel.</p>}
      <div className="o-costing-form-actions">
        <Button ref={editButton} size="sm" variant="tertiary" leadingIcon="pencil" disabled={disabled}
          onClick={() => {
            setDraft(rooms);
            requestAnimationFrame(() => editor.current?.querySelector("button")?.focus());
          }}>Edit room assignments</Button>
        {onAddAnotherStay && !disabled && <Button size="sm" variant="tertiary" leadingIcon="plus" onClick={onAddAnotherStay}>Add another hotel</Button>}
      </div>
    </>}
  </>;
  return focused || editingInline ? <div className="o-costing-form costing-room-rate-inspection">{content}</div> : <details id={sectionId} className="q-costing-disclosure">
    <summary>Rooms &amp; travellers{saved && ` · ${rooms.length} ${rooms.length === 1 ? "room" : "rooms"} here · ${assigned.size} ${assigned.size === 1 ? "traveller" : "travellers"}`}</summary>
    {content}
  </details>;
}
