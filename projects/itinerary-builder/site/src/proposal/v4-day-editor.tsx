import { useEffect, useRef, useState } from "react";
import { Button, FormFooter, FormGrid, FormPageTemplate, FormSection, Modal, Money, PageHeader, TextArea, TextField } from "@paryatech/ui";
import type { PlannerDay } from "./direction-model";
import type { OperationalProposal } from "./l-types";
import type { Service } from "./model";
import { useVariant } from "./variant";
import { ParticipantsField, participantFamilies, stayRoomLabels } from "./v4b/v4b-participants";

export function ServiceParticipants({ proposal, service, ids, roomIds, price, onChange, onRooms }: {
  proposal: OperationalProposal;
  service: Service;
  ids: string[];
  roomIds?: string[];
  price?: number;
  onChange: (ids: string[]) => void;
  onRooms?: () => void;
}) {
  const variant = useVariant();
  if (variant !== "B") return null;
  const count = ids.length || proposal.travelers;
  return <ParticipantsField families={participantFamilies(proposal)} value={ids} onChange={onChange}
    shared={service.type === "Transfer"} rooms={service.type === "Stay" ? stayRoomLabels(proposal, roomIds) : undefined}
    onRooms={service.type === "Stay" ? onRooms : undefined}
    price={price == null ? undefined : <>Selling price for {count} {count === 1 ? "person" : "people"} · <Money value={price} /></>} />;
}

export type DayEditorSection = "highlights" | "cover";

export function V4DayEditor({ title, date, day, editing, fullPage, section, content, onExpand, onChange, onClose, onCloseAutoFocus, onSave }: {
  title: string;
  date: string;
  day: PlannerDay;
  editing: boolean;
  fullPage: boolean;
  section?: DayEditorSection;
  content: React.ReactNode;
  onExpand: (section: DayEditorSection) => void;
  onChange: (patch: Partial<PlannerDay>) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: () => void;
}) {
  const [tried, setTried] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fullPage) return;
    const target = section ? page.current?.querySelector<HTMLElement>(`[data-day-editor-section="${section}"]`) : page.current;
    target?.focus();
  }, [fullPage, section]);

  const submit = () => {
    setTried(true);
    if (day.location.trim()) onSave();
  };
  const fields = <FormGrid columns={2}>
    <TextField label="Date" type="date" value={date} readOnly />
    <TextField label="Place" required value={day.location} error={tried && !day.location.trim() ? "Enter a place." : undefined}
      onValueChange={(location) => onChange({ location })} />
    <TextField label="Day title" span="full" value={day.title || ""} placeholder="A warm island welcome" onValueChange={(title) => onChange({ title })} />
    <TextArea label="Description" span="full" rows={3} value={day.description} onValueChange={(description) => onChange({ description })} />
  </FormGrid>;
  const actions = <><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit">{editing ? "Save day" : "Add day"}</Button></>;
  if (fullPage) return <div ref={page} tabIndex={-1} aria-label={title} className="v4-day-editor-page"
    onKeyDown={(event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    }}>
    <FormPageTemplate header={<PageHeader title={title} />} formLabel={title} onSubmit={submit} footer={<FormFooter>{actions}</FormFooter>}>
      <FormSection title="Day details">{fields}</FormSection>
      <FormSection title="Day content">{content}</FormSection>
    </FormPageTemplate>
  </div>;

  const highlights = day.services.filter(({ type }) => type === "Experience").length;
  return <Modal open title={title} description="Edit the day story, highlights and cover photo." onSubmit={submit}
    onOpenChange={(open) => { if (!open) onClose(); }} onCloseAutoFocus={onCloseAutoFocus} footer={actions}>
    <div className="v4-day-editor-fields">
      {fields}
      <div className="v4-day-editor-detail">
        <div><h3>Highlights</h3><p className="v4-muted">{highlights ? `${highlights} saved ${highlights === 1 ? "activity" : "activities"}` : "No saved activities"}</p></div>
        <Button leadingIcon="compass" onClick={() => onExpand("highlights")}>From saved activities</Button>
      </div>
      <div className="v4-day-editor-detail">
        <div><h3>Cover photo</h3><p className="v4-muted">{day.image ? "Photo selected" : "No photo selected"}</p></div>
        <Button leadingIcon="image" onClick={() => onExpand("cover")}>{day.image ? "Change cover photo" : "Add a cover photo"}</Button>
      </div>
    </div>
  </Modal>;
}
