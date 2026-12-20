/**
 * V4 · J options (tiers), made obvious:
 * - "+ Add option": a small modal (name, copy from an option or blank, a short customer note).
 * - "Manage options": a modal to rename, reorder, set "Our pick" and delete (with confirmation). Up to 4 options, so
 *   it never scrolls.
 * - Item menus: "Make different in {option}" and "Same in all options", plus a quiet marker naming each option's version.
 * - `useSelectedOption` for the shell: the option staff are looking at, kept in the URL (`?tier=`).
 */
import { useEffect, useRef, useState } from "react";
import {
  Button, ConfirmDialog, Icon, IconButton, Modal, RadioGroup, SelectField, TextArea, TextField, type MenuItem,
} from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import type { ProposalTier } from "../v4b/contracts";
import { deleteTier, isOptionArrangement, recommendedTierOf, reorderTiers, tiersOf } from "../v4b/tiers-model";
import { useStaffOptions } from "../v4b/v4b-tier-switcher";
import { optionNameError } from "../v4b/v4b-options-editor";
import { addOption, makeDifferentIn, optionVersions, renameOption } from "./options";
import { isVariantAL } from "../variant";
import "./v4j.css";

/** The option staff are looking at. `tier` is the recommended option until staff pick another. */
export function useSelectedOption(p: OperationalProposal) {
  const { tier, options, setSelected } = useStaffOptions(p);
  const tiers = tiersOf(p);
  return { selected: tier, tiers, hasOptions: tiers.length > 1, options, setSelected };
}

