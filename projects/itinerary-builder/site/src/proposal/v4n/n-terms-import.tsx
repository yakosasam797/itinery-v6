import { useLayoutEffect, useRef, useState } from "react";
import { Button, FileDropzone, FormFooter, Panel, SegmentedControl, SelectField, Steps, TextArea } from "@paryatech/ui";
import { mergeTerms, readTermsFile, termsFields, termsFileLimit, termsImport, termsLimit, type ImportDestination, type ImportLines, type TermsValues } from "./n-terms-model";

const destinations = [
  { value: "inclusions", label: "What's included" },
  { value: "exclusions", label: "What's not included" },
  { value: "terms", label: "Booking terms" },
  { value: "headings", label: "Use section headings" },
];
const sources = [{ value: "paste", label: "Paste text" }, { value: "file", label: "Text file" }];

export function TermsImport({ saved, disabled, onClose, onSave }: {
  saved: TermsValues;
  disabled: boolean;
  onClose: () => void;
  onSave: (patch: TermsValues) => void;
}) {
  const [source, setSource] = useState("paste");
  const [destination, setDestination] = useState<ImportDestination>("inclusions");
  const [pasted, setPasted] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileText, setFileText] = useState("");
  const [fileError, setFileError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<ImportLines>();
  const attempt = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const reviewing = review !== undefined;
  useLayoutEffect(() => { heading.current?.focus(); }, [reviewing]);

  const clearFile = () => {
    attempt.current += 1;
    setLoading(false);
    setFile(null);
    setFileText("");
    setFileError("");
    setError("");
  };

  const readFile = async (nextFile: File) => {
    clearFile();
    const readId = attempt.current;
    setLoading(true);
    const { content, error } = await readTermsFile(nextFile);
    if (readId !== attempt.current) return;
    setLoading(false);
    if (error) { setFileError(error); return; }
    setFile(nextFile);
    setFileText(content ?? "");
  };

  const prepare = () => {
    const result = termsImport(source === "file" ? fileText : pasted, destination);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError("");
    setReview(result.entries);
  };
  const { additions, patch } = mergeTerms(review ?? {}, saved);
  const oversized = termsFields.find((field) => (patch[field]?.length ?? 0) > termsLimit);
  const count = termsFields.reduce((total, field) => total + (additions[field]?.length ?? 0), 0);
  const reviewIssue = oversized ? `${destinations.find(({ value }) => value === oversized)?.label} would exceed 2,000 characters. Shorten the source or import to a different section.`
    : count === 0 ? "The proposal already contains these items." : "";

  return <section className="n-terms-import" aria-labelledby="n-terms-import-heading">
    <header className="n-terms-header">
      <div>
        <Button variant="tertiary" size="sm" leadingIcon="arrow-left" onClick={onClose}>Back to inclusions &amp; terms</Button>
        <h2 id="n-terms-import-heading" tabIndex={-1} ref={heading}>Import inclusions &amp; terms</h2>
      </div>
    </header>
    <div className="n-terms-import-layout">
      <Steps aria-label="Import progress" steps={[{ title: "Choose content" }, { title: "Review and import" }]} currentStep={reviewing ? 1 : 0} />
      {!reviewing ? <Panel title="Source and destination">
      <form className="n-terms-form" onSubmit={(event) => { event.preventDefault(); if (!disabled && !loading) prepare(); }}>
        <SegmentedControl value={source} options={sources} onValueChange={(value) => { setSource(value); setError(""); }} aria-label="Import source" />
        <SelectField label="Add to" value={destination} options={destinations} onValueChange={(value) => { setDestination(value as ImportDestination); setError(""); }} disabled={disabled} />
        {destination === "headings" && <p className="n-terms-muted">Start each group with Inclusions, Exclusions or Booking terms, then enter one item per line.</p>}
        {source === "paste" ? <TextArea label="Text to import" hint="Use one item per line." rows={6} value={pasted} maxLength={termsFileLimit}
          onValueChange={(value) => { setPasted(value); setError(""); }} disabled={disabled} error={error || undefined} />
          : <div className="n-terms-form">
            <FileDropzone label="Choose a terms file" accept=".txt,.md,.markdown" hint="TXT or Markdown, up to 24 KB" file={file} onFile={(value) => void readFile(value)}
              onClear={clearFile} disabled={disabled || loading} readyText="Text ready" />
            {loading && <p role="status" className="n-terms-muted">Reading file…</p>}
            {(fileError || error) && <p className="n-terms-error" role="alert">{fileError || error}</p>}
          </div>}
        <FormFooter sticky={false} className="n-terms-footer">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={disabled || loading}>Review import</Button>
        </FormFooter>
      </form>
    </Panel> : <Panel title="Items to add">
      <div className="n-terms-form">
        <p className="n-terms-muted">These items will be appended to the proposal. Existing wording stays in place.</p>
        {termsFields.map((field) => additions[field]?.length ? <div className="n-terms-import-group" key={field}>
          <h3>{destinations.find(({ value }) => value === field)?.label}</h3>
          <ul>{additions[field].map((item) => <li key={item}>{item}</li>)}</ul>
        </div> : null)}
        {reviewIssue && <p className="n-terms-error" role="alert">{reviewIssue}</p>}
        <FormFooter sticky={false} className="n-terms-footer">
          <Button variant="secondary" onClick={() => setReview(undefined)}>Back to source</Button>
          <Button variant="primary" leadingIcon="import" disabled={disabled || Boolean(reviewIssue)} onClick={() => onSave(patch)}>
            Import {count === 1 ? "1 item" : `${count} items`}
          </Button>
        </FormFooter>
      </div>
      </Panel>}
    </div>
  </section>;
}
