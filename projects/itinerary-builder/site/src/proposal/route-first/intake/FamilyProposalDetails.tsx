import { useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, Checkbox, ConfirmDialog, FormGrid, Modal, QuantityField, SelectField, TextField } from "@paryatech/ui";
import { ProposalSection, type ProposalDetailsProps } from "./proposal-section";
import {
  getProposalFamilyErrors, isProposalChildAge, MAX_CHILDREN, setProposalFamilies,
  type ProposalFamilyErrors, type RouteFirstFamilyRequest,
} from "./intake-model";
import { AGE_OPTIONS, TRIP_AGE_HINTS, TRIP_CHILD_AGE_OPTIONS, Bedding, ProposalAssignment, ProposalDetails } from "./proposal-details";
import "./families.css";

const format = createFormatters();
const wholeCount = (value: string) => Number(value) || 0;
const newFamily = (): RouteFirstFamilyRequest => ({
  id: crypto.randomUUID(), name: "", adults: "0", childAges: [], infants: "0", rooms: "0",
  adultExtraBeds: "0", childExtraBeds: "0", childrenWithoutBed: "0",
});
const familyName = (family: RouteFirstFamilyRequest, index: number) => family.name.trim() || `Family ${index + 1}`;

type FamilyOperation = { kind: "move" | "remove"; source: RouteFirstFamilyRequest };

export function FamilyProposalDetails(props: ProposalDetailsProps) {
  const { draft, update, assigneeField, errors, submitted = false, practicalIntake } = props;
  const families = draft.families ?? [];
  const [operation, setOperation] = useState<FamilyOperation>();
  const [trim, setTrim] = useState<{ id: string; nextCount: number; removed: number }>();
  const addButton = useRef<HTMLButtonElement>(null);
  const saveGroups = (next: RouteFirstFamilyRequest[]) => update(setProposalFamilies(draft, next));
  const saveFamily = (next: RouteFirstFamilyRequest) => saveGroups(families.map((family) => family.id === next.id ? next : family));
  const addFamily = () => {
    const next = newFamily();
    const first = families.length ? families : [{
      ...newFamily(),
      name: "Family 1", adults: draft.adults, infants: draft.infants, childAges: draft.childAges, childIds: draft.childIds, rooms: draft.rooms,
      adultExtraBeds: draft.adultExtraBeds, childExtraBeds: draft.childExtraBeds, childrenWithoutBed: draft.childrenWithoutBed,
    }];
    saveGroups([...first, next]);
    requestAnimationFrame(() => document.getElementById(`proposal-family-name-${next.id}`)?.focus());
  };
  const removeFamily = (family: RouteFirstFamilyRequest) => {
    const hasDetails = family.childAges.length > 0 || [
      family.adults, family.infants, family.rooms, family.adultExtraBeds, family.childExtraBeds, family.childrenWithoutBed,
    ].some((value) => wholeCount(value) > 0);
    if (hasDetails) setOperation({ kind: "remove", source: family });
    else {
      saveGroups(families.filter(({ id }) => id !== family.id));
      requestAnimationFrame(() => addButton.current?.focus());
    }
  };
  const changeChildCount = (family: RouteFirstFamilyRequest, count: number, confirmed = false) => {
    const removed = family.childAges.slice(count).filter(Boolean).length;
    if (!confirmed && removed) {
      setTrim({ id: family.id, nextCount: count, removed });
      return;
    }
    saveFamily({
      ...family, childAges: Array.from({ length: count }, (_, index) => family.childAges[index] ?? ""),
      ...(family.childIds && { childIds: Array.from({ length: count }, (_, index) => family.childIds?.[index]) }),
    });
  };
  const add = <Button ref={addButton} type="button" variant="secondary" size="sm" leadingIcon="plus" onClick={addFamily}>Add family</Button>;
  if (!families.length) return <ProposalDetails {...props} travellerActions={<div className="proposal-family-toolbar">{add}</div>} />;

  const issues = getProposalFamilyErrors(families, submitted, practicalIntake);
  const travellerCount = Number(draft.adults) + Number(draft.children) + Number(draft.infants);
  const switchToGroup = () => {
    saveGroups([]);
    requestAnimationFrame(() => addButton.current?.focus());
  };
  return <>
    <ProposalSection title="Travellers" showIcon>
      <div className="proposal-families">
        <output className="proposal-v5-meta" aria-label="Family totals">
          {format.number(travellerCount)} {travellerCount === 1 ? "traveller" : "travellers"}
          {" · "}{format.number(families.length)} {families.length === 1 ? "family" : "families"}
          {" · "}{format.number(Number(draft.rooms))} {draft.rooms === "1" ? "room" : "rooms"}
        </output>
        {families.map((family, index) => <FamilyFields key={family.id} family={family} index={index} practicalIntake={practicalIntake}
          errors={issues[index]} childLimit={MAX_CHILDREN - Number(draft.children) + family.childAges.length}
          onChange={saveFamily} onChildCount={(count) => changeChildCount(family, count)}
          onMove={families.length > 1 ? () => setOperation({ kind: "move", source: family }) : undefined}
          onRemove={families.length > 1 ? () => removeFamily(family) : undefined} />)}
        {errors.children && <p className="proposal-v5-error" role="alert">{errors.children}</p>}
        {errors.families && <p className="proposal-v5-error" role="alert">{errors.families}</p>}
        <div className="proposal-family-toolbar">
          {add}
          <Button type="button" variant="tertiary" size="sm" onClick={switchToGroup}>Back to one group</Button>
        </div>
      </div>
    </ProposalSection>
    <ProposalAssignment>{assigneeField}</ProposalAssignment>
    {operation && <FamilyOperationDialog operation={operation} families={families} onClose={() => setOperation(undefined)}
      onApply={(next) => {
        saveGroups(next);
        setOperation(undefined);
        if (operation.kind === "remove") requestAnimationFrame(() => addButton.current?.focus());
      }} />}
    {trim && <ConfirmDialog open title="Remove recorded child ages?"
      description={`Reducing the child count removes ${trim.removed === 1 ? "one recorded age" : `${format.number(trim.removed)} recorded ages`} from this family.${families.length > 1 ? " Use Move travellers to transfer children into another family." : ""}`}
      confirmLabel="Reduce child count" cancelLabel="Keep child count"
      onOpenChange={(open) => { if (!open) setTrim(undefined); }}
      onConfirm={() => {
        const family = families.find(({ id }) => id === trim.id);
        if (family) changeChildCount(family, trim.nextCount, true);
        setTrim(undefined);
      }} />}
  </>;
}