export function AddOptionModal({ proposal, onChange, onClose, defaultFrom, onCloseAutoFocus }: {
  proposal: OperationalProposal;
  onChange: (proposal: OperationalProposal, event: string, tierId: string) => void;
  onClose: () => void;
  defaultFrom?: string;
  /** Where focus goes when the modal closes (defaults to the opener). */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const tiers = tiersOf(proposal);
  const [name, setName] = useState(tiers.length === 1 ? "Premium" : "");
  const [from, setFrom] = useState(defaultFrom ?? recommendedTierOf(proposal).id);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const single = tiers.length === 1;
  const [current, setCurrent] = useState(tiers[0].name);
  const arrangementOptions = isVariantAL();
  const submit = () => {
    try {
      const before = new Set(tiers.map(({ id }) => id));
      const added = addOption(proposal, { name, from, note });
      const next = single && current.trim() && current.trim() !== tiers[0].name ? renameOption(added, tiers[0].id, current) : added;
      const issue = optionNameError(tiersOf(next));
      if (issue) { setError(issue); return; }
      const created = next.tiers!.find(({ id }) => !before.has(id))!;
      onChange(next, `Added option ${name.trim()}`, created.id);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Check the option name.");
    }
  };
  return <Modal open size="sm" title="Add option" onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={submit} onCloseAutoFocus={onCloseAutoFocus}
    description={arrangementOptions ? "Set up another choice for accommodation and transport." : single ? "The customer will choose between options. The trip you have now becomes the first one." : undefined}
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit">Add option</Button></>}>
    <div className="j-stack">
      {single && <TextField label="Name the current trip" value={current} maxLength={24} required
        hint="Customers see both names side by side." onValueChange={(value) => { setCurrent(value); setError(""); }} />}
      <TextField label="New option name" value={name} maxLength={24} required autoFocus error={error || undefined}
        placeholder="e.g. Premium" onValueChange={(value) => { setName(value); setError(""); }} />
      <SelectField label="Copy from" value={from} onValueChange={setFrom}
        hint={arrangementOptions ? undefined : from === "blank" ? "Starts empty. Add its stays, transport and activities in Itinerary." : "Starts with the same stays, transport and activities. Change what differs."}
        options={[...tiers.map(({ id, name: label }) => ({ value: id, label: single ? current.trim() || label : label })),
          { value: "blank", label: arrangementOptions ? "No stays or transfers" : "Blank" }]} />
      <TextArea label="Customer note" optional rows={2} maxLength={160} value={note} onValueChange={setNote}
        placeholder="e.g. Upgraded hotels with valley views" hint="Shown to the customer under the option name." />
    </div>
  </Modal>;
}

export function ManageOptionsModal({ proposal, onChange, onClose, onAdd, onCloseAutoFocus, focusFooterOnOpen, compact }: {
  proposal: OperationalProposal;
  onChange: (proposal: OperationalProposal, event: string) => void;
  onClose: () => void;
  onAdd?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  focusFooterOnOpen?: boolean;
  compact?: boolean;
}) {
  const tiers = tiersOf(proposal);
  const recommended = recommendedTierOf(proposal).id;
  const addButton = useRef<HTMLButtonElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focusFooterOnOpen) return;
    const frame = requestAnimationFrame(() => (addButton.current ?? doneButton.current)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusFooterOnOpen]);
  const [names, setNames] = useState(() => Object.fromEntries(tiers.map(({ id, name }) => [id, name])));
  const [remove, setRemove] = useState<ProposalTier>();
  const [error, setError] = useState("");
  const only = (tier: ProposalTier) => proposal.days.flatMap(({ services }) => services)
    .filter((service) => (!isVariantAL() || isOptionArrangement(service)) && service.tierIds?.length === 1 && service.tierIds[0] === tier.id).length;
  const move = (index: number, to: number) => {
    const ids = tiers.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(index, 1));
    onChange(reorderTiers(proposal, ids), `Moved option ${tiers[index].name}`);
  };
  const rename = (tier: ProposalTier) => {
    const name = names[tier.id] ?? tier.name;
    if (name.trim() === tier.name) return;
    const next = renameOption(proposal, tier.id, name);
    const issue = optionNameError(tiersOf(next));
    if (issue) { setError(issue); return; }
    setError("");
    onChange(next, `Renamed option to ${name.trim()}`);
  };
  return <Modal open size="md" title="Manage options" onOpenChange={(open) => { if (!open) onClose(); }} onCloseAutoFocus={onCloseAutoFocus}
    description="Rename, reorder, pick the one you recommend, or delete an option."
    footer={<>{onAdd && tiers.length < 4 && <Button ref={addButton} leadingIcon="plus" onClick={onAdd}>Add option</Button>}
      <Button ref={doneButton} variant="primary" onClick={onClose}>Done</Button></>}>
    <ol className="j-options" data-compact={compact || undefined}>
      {tiers.map((tier, index) => <li key={tier.id} className="j-option-row">
        <span className="j-option-index j-mono">{index + 1}</span>
        <TextField className="j-option-name" label={`Option ${index + 1} name`} value={names[tier.id] ?? tier.name} maxLength={24}
          onValueChange={(value) => setNames((current) => ({ ...current, [tier.id]: value }))}
          onBlur={() => rename(tier)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); rename(tier); } }} />
        <span className="j-option-pick">
          <RadioGroup aria-label={`Our pick: ${tier.name}`} value={recommended === tier.id ? tier.id : ""}
            onValueChange={() => onChange({ ...proposal, recommendedTierId: tier.id }, `Our pick: ${tier.name}`)}
            options={[{ value: tier.id, label: "Our pick" }]} />
        </span>
        <span className="j-option-tools">
          <IconButton icon="arrow-up" size="sm" variant="ghost" label={`Move ${tier.name} up`} disabled={index === 0} onClick={() => move(index, index - 1)} />
          <IconButton icon="arrow-down" size="sm" variant="ghost" label={`Move ${tier.name} down`} disabled={index === tiers.length - 1} onClick={() => move(index, index + 1)} />
          <IconButton icon="trash" size="sm" variant="ghost" label={`Delete ${tier.name}`} disabled={tiers.length < 2} onClick={() => setRemove(tier)} />
        </span>
      </li>)}
    </ol>
    {error && <p className="j-danger" role="alert">{error}</p>}
    {tiers.length >= 4 && <p className="j-muted">Up to 4 options.</p>}
    {remove && <ConfirmDialog open title={`Delete ${remove.name}?`} confirmLabel="Delete option"
      description={only(remove) ? `${only(remove)} ${only(remove) === 1 ? "item is" : "items are"} only in ${remove.name} and will be removed. Items shared with other options stay.`
        : "Items shared with other options stay."}
      onOpenChange={(open) => { if (!open) setRemove(undefined); }}
      onConfirm={() => onChange(deleteTier(proposal, remove.id), `Deleted option ${remove.name}`)} />}
  </Modal>;
}

