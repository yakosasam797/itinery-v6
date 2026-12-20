import { useId, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, ConfirmDialog, Icon, IconButton, Menu, Modal, Panel, TextArea, TextField, type IconName, toast } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import type { CustomTerm } from "../v4b/contracts";
import { isVariantAG, isVariantQ } from "../variant";
import { TermsImport } from "./n-terms-import";
import { editTermRows, isBankDetailsTitle, isLongTermsText, proposalTermsLimit, termRows, termsLengthMessage, termsLimit, visibleCustomTerms, withoutLegacyQScheduleCopy, type TermsField, type TermsValues } from "./n-terms-model";
import { TermsTemplateEditor } from "./n-terms-template-editor";
import "./n-terms.css";

const format = createFormatters();
const sections = {
  inclusions: { title: "What's included", item: "inclusion", icon: "check", placeholder: "e.g. Private airport transfers", plural: "inclusions" },
  exclusions: { title: "What's not included", item: "exclusion", icon: "minus", placeholder: "e.g. International flights", plural: "exclusions" },
  terms: { title: "Booking terms", item: "condition", icon: "file-check", placeholder: "e.g. A 25% deposit confirms the booking.", plural: "conditions" },
  paymentTerms: { title: "Payment terms", item: "payment term", icon: "wallet", placeholder: "e.g. Quote your booking reference when making a payment.", plural: "payment terms" },
} satisfies Record<TermsField, { title: string; item: string; icon: IconName; placeholder: string; plural: string }>;
const contentTitles = {
  inclusions: "Inclusions", exclusions: "Exclusions", terms: "Terms and conditions", paymentTerms: "Payment terms",
} satisfies Record<TermsField, string>;
const standardContent = [
  { id: "important-notes", title: "Important notes", icon: "notes", empty: "No important notes added." },
  { id: "cancellation-policy", title: "Cancellation policy", icon: "file-check", empty: "No cancellation policy added." },
] satisfies { id: string; title: string; icon: IconName; empty: string }[];

type Clause = { field: TermsField; index?: number; value: string; anchorId: string };
type CustomTermDraft = CustomTerm & { sectionId?: string };

function ProposalTermsText({ text }: { text: string }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const firstLine = text.trim().split(/\r?\n/, 1)[0];
  const excerpt = firstLine.length <= 190 ? firstLine
    : firstLine.slice(0, 190).replace(/\s+\S*$/, "").trimEnd();
  return <div className="n-terms-text">
    <p id={id}>{expanded ? text : `${excerpt}…`}</p>
    <Button size="sm" variant="tertiary" aria-expanded={expanded} aria-controls={id}
      onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : "Show full text"}</Button>
  </div>;
}

function TermsText({ value }: { value: string }) {
  return isVariantAG() && isLongTermsText(value) ? <ProposalTermsText text={value} /> : <p>{value}</p>;
}

function TermsCategory({ field, title = sections[field].title, text, disabled, onEdit, onRemove }: {
  field: TermsField;
  title?: string;
  text: string;
  disabled: boolean;
  onEdit: (clause: Clause) => void;
  onRemove: (clause: Clause) => void;
}) {
  const { icon, item, plural } = sections[field];
  const clauses = termRows(text);
  const addId = `n-terms-add-${field}`;
  return <section className="n-terms-category" data-terms-field={field} aria-labelledby={`n-terms-title-${field}`}>
    <div className="n-terms-category-head">
      <div className="n-terms-category-title">
        <span className="n-terms-marker" aria-hidden="true"><Icon name={icon} size="md" /></span>
        <div>
          <h3 id={`n-terms-title-${field}`}>{title}</h3>
          {clauses.length > 0 && <span className="n-terms-count">{format.number(clauses.length)} {clauses.length === 1 ? "item" : "items"}</span>}
        </div>
      </div>
      {!disabled && <Button id={addId} size="sm" variant="tertiary" leadingIcon="plus"
        onClick={() => onEdit({ field, value: "", anchorId: addId })}>Add {item}</Button>}
    </div>
    {clauses.length ? <ul className="n-terms-clauses">{clauses.map(({ value, index }, order) => {
      const anchorId = `n-terms-action-${field}-${index}`;
      const clause = { field, value, index, anchorId };
      return <li key={index} className="n-terms-clause">
        <span className="n-terms-clause-point" aria-hidden="true" />
        <TermsText value={value} />
        {!disabled && <Menu align="end" trigger={<IconButton id={anchorId} label={`Actions for ${item} ${order + 1}`} icon="more-horizontal" size="sm" variant="ghost" />}
          items={[
            { id: "edit", label: `Edit ${item}`, icon: "pencil", onSelect: () => onEdit(clause) },
            { id: "remove", label: `Remove ${item}`, icon: "trash", destructive: true, onSelect: () => onRemove(clause) },
          ]} />}
      </li>;
    })}</ul> : <p className="n-terms-empty">No {plural} added yet.</p>}
  </section>;
}

