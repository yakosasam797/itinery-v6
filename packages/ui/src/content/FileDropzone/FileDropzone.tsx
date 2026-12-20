import { useId, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { Button, IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export interface FileDropzoneFile {
  name: string;
  /** Bytes. */
  size: number;
}

export interface FileDropzoneProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onDrop"> {
  /** Native accept list, e.g. ".xlsx,.xls,.csv". Dropped files outside it are rejected with a message. */
  accept?: string;
  /** The chosen file (controlled). `null`/omitted shows the empty drop target. */
  file?: FileDropzoneFile | null;
  onFile: (file: File) => void;
  /** Shows a remove button in the selected state. */
  onClear?: () => void;
  /** Accepted types and limits, e.g. "XLSX or CSV · maximum 10 MB". */
  hint?: string;
  /** Status line under the file name when a file is chosen. Default "Ready to import". */
  readyText?: string;
  /** Accessible name of the file input. Default "Choose file". */
  label?: string;
  disabled?: boolean;
}

function matchesAccept(file: File, accept: string | undefined): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)
    .some((token) => {
      if (token.startsWith(".")) return name.endsWith(token);
      if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
      return type === token;
    });
}

/** Dashed drop target for one file with Browse, then a "Ready to import" state with Replace/remove. */
export function FileDropzone({
  accept,
  file,
  onFile,
  onClear,
  hint,
  readyText = "Ready to import",
  label = "Choose file",
  disabled = false,
  className,
  ...rest
}: FileDropzoneProps) {
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const take = (candidate: File | undefined) => {
    if (!candidate) return;
    if (!matchesAccept(candidate, accept)) {
      setError(`${candidate.name} is not a supported file type.`);
      return;
    }
    setError(null);
    onFile(candidate);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    take(event.target.files?.[0]);
    event.target.value = ""; // allow choosing the same file again
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.preventDefault();
    setDragging(true);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.preventDefault();
    setDragging(false);
    take(event.dataTransfer.files?.[0]);
  };

  const browse = () => inputRef.current?.click();
  const selected = file != null;

  return (
    <div className={cx("pt-file-dropzone", className)} {...rest}>
      <div
        className="pt-file-dropzone__target"
        data-state={selected ? "selected" : dragging ? "dragging" : "empty"}
        data-disabled={disabled || undefined}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="pt-file-dropzone__icon" aria-hidden="true">
          <Icon name={selected ? "file-check" : "upload"} size="lg" />
        </span>
        <span className="pt-file-dropzone__copy">
          {selected ? (
            <>
              <strong className="pt-file-dropzone__name" title={file.name}>
                {file.name}
              </strong>
              <span className="pt-file-dropzone__meta">
                {readyText} · {formatters().fileSize(file.size)}
              </span>
            </>
          ) : (
            <>
              <strong className="pt-file-dropzone__prompt">
                Drop file or{" "}
                <label htmlFor={inputId} className="pt-file-dropzone__browse-link">
                  Browse
                </label>
              </strong>
              {hint && <span className="pt-file-dropzone__meta">{hint}</span>}
            </>
          )}
        </span>
        {selected && (
          <span className="pt-file-dropzone__actions">
            <Button variant="secondary" size="xs" onClick={browse} disabled={disabled}>
              Replace
            </Button>
            {onClear && (
              <IconButton icon="x" label={`Remove ${file.name}`} variant="ghost" size="xs" onClick={onClear} disabled={disabled} />
            )}
          </span>
        )}
        <input
          ref={inputRef}
          id={inputId}
          className="pt-file-dropzone__input"
          type="file"
          accept={accept}
          disabled={disabled}
          aria-label={label}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          tabIndex={selected ? -1 : undefined}
          onChange={onChange}
        />
      </div>
      {error && (
        <p className="pt-file-dropzone__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
