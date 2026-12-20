import { useId, useState } from "react";
import { Button, ConfirmDialog, FormGrid, FormSection, IconButton, Menu, Modal, RadioGroup, SelectField, TextArea, TextField } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { ProposalTier } from "./contracts";
import { addTier, deleteTier, duplicateTier, recommendedTierOf, reorderTiers, tiersOf } from "./tiers-model";

export function optionNameError(tiers: readonly ProposalTier[]) {
  const names = tiers.map(({ name }) => name.trim().toLowerCase());
  return names.some((name) => !name || name.length > 24) || new Set(names).size !== names.length
    ? "Give each option a different name of 1 to 24 characters." : "";
}

type OptionDialog = { mode: "add" | "duplicate" | "rename"; tierId: string };

export function StaffOptionDialog({ proposal, action, onChange, onClose }: {
  proposal: OperationalProposal;
  action: OptionDialog;
  onChange: (proposal: OperationalProposal) => void;
  onClose: () => void;
}) {
  const tiers = tiersOf(proposal);
  const source = tiers.find(({ id }) => id === action.tierId) ?? recommendedTierOf(proposal);
  const [from, setFrom] = useState(source.id);
  const [name, setName] = useState(action.mode === "rename" ? source.name : action.mode === "duplicate" ? `${source.name.slice(0, 19)} copy` : "");
  const [error, setError] = useState("");
  const title = action.mode === "rename" ? "Rename option" : action.mode === "duplicate" ? "Duplicate option" : "Add option";
  const submit = () => {
    try {
      if (action.mode === "rename") {
        const next = tiers.map((tier) => tier.id === source.id ? { ...tier, name: name.trim() } : tier);
        const issue = optionNameError(next);
        if (issue) { setError(issue); return; }
        onChange({ ...proposal, tiers: next });
      } else {
        onChange(action.mode === "duplicate" ? duplicateTier(proposal, from, { name }) : addTier(proposal, { name, sourceTierId: from }));
      }
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Review the option name.");
    }
  };
  return <Modal open className="v4b-option-dialog" size="sm" title={title} onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={submit} footer={<>
    <Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit">{action.mode === "rename" ? "Save name" : title}</Button>
  </>}>
    <div className="v4b-stack">
      <TextField className="v4b-option-name-field" label="Name" value={name} maxLength={24} required error={error || undefined} onValueChange={(value) => { setName(value); setError(""); }} />
      {action.mode !== "rename" && <SelectField label="Start from" options={tiers.map(({ id, name }) => ({ value: id, label: name }))} value={from}
        onValueChange={setFrom} disabled={action.mode === "duplicate"} />}
    </div>
  </Modal>;
}