function TermsEditor({ clause, original, disabled, onSave, onClose }: {
  clause: Clause;
  original: string;
  disabled: boolean;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(clause.value);
  const [error, setError] = useState("");
  const { field, index, anchorId } = clause;
  const { item, title, placeholder } = sections[field];
  const editing = index !== undefined;
  return <Modal open title={`${editing ? "Edit" : "Add"} ${item}`} description={title} size="sm"
    onOpenChange={(open) => { if (!open) onClose(); }}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      (document.getElementById(anchorId) ?? document.getElementById(`n-terms-add-${field}`))?.focus();
    }}
    onSubmit={() => {
      if (disabled) return;
      if (!draft.trim()) { setError("Enter text for this item."); return; }
      if (editing && !termRows(original).some((row) => row.index === index && row.value === clause.value)) {
        setError("This item changed. Close the editor and open it again.");
        return;
      }
      const next = editTermRows(original, draft, index);
      if (next.length > termsLimit) { setError("This section can hold up to 2,000 characters. Shorten the item and try again."); return; }
      onSave(next);
    }}
    footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={disabled}>{editing ? "Save changes" : `Add ${item}`}</Button>
    </>}>
    <TextArea label={title} rows={4} maxLength={termsLimit} placeholder={placeholder} value={draft} error={error || undefined}
      hint="Use a new line for each item." onValueChange={(value) => { setDraft(value); setError(""); }} disabled={disabled} />
  </Modal>;
}

function CustomTermEditor({ initial, disabled, onClose, onSave }: {
  initial: CustomTermDraft;
  disabled: boolean;
  onClose: () => void;
  onSave: (term: CustomTerm) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const limit = proposalTermsLimit(initial.content);
  const expandedEditor = isVariantAG();
  const titleError = isVariantAG() && isBankDetailsTitle(title) ? "Bank details are unavailable in this proposal." : undefined;
  const contentError = content.trim().length > limit ? termsLengthMessage(limit) : undefined;
  const canSave = !disabled && title.trim() && content.trim() && !titleError && !contentError;
  const editing = Boolean(initial.id);
  const item = initial.sectionId ? initial.title.toLowerCase() : "custom term";
  return <Modal open size="sm" title={`${editing ? "Edit" : "Add"} ${item}`}
    onOpenChange={(open) => { if (!open) onClose(); }}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      const anchor = initial.sectionId ? `proposal-content-edit-${initial.sectionId}` : `q-term-${initial.id}`;
      (document.getElementById(anchor) ?? document.getElementById("q-add-custom-term"))?.focus();
    }}
    onSubmit={() => {
      if (!canSave) return;
      onSave({ id: initial.id || uid(), title: title.trim(), content: content.trim() });
    }}
    footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit" disabled={!canSave}>
        {editing ? "Save changes" : initial.sectionId ? "Add to proposal" : "Add term"}
      </Button>
    </>}>
    <div className="n-terms-form">
      {!initial.sectionId && <TextField label="Title" required value={title} onValueChange={setTitle} maxLength={80}
        placeholder="e.g. Travel documents" error={titleError} />}
      <TextArea label={initial.sectionId ? initial.title : "Term text"} required rows={expandedEditor ? 6 : 4} value={content}
        onValueChange={setContent} maxLength={expandedEditor ? undefined : limit}
        hint={expandedEditor ? "Use blank lines to separate paragraphs." : undefined} error={contentError}
        autoFocus={Boolean(initial.sectionId)} />
    </div>
  </Modal>;
}