function FamilyFields({ family, index, errors, childLimit, onChange, onChildCount, onMove, onRemove, practicalIntake }: {
  family: RouteFirstFamilyRequest;
  index: number;
  errors: ProposalFamilyErrors;
  childLimit: number;
  practicalIntake?: boolean;
  onChange: (next: RouteFirstFamilyRequest) => void;
  onChildCount: (value: number) => void;
  onMove?: () => void;
  onRemove?: () => void;
}) {
  const quantity = (key: "adults" | "infants" | "rooms" | "adultExtraBeds" | "childExtraBeds" | "childrenWithoutBed") => ({
    value: wholeCount(family[key]),
    error: errors[key],
    onValueChange: (value: number) => onChange({ ...family, [key]: String(value) }),
    max: 9999,
    required: true,
  });
  const canMove = wholeCount(family.adults) + family.childAges.length + wholeCount(family.infants) > 0;
  return <fieldset className="proposal-family">
    <legend className="type-subsection-title">Family {index + 1}</legend>
    <div className="proposal-family-name">
      <TextField id={`proposal-family-name-${family.id}`} label="Family name" required maxLength={80}
        value={family.name} error={errors.name} onValueChange={(name) => onChange({ ...family, name })} />
      {onMove && <div className="proposal-family-actions">
        <Button type="button" size="sm" variant="tertiary" disabled={!canMove} onClick={onMove}>Move travellers</Button>
        <Button type="button" size="sm" variant="tertiary" onClick={onRemove}>Remove family</Button>
      </div>}
    </div>
    <div className="proposal-family-counts">
      <QuantityField label="Adults" hint={practicalIntake ? TRIP_AGE_HINTS.adults : undefined} unit={{ one: "adult", other: "adults" }} {...quantity("adults")} />
      <QuantityField label="Children" hint={practicalIntake ? TRIP_AGE_HINTS.children : undefined} unit={{ one: "child", other: "children" }} value={family.childAges.length}
        max={Math.max(family.childAges.length, childLimit)} required onValueChange={onChildCount} />
      <QuantityField label="Infants" hint={practicalIntake ? TRIP_AGE_HINTS.infants : undefined} unit={{ one: "infant", other: "infants" }} {...quantity("infants")} />
    </div>
    {family.childAges.length > 0 && <fieldset className="proposal-family-ages">
      <legend className="proposal-v5-sr-only">Child ages</legend>
      {family.childAges.map((age, index) => {
        const valid = isProposalChildAge(age, practicalIntake);
        return <SelectField key={index} label={`Child ${index + 1} age`} options={practicalIntake ? TRIP_CHILD_AGE_OPTIONS : AGE_OPTIONS} placeholder="Age" required
          value={valid ? String(Number(age)) : ""} error={errors.childAges && !valid ? "Select an age." : undefined}
          onValueChange={(next) => onChange({ ...family, childAges: family.childAges.map((current, i) => i === index ? next : current) })} />;
      })}
    </fieldset>}
    <div className="proposal-v6-rooms proposal-family-rooms">
      <QuantityField label="Rooms" unit={{ one: "room", other: "rooms" }} {...quantity("rooms")} />
      <Bedding draft={{ ...family, children: String(family.childAges.length) }} errors={errors} quantity={quantity} />
    </div>
  </fieldset>;
}

