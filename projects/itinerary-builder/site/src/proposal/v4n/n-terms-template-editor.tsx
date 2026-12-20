import { useRef, useState } from "react";
import { Button, Checkbox, Combobox, Menu, Modal, SegmentedControl, TextArea, TextField } from "@paryatech/ui";
import { isVariantAG, isVariantR } from "../variant";
import { editTermRows, mergeTerms, proposalTermsLimit, readTermsFile, scopedTermsImport, termRows, termsLengthMessage, type TermsField } from "./n-terms-model";
import { saveTermTemplate, templateNameLimit, termTemplates } from "./n-terms-templates";

const entryModes = [
  { value: "write", label: "Write" },
  { value: "template", label: "Use template" },
  { value: "import", label: "Import" },
];

export function TermsTemplateEditor({ field, title, item, placeholder, initial, index, anchorId, original, disabled, onSave, onClose }: {
  field: TermsField;
  title: string;
  item: string;
  placeholder: string;
  initial: string;
  index?: number;
  anchorId: string;
  original: string;
  disabled: boolean;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const editing = index !== undefined;
  const simpleAdd = isVariantR() && !editing;
  const expandedEditor = isVariantAG();
  const limit = proposalTermsLimit(original);
  const [mode, setMode] = useState("write");
  const [draft, setDraft] = useState(initial);
  const [templates] = useState(() => termTemplates(field));
  const [selected, setSelected] = useState("");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [error, setError] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [fileStatus, setFileStatus] = useState("");
  const [reading, setReading] = useState(false);
  const draftInput = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const templateInput = useRef<HTMLInputElement>(null);

  const updateDraft = (value: string) => {
    setDraft(value);
    setError("");
  };
  const insertTemplate = (id: string) => {
    const template = templates.find((entry) => entry.id === id);
    if (!template) return;
    updateDraft(editTermRows(draft, template.content));
    setSelected("");
  };

  const upload = async (file: File) => {
    setFileStatus("");
    setError("");
    if (!/\.(txt|md|markdown)$/i.test(file.name)) {
      setError("Choose a TXT or Markdown file.");
      return;
    }
    setReading(true);
    const result = await readTermsFile(file);
    setReading(false);
    if (result.error) { setError(result.error); return; }
    const imported = scopedTermsImport(result.content ?? "", field);
    if (imported.error) { setError(imported.error); return; }
    if (!imported.entries?.length) { setError("The file contains no items to add."); return; }
    const importedText = imported.entries.join("\n");
    setDraft((current) => editTermRows(current, importedText));
    setFileStatus(`${file.name} added to the draft.`);
    draftInput.current?.focus();
  };

  const submit = () => {
    if (disabled || reading) return;
    const fail = (message: string) => {
      setError(message);
      draftInput.current?.focus();
    };
    const input = editing ? { entries: termRows(draft).map(({ value }) => value.trim()) } : scopedTermsImport(draft, field);
    if (input.error) { fail(input.error); return; }
    const entries = input.entries ?? [];
    if (!entries.length) { fail("Enter text for this item."); return; }
    if (editing && !termRows(original).some((row) => row.index === index && row.value === initial)) {
      fail("This item changed. Close the editor and open it again.");
      return;
    }
    const content = entries.join("\n");
    const next = editing ? editTermRows(original, content, index)
      : mergeTerms({ [field]: entries }, { [field]: original }, [field]).patch[field];
    if (next === undefined) { fail("The proposal already contains these items."); return; }
    if (next.length > limit) { fail(termsLengthMessage(limit)); return; }
    if (saveTemplate) {
      const issue = saveTermTemplate(field, templateName, content);
      if (issue) {
        setTemplateError(issue);
        templateInput.current?.focus();
        return;
      }
    }
    onSave(next);
  };

  const fileAction = (label: string) => <div className="q-terms-file">
    <Button variant="secondary" size="sm" leadingIcon="upload" disabled={disabled || reading}
      onClick={() => fileInput.current?.click()}>{label}</Button>
    <input type="file" hidden ref={fileInput} aria-label="Terms file" accept=".txt,.md,.markdown" onChange={(event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void upload(file);
    }} />
    <span className="n-terms-muted" role="status">{reading ? "Reading file…" : fileStatus || "TXT or Markdown, up to 24 KB"}</span>
  </div>;

  const reusable = <Checkbox label="Save as a reusable template" checked={saveTemplate} disabled={disabled} onCheckedChange={setSaveTemplate} />;

  return <Modal open title={`${editing ? "Edit" : "Add"} ${item}`} description={title} size="sm"
    onOpenChange={(open) => { if (!open) onClose(); }} onSubmit={submit}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      (document.getElementById(anchorId) ?? document.getElementById(`n-terms-add-${field}`))?.focus();
    }}
    footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={disabled || reading}>{editing ? "Save changes" : `Add ${item}`}</Button>
    </>}>
    <div className="n-terms-form">
      {!editing && !simpleAdd && <SegmentedControl aria-label="Add items using" options={entryModes} value={mode} disabled={disabled || reading}
        onValueChange={(value) => { setMode(value); setError(""); }} />}
      {mode === "template" && <div className="q-terms-template-picker">
        <Combobox label="Template" placeholder="Choose a template" value={selected} onValueChange={setSelected} disabled={disabled}
          options={templates.map(({ id, name, description }) => ({ value: id, label: name, description }))} />
        <Button variant="secondary" disabled={disabled || !selected} onClick={() => {
          insertTemplate(selected);
          draftInput.current?.focus();
        }}>Insert template</Button>
      </div>}
      {!simpleAdd && mode === "import" && fileAction("Choose text file")}
      <TextArea ref={draftInput} label={editing ? "Item text" : mode === "import" ? "Text to import" : "Items to add"}
        rows={expandedEditor ? 6 : 4} maxLength={expandedEditor ? undefined : limit}
        placeholder={placeholder} value={draft} error={error || undefined} onValueChange={updateDraft} disabled={disabled}
        hint={field === "paymentTerms" ? "Use one line per item. Set amounts and due dates in Costing."
          : mode === "import" ? "Paste text or review the text from your file. Use one item per line." : "Use one line per item."} />
      {simpleAdd && fileAction("Import")}
      {simpleAdd && templates.length ? <div className="r-terms-reuse">
        {reusable}
        <Menu aria-label="Section templates" trigger={<Button size="sm" variant="tertiary" trailingIcon="chevron-down" disabled={disabled || reading}>
          Templates
        </Button>} items={templates.map(({ id, name }) => ({ id, label: name, onSelect: () => insertTemplate(id) }))} />
      </div> : reusable}
      {saveTemplate && <TextField ref={templateInput} label="Template name" value={templateName} maxLength={templateNameLimit}
        disabled={disabled} error={templateError || undefined} hint="Saved in this browser for future proposals."
        onValueChange={(value) => { setTemplateName(value); setTemplateError(""); }} />}
    </div>
  </Modal>;
}
