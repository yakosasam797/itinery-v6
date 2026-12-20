import { useId, useState, type ReactNode } from "react";
import { Button, QuantityField, SelectField, type SelectOption } from "@paryatech/ui";
import { isProposalChildAge, PROPOSAL_TRIP_AGES, setChildCount, type ProposalDraft, type ProposalErrors } from "./intake-model";
import { ProposalSection, type ProposalDetailsProps } from "./proposal-section";
import "./proposal.css";

export const AGE_OPTIONS: SelectOption[] = Array.from({ length: 18 }, (_, age) => ({
  value: String(age),
  label: `${age} ${age === 1 ? "yr" : "yrs"}`,
}));
export const TRIP_CHILD_AGE_OPTIONS = AGE_OPTIONS.slice(PROPOSAL_TRIP_AGES.childMin, PROPOSAL_TRIP_AGES.adultMin);
export const TRIP_AGE_HINTS = { adults: "Ages 12+", children: "Ages 2–11", infants: "Under 2 years" };

const BEDDING = [
  { key: "adultExtraBeds", label: "Adult extra beds", one: "adult extra bed", other: "adult extra beds" },
  { key: "childExtraBeds", label: "Child extra beds", one: "child extra bed", other: "child extra beds" },
  { key: "childrenWithoutBed", label: "Children without a bed", one: "child without a bed", other: "children without a bed" },
] as const;

type BeddingKey = (typeof BEDDING)[number]["key"];

export function Bedding({ draft, errors, quantity }: {
  draft: Pick<ProposalDraft, "children" | BeddingKey>;
  errors: Pick<ProposalErrors, BeddingKey>;
  quantity: (key: BeddingKey) => ReturnType<ProposalDetailsProps["quantity"]>;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const summaryId = useId();
  const needsCorrection = BEDDING.some(({ key }) => !!errors[key]);
  const expanded = open || needsCorrection;
  const fields = BEDDING.filter(({ key }) => key === "adultExtraBeds" || Number(draft.children) > 0 || Number(draft[key]) !== 0 || errors[key]);
  const summary = BEDDING.flatMap(({ key, one, other }) => {
    const count = Number(draft[key]);
    return count > 0 ? [`${count} ${count === 1 ? one : other}`] : [];
  }).join(" · ");

  return (
    <>
      <div className="proposal-v6-bedding-trigger">
        <Button variant="secondary" size="input" leadingIcon="bed" trailingIcon={expanded ? "chevron-up" : "chevron-down"}
          aria-controls={panelId} aria-expanded={expanded} aria-describedby={!expanded && summary ? summaryId : undefined}
          disabled={needsCorrection} onClick={() => setOpen(!expanded)}>
          Bedding options
        </Button>
        {!expanded && summary && <p id={summaryId} className="proposal-v5-meta">{summary}</p>}
      </div>
      <div id={panelId} className="proposal-v6-bedding-panel" role="group" aria-label="Bedding counts" hidden={!expanded}>
        {expanded && <div className="proposal-v6-bedding-fields">
          {fields.map(({ key, label, one, other }) => {
            const binding = quantity(key);
            return <QuantityField key={key} label={label} unit={{ one, other }} layout="inline" {...binding} required={false}
              onValueChange={(value) => {
                setOpen(true);
                binding.onValueChange(value);
              }} />;
          })}
        </div>}
      </div>
    </>
  );
}

export function ProposalDetails({ draft, errors, update, quantity, assigneeField, travellerActions, practicalIntake }: ProposalDetailsProps & { travellerActions?: ReactNode }) {
  const ageGroupId = useId();

  return <>
    <ProposalSection title="Travellers" showIcon>
      <div className="proposal-v6-travellers">
        <QuantityField label="Adults" hint={practicalIntake ? TRIP_AGE_HINTS.adults : undefined} unit={{ one: "adult", other: "adults" }} {...quantity("adults")} />
        <QuantityField label="Children" unit={{ one: "child", other: "children" }} {...quantity("children")}
          hint={practicalIntake ? TRIP_AGE_HINTS.children : undefined}
          aria-controls={draft.childAges.length > 0 ? ageGroupId : undefined}
          onValueChange={(value) => update(setChildCount(draft, String(value)))} />
        {draft.childAges.length > 0 && <fieldset id={ageGroupId} className="proposal-v6-ages">
          <legend className="proposal-v5-sr-only">Child ages</legend>
          {draft.childAges.map((age, index) => {
            const valid = isProposalChildAge(age, practicalIntake);
            return <SelectField key={index} label={`Child ${index + 1} age`} options={practicalIntake ? TRIP_CHILD_AGE_OPTIONS : AGE_OPTIONS} placeholder="Age" required
              value={valid ? String(Number(age)) : ""} error={errors.childAges && !valid ? "Select an age." : undefined}
              onValueChange={(next) => update({ ...draft, childAges: draft.childAges.map((current, i) => i === index ? next : current) })} />;
          })}
        </fieldset>}
        <QuantityField label="Infants" hint={practicalIntake ? TRIP_AGE_HINTS.infants : undefined} className="proposal-v6-infants" unit={{ one: "infant", other: "infants" }} {...quantity("infants")} />
      </div>
      {travellerActions}
    </ProposalSection>

    <ProposalSection title="Rooms" showIcon>
      <div className="proposal-v6-rooms">
        <QuantityField label="Total rooms" unit={{ one: "room", other: "rooms" }} {...quantity("rooms")} />
        <Bedding draft={draft} errors={errors} quantity={quantity} />
      </div>
    </ProposalSection>

    <ProposalAssignment>{assigneeField}</ProposalAssignment>
  </>;
}

export function ProposalAssignment({ children }: { children: ReactNode }) {
  return children ? <ProposalSection title="Assignment" showIcon>
    <div className="proposal-v6-assignee">{children}</div>
  </ProposalSection> : null;
}