function FamilyOperationDialog({ operation, families, onClose, onApply }: {
  operation: FamilyOperation;
  families: RouteFirstFamilyRequest[];
  onClose: () => void;
  onApply: (families: RouteFirstFamilyRequest[]) => void;
}) {
  const { source } = operation;
  const removing = operation.kind === "remove";
  const targets = families.flatMap((family, index) => family.id === source.id ? [] : [{ value: family.id, label: familyName(family, index) }]);
  const [target, setTarget] = useState(targets[0]?.value ?? "");
  const [adults, setAdults] = useState(0);
  const [infants, setInfants] = useState(0);
  const [children, setChildren] = useState<number[]>([]);

  const canApply = target && (removing || adults > 0 || infants > 0 || children.length > 0);
  const sum = (a: string, b: string) => String(wholeCount(a) + wholeCount(b));
  const apply = () => {
    if (!canApply) return;
    const movingAges = source.childAges.filter((_, index) => removing || children.includes(index));
    const movingIds = source.childAges.flatMap((_, index) => removing || children.includes(index) ? [source.childIds?.[index]] : []);
    const movedAdults = removing ? source.adults : String(adults);
    const movedInfants = removing ? source.infants : String(infants);
    onApply(families.flatMap((family) => {
      if (family.id === source.id) return removing ? [] : [{
        ...family, adults: String(wholeCount(family.adults) - adults), infants: String(wholeCount(family.infants) - infants),
        childAges: family.childAges.filter((_, index) => !children.includes(index)),
        ...(family.childIds && { childIds: family.childIds.filter((_, index) => !children.includes(index)) }),
      }];
      if (family.id !== target) return [family];
      return [{
        ...family,
        adults: sum(family.adults, movedAdults), infants: sum(family.infants, movedInfants), childAges: [...family.childAges, ...movingAges],
        ...((source.childIds || family.childIds) && { childIds: [...family.childAges.map((_, index) => family.childIds?.[index]), ...movingIds] }),
        ...(removing && {
          rooms: sum(family.rooms, source.rooms), adultExtraBeds: sum(family.adultExtraBeds, source.adultExtraBeds),
          childExtraBeds: sum(family.childExtraBeds, source.childExtraBeds), childrenWithoutBed: sum(family.childrenWithoutBed, source.childrenWithoutBed),
        }),
      }];
    }));
  };
  return <Modal open title={removing ? "Remove family" : "Move travellers"} size="sm"
    description={removing ? "Move this family's travellers, rooms and bedding to another family." : "Choose who to move. Room and bedding counts stay with each family."}
    onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={apply}
    footer={<>
      <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={!canApply}>{removing ? "Move and remove" : "Move travellers"}</Button>
    </>}>
    <FormGrid columns={2}>
      <SelectField label="Move to family" required span="full" options={targets} value={target} onValueChange={setTarget} />
      {!removing && <>
        {wholeCount(source.adults) > 0 && <QuantityField label="Adults" value={adults} max={wholeCount(source.adults)} onValueChange={setAdults} />}
        {wholeCount(source.infants) > 0 && <QuantityField label="Infants" value={infants} max={wholeCount(source.infants)} onValueChange={setInfants} />}
      </>}
    </FormGrid>
    {!removing && source.childAges.length > 0 && <fieldset className="proposal-family-move-children">
      <legend className="type-label">Children to move</legend>
      {source.childAges.map((age, index) => <Checkbox key={index}
        label={`Child ${index + 1}${isProposalChildAge(age) ? ` · Age ${age}` : " · Age missing"}`}
        checked={children.includes(index)}
        onCheckedChange={(checked) => setChildren((selected) => checked ? [...selected, index] : selected.filter((current) => current !== index))} />)}
    </fieldset>}
  </Modal>;
}
