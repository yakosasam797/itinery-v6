import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, DescriptionList, FormFooter, FormGrid, FormSection, Panel, SelectField, SettingsPageTemplate, Tag, TextField, type SettingsNavItem } from "@paryatech/ui";
import { operations, type OperationalProposal } from "../l-model";
import { proposalAssignees, team } from "../team";
import { ProposalAssigneesField } from "../v4-assignee";
import { isVariantQ, isVariantS } from "../variant";
import "./n-settings.css";

const sections = [
  { id: "general", label: "General", icon: "sliders", description: "Trip details and assignee" },
  { id: "presentation", label: "Presentation", icon: "image", description: "Cover, template and terms" },
  { id: "sharing", label: "Sharing", icon: "share", description: "Quote validity and versions" },
  { id: "lifecycle", label: "Lifecycle", icon: "archive", description: "Archive or restore" },
] as const satisfies readonly SettingsNavItem[];

const compactSections = sections.map(({ id, label, icon }) => ({ id, label, icon }));
const sectionContext = {
  general: "Proposal name, team assignment and trip requirements",
  presentation: "Customer cover, proposal template and terms",
  sharing: "Quote validity and saved customer versions",
  lifecycle: "Archive or restore the working proposal",
};

export type NSettingsView = (typeof sections)[number]["id"] | "versions";

export function proposalSettingsView(value: string | null): NSettingsView {
  return value === "versions" ? isVariantS() ? "sharing" : value : sections.find((section) => section.id === value)?.id ?? "general";
}

interface NSettingsProps {
  proposal: OperationalProposal;
  disabled: boolean;
  view: NSettingsView;
  onNavigate: (view: NSettingsView) => void;
  cover: ReactNode;
  versions: ReactNode;
  onSaveGeneral: (changes: { title: string; owner: string; assignees?: string[] }) => void;
  onEditRequirements: () => void;
  onTerms: () => void;
  onSaveExpiry: (days: number) => void;
  canRestore: boolean;
  onArchive: () => void;
}