export function NTerms({ p, disabled, onPatch, proposalContent }: {
  p: OperationalProposal;
  disabled: boolean;
  onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
  proposalContent?: boolean;
}) {
  const q = isVariantQ();
  const [editor, setEditor] = useState<Clause>();
  const [remove, setRemove] = useState<Clause>();
  const [customEditor, setCustomEditor] = useState<CustomTermDraft>();
  const [removeCustom, setRemoveCustom] = useState<CustomTermDraft>();
  const [importing, setImporting] = useState(false);
  const removeFocus = useRef("");
  const importButton = useRef<HTMLButtonElement>(null);
  const customTerms = p.customTerms ?? [];
  const standardSections = proposalContent ? standardContent.map((section) => ({
    ...section, term: customTerms.find(({ title }) => title.trim().toLowerCase() === section.title.toLowerCase()),
  })) : [];
  const additionalTerms = visibleCustomTerms(customTerms)?.filter(({ id }) => !standardSections.some(({ term }) => term?.id === id)) ?? [];

  const save = (patch: TermsValues & Pick<Partial<OperationalProposal>, "customTerms">, event: string) => {
    onPatch(patch, event);
    toast({ title: event, tone: "success" });
  };
  const closeImport = () => {
    setImporting(false);
    window.requestAnimationFrame(() => importButton.current?.focus());
  };
  const textFor = (field: TermsField) => q && field === "terms" ? withoutLegacyQScheduleCopy(p.terms) : p[field] ?? "";
  const category = (field: TermsField) => <TermsCategory field={field} title={proposalContent ? contentTitles[field] : undefined}
    text={textFor(field)} disabled={disabled} onEdit={setEditor}
    onRemove={(clause) => { removeFocus.current = clause.anchorId; setRemove(clause); }} />;
  const saveEditor = (value: string) => {
    if (!editor) return;
    const verb = editor.index === undefined ? "Added" : "Updated";
    save({ [editor.field]: value }, `${verb} ${sections[editor.field].item}`);
    setEditor(undefined);
  };

  if (importing) return <TermsImport saved={p} disabled={disabled} onClose={closeImport} onSave={(patch) => {
    save(patch, "Imported inclusions and terms");
    closeImport();
  }} />;

  const title = proposalContent ? "Proposal content" : "Inclusions & terms";
  const addCustomTerm = !disabled && <Button id="q-add-custom-term" size="sm" variant="primary" leadingIcon="plus"
    onClick={() => setCustomEditor({ id: "", title: "", content: "" })}>Add custom term</Button>;

  return <section className="n-terms" aria-label={q ? title : undefined} aria-labelledby={q ? undefined : "n-terms-heading"}>
    {q ? !proposalContent && addCustomTerm && <div className="q-terms-actions">{addCustomTerm}</div>
      : <header className="n-terms-header">
      <div>
        <h2 id="n-terms-heading">{title}</h2>
        <p>Customers see these details before they book.</p>
      </div>
      {!disabled && <Button ref={importButton} size="sm" variant="primary" leadingIcon="import" onClick={() => setImporting(true)}>Import</Button>}
    </header>}
    {proposalContent ? <Panel title="Proposal content" padding="none" actions={addCustomTerm}>
      <div className="n-proposal-content-list">
        {category("inclusions")}{category("exclusions")}{category("terms")}
        {standardSections.map(({ id, title: sectionTitle, icon, empty, term }) => {
          const anchor = `proposal-content-edit-${id}`;
          const label = sectionTitle.toLowerCase();
          return <section className="n-terms-category q-custom-term" key={id} aria-labelledby={`proposal-content-title-${id}`}>
            <div className="n-terms-category-head">
              <div className="n-terms-category-title">
                <span className="n-terms-marker" aria-hidden="true"><Icon name={icon} size="md" /></span>
                <h3 id={`proposal-content-title-${id}`}>{sectionTitle}</h3>
              </div>
              {!disabled && (term
                ? <Menu align="end" trigger={<IconButton id={anchor} label={`Actions for ${label}`} icon="more-horizontal" size="sm" variant="ghost" />}
                  items={[
                    { id: "edit", label: `Edit ${label}`, icon: "pencil", onSelect: () => setCustomEditor({ ...term, sectionId: id }) },
                    { id: "remove", label: `Remove ${label}`, icon: "trash", destructive: true, onSelect: () => {
                      removeFocus.current = anchor;
                      setRemoveCustom({ ...term, sectionId: id });
                    } },
                  ]} />
                : <Button id={anchor} size="sm" variant="tertiary" leadingIcon="plus"
                    onClick={() => setCustomEditor({ id: "", title: sectionTitle, content: "", sectionId: id })}>Add {label}</Button>)}
            </div>
            {term ? <TermsText value={term.content} /> : <p className="n-terms-empty">{empty}</p>}
          </section>;
        })}
        {category("paymentTerms")}
      </div>
    </Panel> : <>
      <Panel padding="none" aria-label="Trip coverage">
        <div className="n-terms-coverage">{category("inclusions")}{category("exclusions")}</div>
      </Panel>
      {q ? <Panel padding="none" aria-label="Booking and payment conditions">
        <div className="n-terms-coverage">{category("terms")}{category("paymentTerms")}</div>
      </Panel> : <Panel padding="none" aria-label="Booking conditions">{category("terms")}</Panel>}
    </>}
    {q && additionalTerms.length > 0 && <Panel padding="none" aria-label="Custom terms">
      {additionalTerms.map((term) => <section className="n-terms-category q-custom-term" key={term.id} aria-labelledby={`q-term-title-${term.id}`}>
        <div className="n-terms-category-head">
          <div className="n-terms-category-title">
            <span className="n-terms-marker" aria-hidden="true"><Icon name="file-text" size="md" /></span>
            <h3 id={`q-term-title-${term.id}`}>{term.title}</h3>
          </div>
          {!disabled && <Menu align="end" trigger={<IconButton id={`q-term-${term.id}`} icon="more-horizontal" size="sm" variant="ghost" label={`Actions for ${term.title}`} />}
            items={[
              { id: "edit", label: "Edit custom term", icon: "pencil", onSelect: () => setCustomEditor(term) },
              { id: "remove", label: "Remove custom term", icon: "trash", destructive: true, onSelect: () => {
                removeFocus.current = `q-term-${term.id}`;
                setRemoveCustom(term);
              } },
            ]} />}
        </div>
        <TermsText value={term.content} />
      </section>)}
    </Panel>}
    {customEditor && <CustomTermEditor initial={customEditor} disabled={disabled} onClose={() => setCustomEditor(undefined)}
      onSave={(term) => {
        const editing = Boolean(customEditor.id);
        const item = customEditor.sectionId ? term.title.toLowerCase() : "custom term";
        save({ customTerms: editing ? customTerms.map((item) => item.id === term.id ? term : item) : [...customTerms, term] },
          `${editing ? "Updated" : "Added"} ${item}`);
        setCustomEditor(undefined);
      }} />}
    {editor && (q ? <TermsTemplateEditor field={editor.field} index={editor.index} initial={editor.value} anchorId={editor.anchorId}
      title={proposalContent ? contentTitles[editor.field] : sections[editor.field].title}
      item={sections[editor.field].item} original={textFor(editor.field)} disabled={disabled}
      placeholder={editor.field === "terms" ? "e.g. Let us know if traveller details change after confirmation." : sections[editor.field].placeholder}
      onClose={() => setEditor(undefined)} onSave={saveEditor} />
      : <TermsEditor clause={editor} original={textFor(editor.field)} disabled={disabled} onClose={() => setEditor(undefined)} onSave={saveEditor} />)}
    <ConfirmDialog open={remove !== undefined || removeCustom !== undefined}
      title={removeCustom ? `Remove ${removeCustom.sectionId ? removeCustom.title.toLowerCase() : "custom term"}?`
        : remove ? `Remove ${sections[remove.field].item}?` : "Remove item?"}
      description="This item will be removed from the working proposal." confirmLabel="Remove item" cancelLabel="Keep item"
      onOpenChange={(open) => { if (!open) { setRemove(undefined); setRemoveCustom(undefined); } }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById(removeFocus.current)?.focus({ preventScroll: true });
      }}
      onConfirm={() => {
        if (disabled) return;
        if (removeCustom) {
          removeFocus.current = removeCustom.sectionId ? `proposal-content-edit-${removeCustom.sectionId}` : "q-add-custom-term";
          const item = removeCustom.sectionId ? removeCustom.title.toLowerCase() : "custom term";
          save({ customTerms: customTerms.filter(({ id }) => id !== removeCustom.id) }, `Removed ${item}`);
          return;
        }
        if (!remove) return;
        const { field, index, value } = remove;
        const original = textFor(field);
        removeFocus.current = `n-terms-add-${field}`;
        if (!termRows(original).some((row) => row.index === index && row.value === value)) return;
        save({ [field]: editTermRows(original, "", index) }, `Removed ${sections[field].item}`);
      }} />
  </section>;
}