/** The header slot: "+ Add option", and "Manage options" once there are two. Owns both modals. */
export function OptionsHeaderControls({ proposal, onChange, onAdded, disabled }: {
  proposal: OperationalProposal;
  onChange: (proposal: OperationalProposal, event: string) => void;
  /** Called with the new option's id, e.g. to switch the view to it. */
  onAdded?: (tierId: string) => void;
  disabled?: boolean;
}) {
  const [dialog, setDialog] = useState<"add" | "manage">();
  const tiers = tiersOf(proposal);
  return <>
    {tiers.length > 1 && <Button size="sm" variant="ghost" leadingIcon="sliders" disabled={disabled} onClick={() => setDialog("manage")}>
      Manage options</Button>}
    <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled || tiers.length >= 4} onClick={() => setDialog("add")}>Add option</Button>
    {dialog === "add" && <AddOptionModal proposal={proposal} onClose={() => setDialog(undefined)}
      onChange={(next, event, tierId) => { onChange(next, event); onAdded?.(tierId); }} />}
    {dialog === "manage" && <ManageOptionsModal proposal={proposal} onClose={() => setDialog(undefined)} onChange={onChange}
      onAdd={() => setDialog("add")} />}
  </>;
}

/**
 * Menu actions for a stay, transport or activity: "Make different in {option}" for each option it's shared with,
 * and "Same in all options" once it differs. `onForked` receives the new copy (e.g. to pick another hotel for it).
 */
export function optionMenuItems(p: OperationalProposal, service: Service, { onPatch, onForked, onMerge, disabled }: {
  onPatch: (proposal: OperationalProposal, event: string) => void;
  onForked?: (proposal: OperationalProposal, copy: Service, tier: ProposalTier) => void;
  /** Ask before merging (the caller shows a confirmation); defaults to merging straight away. */
  onMerge: (service: Service) => void;
  disabled?: boolean;
}): MenuItem[] {
  const tiers = tiersOf(p);
  if (tiers.length < 2 || disabled || isVariantAL() && !isOptionArrangement(service)) return [];
  const membership = service.tierIds ?? tiers.map(({ id }) => id);
  const items: MenuItem[] = membership.length > 1 ? tiers.filter(({ id }) => membership.includes(id)).map((tier) => ({
    id: `different-${tier.id}`, label: `Make different in ${tier.name}`, icon: "duplicate" as const, onSelect: () => {
      const result = makeDifferentIn(p, service.id, tier.id);
      onPatch(result.proposal, `Made ${service.title} different in ${tier.name}`);
      onForked?.(result.proposal, result.service, tier);
    },
  })) : [];
  if (optionVersions(p, service).length > 1 || service.tierIds)
    items.push({ id: "same", label: "Same in all options", icon: "copy", onSelect: () => onMerge(service) });
  return items;
}

/** Quiet marker on an item that differs between options: "Comfort · Alpine Resort   Premium · Woodberry". */
export function OptionMarker({ proposal, service }: { proposal: OperationalProposal; service: Service }) {
  const versions = optionVersions(proposal, service);
  if (versions.length < 2) return null;
  return <span className="j-marker" aria-label={`Differs by option: ${versions.map(({ tier, service: s }) => `${tier.name}, ${s.title}`).join("; ")}`}>
    <Icon name="sliders" size="xs" />
    {versions.map(({ tier, service: s }) => <span key={tier.id} data-current={s.id === service.id || undefined}>
      <strong>{tier.name}</strong> {s.title}</span>)}
  </span>;
}