export function OptionsEditor({ proposal, onChange, tried }: {
  proposal: OperationalProposal;
  onChange: (proposal: OperationalProposal) => void;
  tried: boolean;
}) {
  const tiers = tiersOf(proposal);
  const recommended = recommendedTierOf(proposal).id;
  const [action, setAction] = useState<OptionDialog>();
  const [remove, setRemove] = useState<ProposalTier>();
  const [dragged, setDragged] = useState<string>();
  const [over, setOver] = useState<string>();
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  const reorderHint = useId();
  const full = tiers.length >= 4;
  const removeCount = remove ? proposal.days.flatMap(({ services }) => services).filter(({ tierIds }) => tierIds?.length === 1 && tierIds[0] === remove.id).length : 0;
  const edit = (id: string, change: Partial<ProposalTier>) => onChange({ ...proposal, tiers: tiers.map((tier) => tier.id === id ? { ...tier, ...change } : tier) });
  const move = (index: number, to: number) => {
    if (index < 0 || to < 0 || index === to || to >= tiers.length) return;
    const ids = tiers.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(index, 1));
    onChange(reorderTiers(proposal, ids));
    const name = tiers[index].name.trim() || `Option ${index + 1}`;
    setMoveAnnouncement(`${name} moved to position ${to + 1} of ${tiers.length}.`);
  };
  return <FormSection id="v4b-options" title="Options" icon="sliders" description="Offer one trip, or let the customer choose between versions (for example Comfort and Premium).">
    <div className="v4b-stack">
      {tiers.length <= 1 ? <div className="v4b-bar">
        <span>One version of this trip</span>
        <Button variant="secondary" size="sm" leadingIcon="plus" onClick={() => setAction({ mode: "add", tierId: recommended })}>Add an option</Button>
      </div> : <>
        <span className="v4b-announcement" id={reorderHint}>Use the up and down arrow keys to reorder.</span>
        <span className="v4b-announcement" aria-live="polite" aria-atomic="true">{moveAnnouncement}</span>
        {tiers.map((tier, index) => {
          const displayName = tier.name.trim() || `Option ${index + 1}`;
          const invalid = tried && (!tier.name.trim() || tiers.some(({ id, name }) => id !== tier.id && name.trim().toLowerCase() === tier.name.trim().toLowerCase()));
          return <section key={tier.id} className="v4b-card" aria-label={displayName} data-drop-target={over === tier.id || undefined}
            onDragOver={(event) => {
              if (!dragged || dragged === tier.id) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (over !== tier.id) setOver(tier.id);
            }}
            onDrop={(event) => {
              if (!dragged) return;
              event.preventDefault();
              move(tiers.findIndex(({ id }) => id === dragged), index);
              setDragged(undefined);
              setOver(undefined);
            }}>
            <div className="v4b-bar v4b-card-heading">
              <div className="v4b-bar">
                <IconButton label={`Reorder ${displayName}`} aria-describedby={reorderHint} icon="grip" size="sm" variant="ghost" draggable onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", tier.id);
                  setDragged(tier.id);
                }} onDragEnd={() => { setDragged(undefined); setOver(undefined); }} onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  move(index, index + (event.key === "ArrowUp" ? -1 : 1));
                }} />
                <h3 className="v4b-subtitle">{index + 1} · {displayName}</h3>
              </div>
              <Menu trigger={<IconButton icon="more-horizontal" label={`${displayName} actions`} variant="ghost" size="sm" />} items={[
                { id: "duplicate", label: "Duplicate", icon: "copy", disabled: full, onSelect: () => setAction({ mode: "duplicate", tierId: tier.id }) },
                { id: "up", label: "Move up", icon: "arrow-up", disabled: index === 0, onSelect: () => move(index, index - 1) },
                { id: "down", label: "Move down", icon: "arrow-down", disabled: index === tiers.length - 1, onSelect: () => move(index, index + 1) },
                { id: "delete", label: "Delete", icon: "trash", destructive: true, onSelect: () => setRemove(tier) },
              ]} />
            </div>
            <FormGrid columns={2}>
              <TextField label="Name" value={tier.name} required maxLength={24} error={invalid ? "Enter a unique option name." : undefined} onValueChange={(name) => edit(tier.id, { name })} />
              <TextArea className="v4b-option-note" rows={3} label="Customer note" optional hint="Describe this option. The proposal adds “Our pick” automatically."
                value={tier.note ?? ""} onValueChange={(note) => edit(tier.id, { note })} />
            </FormGrid>
          </section>;
        })}
        <RadioGroup aria-label="Our pick" orientation="horizontal" value={recommended} options={tiers.map(({ id, name }) => ({ value: id, label: `Our pick: ${name || "Unnamed option"}` }))}
          onValueChange={(recommendedTierId) => onChange({ ...proposal, recommendedTierId })} />
        <div className="v4b-bar"><Button variant="secondary" size="sm" leadingIcon="plus" disabled={full} onClick={() => setAction({ mode: "add", tierId: recommended })}>Add option</Button>
          {full && <span className="v4b-muted">Up to 4 options</span>}</div>
        <p className="v4b-muted">New options start as a copy. Change their stays, transport or other services in Itinerary.</p>
      </>}
    </div>
    {action && <StaffOptionDialog proposal={proposal} action={action} onChange={onChange} onClose={() => setAction(undefined)} />}
    {remove && <ConfirmDialog open title={`Delete ${remove.name}?`} confirmLabel="Delete option" description={removeCount
      ? `${removeCount} ${removeCount === 1 ? "service is" : "services are"} only in ${remove.name} and will be removed. Shared services stay.` : "Shared services stay."}
      onOpenChange={(open) => { if (!open) setRemove(undefined); }} onConfirm={() => onChange(deleteTier(proposal, remove.id))} />}
  </FormSection>;
}
