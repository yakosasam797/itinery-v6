import { useRef, useState, type FormEvent } from "react";
import { Button, DateText, FormFooter, FormGrid, FormPageTemplate, PageHeader, TextField } from "@paryatech/ui";
import { operations } from "../../l-model";
import type { OperationalProposal } from "../../l-types";
import { ProposalAssigneesField } from "../../v4-assignee";
import { useEditorDirty } from "../../v4s/use-editor-dirty";
import { FamilyProposalDetails } from "./FamilyProposalDetails";
import { getProposalRoomErrors, getTripDays, isProposalChildAge, MAX_CHILDREN, validateProposalDraft, type ProposalDraft, type ProposalErrors } from "./intake-model";
import { ProposalDetails } from "./proposal-details";
import { ProposalSection, type ProposalDetailsProps } from "./proposal-section";
import { applyTripRequirements, tripRequirementsDraft } from "./requirements-model";
import { TransportFields } from "./TransportFields";
import "./trip-requirements.css";

type TextKey = "leadName" | "phone" | "email" | "destination" | "startingLocation";
const title = "Edit trip requirements";

export function TripRequirements({ proposal, familyIntake, onCancel, onSave, onDirtyChange }: {
  proposal: OperationalProposal;
  familyIntake: boolean;
  onCancel: () => void;
  onSave: (proposal: OperationalProposal) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [initial] = useState(() => tripRequirementsDraft(proposal));
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEditorDirty(onDirtyChange, dirty);

  const { assignmentRoster } = operations(proposal);
  const practicalIntake = assignmentRoster !== undefined && initial.request.childAges.every((age) => !age || isProposalChildAge(age, true));
  const draft = form.request;
  const validate = () => {
    const errors = validateProposalDraft(draft, "endpoints", practicalIntake);
    // Older drafts can be incomplete. Route dates are managed by the itinerary.
    for (const field of ["leadName", "phone", "email", "destination"] as const) {
      if (!draft[field].trim()) delete errors[field];
    }
    delete errors.startDate;
    delete errors.endDate;
    return errors;
  };
  const errors: ProposalErrors = submitted ? validate() : getProposalRoomErrors(draft);
  const titleError = submitted && !form.title.trim() ? "Enter a proposal title." : undefined;
  const update = (request: ProposalDraft) => setForm((current) => ({ ...current, request }));
  const field = (key: TextKey) => ({
    value: draft[key], error: errors[key], onValueChange: (value: string) => update({ ...draft, [key]: value }),
  });
  const quantity: ProposalDetailsProps["quantity"] = (key) => ({
    value: Number(draft[key]), error: errors[key],
    onValueChange: (value) => update({ ...draft, [key]: String(value) }),
    max: key === "children" ? MAX_CHILDREN : 9999,
    required: true,
  });
  const assigneeField = <ProposalAssigneesField value={form.assignees} roster={assignmentRoster}
    onChange={(assignees) => setForm((current) => ({ ...current, assignees }))} />;
  const group = familyIntake || Boolean(initial.request.families?.length);
  const Details = group ? FamilyProposalDetails : ProposalDetails;
  const days = getTripDays(draft.startDate, draft.endDate);
  const travellerCount = Number(draft.adults) + Number(draft.children) + Number(draft.infants);
  const submit = (_event: FormEvent<HTMLFormElement>) => {
    if (!dirty) { onCancel(); return; }
    setSubmitted(true);
    if (!form.title.trim() || Object.keys(validate()).length) {
      requestAnimationFrame(() => {
        const invalid = root.current?.querySelector<HTMLElement>("[aria-invalid='true']");
        invalid?.scrollIntoView({ block: "center" });
        invalid?.focus({ preventScroll: true });
      });
      return;
    }
    onSave(applyTripRequirements(proposal, initial, form));
  };

  return <div ref={root} className="proposal-requirements">
    <FormPageTemplate header={<PageHeader title={title} />} formLabel={title} onSubmit={submit}
      footer={<FormFooter>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit">Save requirements</Button>
      </FormFooter>}>
      <ProposalSection title="Proposal" icon="file-text">
        <TextField label="Title" required value={form.title} error={titleError}
          onValueChange={(value) => setForm((current) => ({ ...current, title: value }))} />
      </ProposalSection>
      <ProposalSection title="Contact" showIcon>
        <div className="proposal-v5-contact">
          <TextField label="Traveller name" autoComplete="name" optional {...field("leadName")} />
          <TextField label="Mobile number" type="tel" autoComplete="tel" optional {...field("phone")} />
          <TextField label="Email" className="proposal-v5-email" type="email" autoComplete="email" optional {...field("email")} />
        </div>
      </ProposalSection>
      <ProposalSection title="Destination" showIcon>
        <div className="proposal-v6-route">
          <TextField label="Where you want to go" optional {...field("destination")} />
          <TextField label="Starting location" optional {...field("startingLocation")} />
        </div>
      </ProposalSection>
      <ProposalSection title="Trip" showIcon>
        <FormGrid columns={3}>
          <div><span className="type-label">Start date</span><p className="proposal-v5-meta"><DateText value={draft.startDate} /></p></div>
          <div><span className="type-label">End date</span><p className="proposal-v5-meta"><DateText value={draft.endDate} /></p></div>
          <div><span className="type-label">Number of days</span><p className="proposal-v5-meta">{days ?? "—"}</p></div>
        </FormGrid>
        <p className="proposal-requirements-help proposal-v5-meta">Use Edit route in Itinerary to change travel dates or stops.</p>
      </ProposalSection>
      <Details {...{ draft, errors, update, quantity, assigneeField, submitted, practicalIntake }} />
      <ProposalSection title="Transport" showIcon>
        <p className="proposal-requirements-transport-help proposal-v5-meta">Record requested vehicles here. Edit scheduled transfers in Itinerary.</p>
        <TransportFields vehicles={draft.transport ?? []} travellers={travellerCount} photoBase={practicalIntake ? import.meta.env.BASE_URL : undefined}
          onChange={(transport) => update({ ...draft, transport })} />
      </ProposalSection>
    </FormPageTemplate>
  </div>;
}
