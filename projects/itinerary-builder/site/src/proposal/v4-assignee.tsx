import { useState } from "react";
import { Avatar, Button, Checkbox, Combobox, Icon, Menu, Modal, MultiSelect } from "@paryatech/ui";
import { assignee, proposalAssignment, proposalTeam, team } from "./team";
import "./v4-itinerary.css";

/**
 * Header chip: who is handling this proposal. A small menu reassigns it. `labelled` (V4 · K) shows it as a labelled
 * control — a ghost button reading "Assigned to [avatar] Name" with a chevron — so it reads as clickable, not a byline.
 */
export function AssigneeMenu({
  owner,
  disabled,
  labelled,
  onAssign,
}: {
  owner: string | undefined;
  disabled?: boolean;
  labelled?: boolean;
  onAssign: (name: string) => void;
}) {
  const current = assignee(owner);
  const label = current ? `Assigned to ${current.name}. Change assignee` : "Not assigned. Assign someone";
  return (
    <Menu
      align="start"
      aria-label="Change who is assigned"
      items={[
        {
          type: "radio-group",
          id: "assignee",
          label: "Assigned to",
          value: current?.name || "",
          onValueChange: onAssign,
          items: team.map((member) => ({ value: member.name, label: member.name, description: member.role })),
        },
      ]}
      trigger={labelled ? (
        <Button variant="ghost" size="sm" trailingIcon="chevron-down" className="v4-assignee-button" disabled={disabled} aria-label={label}
          title={current ? `Assigned to ${current.name} (${current.role})` : "Not assigned yet"}>
          <span className="v4-assignee-label">
            <span className="v4-assignee-prefix">Assigned to</span>
            {current ? <Avatar className="v4-assignee-avatar" name={current.name} size="xs" /> : <Icon name="user-plus" size="sm" />}
            <span>{current ? current.name : "No one yet"}</span>
          </span>
        </Button>
      ) : (
        <button
          type="button"
          className="v4-assignee"
          data-empty={current ? undefined : true}
          disabled={disabled}
          title={current ? `Assigned to ${current.name} (${current.role})` : "Not assigned yet"}
          aria-label={label}
        >
          {current ? <Avatar className="v4-assignee-avatar" name={current.name} size="xs" /> : <Icon name="user-plus" size="sm" />}
          <span>{current ? current.name : "Assign owner"}</span>
        </button>
      )}
    />
  );
}

/** Create / edit proposal field. */
/** `quiet`: no hint under the field (V4 · L says less). */
export function AssigneeField({ value, onChange, quiet }: { value: string | undefined; onChange: (name: string) => void; quiet?: boolean }) {
  return (
    <Combobox
      label="Assigned to"
      placeholder="Choose a team member"
      searchPlaceholder="Search team"
      emptyText="No team member matches"
      leadingIcon="user"
      hint={quiet ? undefined : "This person prepares the proposal and follows up with the client."}
      value={assignee(value)?.name || ""}
      onValueChange={onChange}
      options={team.map((member) => ({ value: member.name, label: member.name, description: member.role }))}
    />
  );
}

export function ProposalAssigneesField({ value, onChange, disabled, roster }: {
  value: string[];
  onChange: (names: string[]) => void;
  disabled?: boolean;
  roster?: string[];
}) {
  return <MultiSelect label="Assigned to" value={value} onValueChange={onChange} disabled={disabled} max={2}
    placeholder="Choose team members" searchPlaceholder="Search team" emptyText="No team member matches"
    options={proposalTeam(value, roster).map(({ name, role }) => ({ value: name, label: name, description: role || undefined }))} />;
}

export function ProposalAssigneesButton({ names, disabled, onAssign, roster }: {
  names: string[];
  disabled: boolean;
  onAssign: (names: string[]) => void;
  roster?: string[];
}) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const selected = draft ?? names;
  const primary = names[0];
  const nextPrimary = proposalAssignment(primary ?? "", selected).owner;
  const changed = names.length !== selected.length || selected.some((name) => !names.includes(name));
  return <>
    <Button variant="ghost" size="sm" trailingIcon="chevron-down" className="v4-assignee-button"
      disabled={disabled} aria-label={`Assigned to ${primary ?? "Unassigned"}${names.length > 1 ? ` +${names.length - 1}` : ""}`}
      aria-description={names.length > 1 ? `Also assigned: ${names.slice(1).join(", ")}` : undefined}
      title={names.join(", ") || "Unassigned"} aria-haspopup="dialog" onClick={() => setDraft(names)}>
      <span className="v4-assignee-label">
        {primary ? <Avatar className="v4-assignee-avatar" name={primary} size="xs" /> : <Icon name="user-plus" size="sm" />}
        <span>{primary ?? "Unassigned"}</span>
        {names.length > 1 && <span>+{names.length - 1}</span>}
      </span>
    </Button>
    <Modal title="Assigned to" size="sm" open={draft !== null}
      onOpenChange={(open) => setDraft(open ? names : null)}
      onSubmit={() => {
        if (disabled || !changed) return;
        onAssign(selected);
        setDraft(null);
      }}
      footer={<>
        <Button variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={disabled || !changed}>Save assignees</Button>
      </>}>
      <div className="q-assignee-options" role="group" aria-label="Team members">
        {proposalTeam([...names, ...selected], roster).map(({ name, role }) => (
          <Checkbox key={name} label={name} description={name === nextPrimary ? "Primary assignee" : role || undefined}
            checked={selected.includes(name)} disabled={disabled}
            onCheckedChange={(checked) => setDraft((current) => checked ? [...(current ?? names), name] : (current ?? names).filter((person) => person !== name))} />
        ))}
      </div>
    </Modal>
  </>;
}