function SettingsSection({ title, description, panel, action, children }: {
  title: string;
  description?: string;
  panel: boolean;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const headingId = useId();
  if (!panel) return <FormSection title={title} description={description} headingLevel={3}>
    {action ? <div className="n-settings-row-action">{action}</div> : children}
  </FormSection>;

  const Heading = isVariantS() ? "h2" : "h3";
  return <Panel aria-labelledby={headingId} padding="none">
    <header className="n-settings-panel-heading"><Heading id={headingId}>{title}</Heading></header>
    <div className={action ? "n-settings-panel-content n-settings-row-action" : "n-settings-panel-content"}>
      {description && <p className="n-settings-description">{description}</p>}
      {action ? <div className="n-settings-action">{action}</div> : children}
    </div>
  </Panel>;
}

function ValidityForm({ days, disabled, onSave }: { days: number; disabled: boolean; onSave: (days: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const value = draft ?? String(days);
  const nextDays = Number(value);
  const valid = Number.isInteger(nextDays) && nextDays >= 1 && nextDays <= 365;
  const changed = nextDays !== days;

  return <form noValidate onSubmit={(event) => {
    event.preventDefault();
    setTouched(true);
    if (!disabled && valid && changed) {
      onSave(nextDays);
      setDraft(null);
      setTouched(false);
    }
  }}>
    <div className="n-settings-validity-field">
      <TextField
        label="Valid for"
        type="number"
        min={1}
        max={365}
        step={1}
        suffix="days"
        value={value}
        disabled={disabled}
        onValueChange={setDraft}
        onBlur={() => setTouched(true)}
        hint="Measured from the day a customer version is created."
        error={touched && !valid ? "Enter a whole number from 1 to 365." : undefined}
      />
    </div>
    <FormFooter sticky={false} className="n-settings-save">
      <Button type="submit" variant="primary" disabled={disabled || !changed}>Save validity</Button>
    </FormFooter>
  </form>;
}

export function NSettings({
  proposal, disabled, view, onNavigate, cover, versions, onSaveGeneral, onEditRequirements, onTerms, onSaveExpiry, canRestore, onArchive,
}: NSettingsProps) {
  const record = operations(proposal);
  const q = isVariantQ();
  const s = isVariantS();
  const settings = useRef<HTMLElement>(null);
  const [general, setGeneral] = useState<{ title?: string; owner?: string; assignees?: string[] }>({});
  const [triedGeneral, setTriedGeneral] = useState(false);
  const title = general.title ?? proposal.title;
  const owner = general.owner ?? record.owner;
  const savedAssignees = proposalAssignees(record);
  const assignees = general.assignees ?? savedAssignees;
  const assignmentChanged = q
    ? assignees.length !== savedAssignees.length || assignees.some((name) => !savedAssignees.includes(name))
    : owner !== record.owner;
  const generalDirty = title.trim() !== proposal.title || assignmentChanged;
  const owners = Array.from(new Set([...team.map(({ name }) => name), record.owner].filter(Boolean)));
  const activeId = view === "versions" ? "sharing" : view;
  const active = sections.find(({ id }) => id === activeId)!;
  useEffect(() => {
    const nav = q ? settings.current?.querySelector("nav") : undefined;
    const item = nav?.querySelector('[aria-current="page"]');
    if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
    const rail = nav.getBoundingClientRect();
    const selection = item.getBoundingClientRect();
    if (selection.right > rail.right) nav.scrollLeft += selection.right - rail.right;
    else if (selection.left < rail.left) nav.scrollLeft -= rail.left - selection.left;
  }, [activeId, q]);

  return <section ref={settings} className="n-settings" data-reference={q || undefined} aria-label="Proposal settings">
    <SettingsPageTemplate
      className={s ? "n-settings-compact-layout" : undefined}
      header={s ? undefined : q ? <header className="n-settings-header">
        <h2 className="n-settings-title">{active.label}</h2>
        <p className="n-settings-description">{sectionContext[activeId]}</p>
      </header> : <h2 className="n-settings-title">Proposal settings</h2>}
      nav={q ? compactSections : [...sections]} activeId={activeId} navLabel="Proposal settings sections"
      onNavigate={(id) => {
        const next = sections.find((section) => section.id === id);
        if (next) onNavigate(next.id);
      }}
    >
      {view === "general" && <>
        <SettingsSection panel={q} title="Proposal details"
          description={q ? undefined : "Name this working proposal and assign who looks after it."}>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            setTriedGeneral(true);
            if (disabled || !generalDirty || !title.trim()) return;
            onSaveGeneral({ title: title.trim(), owner, assignees: q ? assignees : undefined });
            setGeneral({});
            setTriedGeneral(false);
          }}>
            <FormGrid columns={2}>
              <TextField label="Proposal name" value={title} disabled={disabled} required
                error={triedGeneral && !title.trim() ? "Enter a proposal name." : undefined}
                onValueChange={(value) => setGeneral((draft) => ({ ...draft, title: value }))} />
              {q ? <ProposalAssigneesField value={assignees} disabled={disabled} roster={record.assignmentRoster}
                onChange={(names) => setGeneral((draft) => ({ ...draft, assignees: names }))} /> : <SelectField label="Assigned to" value={owner} disabled={disabled}
                options={owners.map((name) => ({ label: name, value: name }))}
                onValueChange={(value) => setGeneral((draft) => ({ ...draft, owner: value }))} />}
            </FormGrid>
            <FormFooter sticky={false} className="n-settings-save">
              <Button type="submit" variant="primary" disabled={disabled || !generalDirty}>Save proposal details</Button>
            </FormFooter>
          </form>
        </SettingsSection>
        <SettingsSection panel={q} title="Trip requirements" description="Manage travel dates, travellers, rooms and requested services."
          action={<Button id="n-edit-trip-requirements" variant="secondary" leadingIcon="pencil" onClick={onEditRequirements} disabled={disabled}>Edit trip requirements</Button>} />
      </>}
      {view === "presentation" && <>
        {q ? <Panel className="n-settings-cover" aria-label="Customer cover" padding="none">{cover}</Panel> : cover}
        <SettingsSection panel={q} title="Inclusions & terms"
          description={q ? "Manage the inclusions, exclusions, booking and payment terms the customer sees." : "Manage the inclusions, exclusions and booking terms the customer sees."}
          action={<Button variant="secondary" trailingIcon="arrow-right" onClick={onTerms}>Open inclusions and terms</Button>} />
      </>}
      {activeId === "sharing" && (s || view === "sharing") && <>
        <SettingsSection panel={q} title="Quote validity" description="Set how long a new customer version can be accepted.">
          <ValidityForm key={proposal.id} days={record.expiryDays} disabled={disabled} onSave={onSaveExpiry} />
        </SettingsSection>
        {s ? versions : <SettingsSection panel={q} title="Customer versions"
          description={record.versions.length ? "Review saved versions and their sharing history." : "No customer versions created yet."}
          action={<Button variant="secondary" id="n-settings-versions" trailingIcon="arrow-right" onClick={() => onNavigate("versions")}>View customer versions</Button>} />}
      </>}
      {!s && view === "versions" && <>
        <div><Button type="button" variant="tertiary" leadingIcon="arrow-left" autoFocus onClick={() => {
          onNavigate("sharing");
          requestAnimationFrame(() => document.getElementById("n-settings-versions")?.focus());
        }}>Back to sharing</Button></div>
        {versions}
      </>}
      {view === "lifecycle" && <SettingsSection panel={q} title="Proposal status">
        <DescriptionList columns={1} items={[{ label: "Status", value: <Tag size="sm">{record.archived ? "Archived" : "Active"}</Tag> }]} />
        <div className="n-settings-lifecycle">
          <p>{record.archived ? "Restore the proposal to resume editing." : "Archive the proposal to make the working draft read-only."}</p>
          <Button variant="secondary" leadingIcon={record.archived ? "rotate-ccw" : "archive"}
            disabled={record.archived ? !canRestore : disabled} onClick={onArchive}>
            {record.archived ? "Restore proposal" : "Archive proposal"}
          </Button>
        </div>
      </SettingsSection>}
    </SettingsPageTemplate>
  </section>;
}
