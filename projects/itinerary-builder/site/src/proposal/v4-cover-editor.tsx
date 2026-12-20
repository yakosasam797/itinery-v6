import { useRef, useState, type ReactNode, type ReactElement } from "react";
import { Button, FileDropzone, IconButton, PageHeader, Popover, TextArea, TextField } from "@paryatech/ui";
import type { CustomerPreviewLayout } from "./customer-preview-layouts";
import { centerFocus, coverSlots, highlightRange, objectPosition, type CoverDraft, type CoverField, type CoverPhoto } from "./customer/cover-content";
import { storeMediaAsset } from "./media-inventory";
import { isVariantJ } from "./variant";
import "./v4-cover-editor.css";

export type CoverChoice = { src: string; alt: string; label: string };
interface CoverEditorProps {
  value: CoverDraft;
  layout: CustomerPreviewLayout;
  choices: CoverChoice[];
  onEdit: (patch: Partial<CoverDraft>, field: CoverField) => void;
  onReset: () => void;
  disabled: boolean;
  onBack?: () => void;
  status: string;
  preview?: ReactNode;
}

function PhotoGrid({ choices, onChoose, limit }: { choices: CoverChoice[]; onChoose: (value: CoverChoice) => void; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = all || !limit ? choices : choices.slice(0, limit);
  return <>
    {shown.length ? <div className="v4-cover-photo-grid">
      {shown.map((choice) => <button type="button" key={choice.src} onClick={() => onChoose(choice)} aria-label={"Choose " + choice.label}>
        <img src={choice.src} alt="" loading="lazy" /><span>{choice.label}</span>
      </button>)}
    </div> : <p className="v4-cover-help">Add photos to your itinerary to choose them here.</p>}
    {limit && !all && choices.length > limit ? <Button variant="tertiary" size="sm" onClick={() => setAll(true)}>Show all ({choices.length})</Button> : null}
  </>;
}

async function readCoverPhoto(file: File) {
  const image = await createImageBitmap(file);
  try {
    const short = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the photo.");
    const render = (maxEdge: number, quality: number) => {
      const ratio = Math.min(1, maxEdge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", quality);
    };
    const large = render(2100, .84);
    const medium = large.length <= 700_000 ? large : render(1600, .78);
    return { src: medium.length <= 700_000 ? medium : render(1000, .7), short, filename: file.name };
  } finally { image.close(); }
}

function CoverFocalPoint({ photo, index, disabled, onChange }: {
  photo: CoverPhoto; index: number; disabled: boolean; onChange: (focus: CoverPhoto["focus"]) => void;
}) {
  const preview = useRef<HTMLImageElement>(null);
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  return <button type="button" className="v4-cover-focus" disabled={disabled} aria-label={"Set focal point for photo " + (index + 1)}
    onClick={(event) => {
      if (event.detail === 0) { onChange(centerFocus); return; }
      const image = preview.current;
      if (!image?.naturalWidth || !image.naturalHeight) return;
      const box = image.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      onChange({
        x: clamp((event.clientX - box.left + (width - box.width) * photo.focus.x) / width),
        y: clamp((event.clientY - box.top + (height - box.height) * photo.focus.y) / height),
      });
    }}
    onKeyDown={(event) => {
      const move = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[event.key];
      if (!move) return;
      event.preventDefault();
      onChange({ x: clamp(photo.focus.x + move[0]), y: clamp(photo.focus.y + move[1]) });
    }}>
    <span className="v4-cover-focus-image">
      <img src={photo.src} alt={photo.alt} ref={preview} style={{ objectPosition: objectPosition(photo.focus) }} />
      <span className="v4-cover-dot" style={{ left: photo.focus.x * 100 + "%", top: photo.focus.y * 100 + "%" }} />
    </span>
  </button>;
}

export function CoverEditor({ value, layout, choices, onEdit, onReset, disabled, onBack, status, preview }: CoverEditorProps) {
  const [picker, setPicker] = useState<number | null>(null);
  const [reset, setReset] = useState(false);
  const [upload, setUpload] = useState<Awaited<ReturnType<typeof readCoverPhoto>>>();
  const [alt, setAlt] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [loading, setLoading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const slotCount = coverSlots[layout];
  const noCover = isVariantJ() && !value.photos.slice(0, slotCount).some(Boolean);
  const firstEmpty = value.photos.length < slotCount ? value.photos.length : 0;
  const titleError = !value.title.trim() ? "Add a title." : undefined;
  const highlightError = value.highlight?.trim() && !highlightRange(value.title, value.highlight) ? "Use words from the title." : undefined;
  const fieldStatus = (field: CoverField) => value.edited.includes(field) ? "Edited" : "Suggested";

  function choose(index: number, photo: CoverPhoto) {
    const photos = [...value.photos];
    photos[index] = photo;
    onEdit({ photos }, "photos");
    setPicker(null);
  }

  function focus(index: number, next: CoverPhoto["focus"]) {
    const photo = value.photos[index];
    choose(index, { ...photo, focus: next });
  }

  function desktopPicker(index: number, trigger: ReactElement, id = index) {
    return <Popover open={picker === id} onOpenChange={(open) => setPicker(open ? id : null)}
      width="md" aria-label="Choose from trip photos" className="v4-cover-picker" trigger={trigger}>
      <PhotoGrid choices={choices} limit={24} onChoose={(photo) => choose(index, { src: photo.src, alt: photo.alt, focus: centerFocus })} />
    </Popover>;
  }

  async function pickFile(file: File) {
    setUpload(undefined);
    setUploadError("");
    setAlt("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setUploadError("Use a JPG, PNG or WebP under 10 MB.");
      return;
    }
    setLoading(true);
    try { setUpload(await readCoverPhoto(file)); }
    catch { setUploadError("This photo could not be read. Try another file."); }
    finally { setLoading(false); }
  }

  if (onBack && picker !== null) return <div className="v4-cover-page">
    <div className="v4-cover-page-header"><IconButton label="Back to cover" icon="arrow-left" variant="ghost"
      onClick={() => { setPicker(null); requestAnimationFrame(() => chooseButton.current?.focus()); }} />
      <PageHeader title="Trip photos" /></div>
    <PhotoGrid choices={choices} onChoose={(photo) => {
      choose(picker, { src: photo.src, alt: photo.alt, focus: centerFocus });
      requestAnimationFrame(() => chooseButton.current?.focus());
    }} />
  </div>;

  const choosePhotos = <Button ref={chooseButton} size={onBack ? "md" : "sm"} variant="secondary" disabled={disabled}
    onClick={onBack ? () => setPicker(firstEmpty) : undefined}>Choose from trip photos</Button>;

  return <div className={onBack ? "v4-cover-page" : undefined}>
    {onBack && <>
      <div className="v4-cover-page-header">
        <IconButton label="Back to Preview" icon="arrow-left" variant="ghost" onClick={onBack} />
        <PageHeader title="Edit cover" />
        <span className="v4-cover-help" role="status">{status}</span>
      </div>
      <div className="v4-cover-live" inert>{preview}</div>
    </>}
    <div className="v4-cover-fields">
      <TextField label="Title" value={value.title} maxLength={60} disabled={disabled} required error={titleError}
        onChange={(event) => onEdit({ title: event.target.value }, "title")}
        hint={[fieldStatus("title"), value.title.length >= 48 && value.title.length + "/60",
          value.title.length > 48 && ["journey-bali", "journey-rajasthan"].includes(layout) && "Long titles wrap to 3 lines on phones. Try 48 characters or fewer."].filter(Boolean).join(" · ")} />
      {layout !== "journey-bali" && <TextField label="Highlight words" optional value={value.highlight ?? ""} maxLength={30}
        disabled={disabled} error={highlightError || undefined} hint={value.highlight?.trim()
          ? fieldStatus("highlight") + " · Shown in your accent colour."
          : "Choose words from your title to show in your accent colour."}
        onChange={(event) => onEdit({ highlight: event.target.value }, "highlight")} />}
      <TextArea label="Short intro" optional rows={5} value={value.intro} maxLength={220} disabled={disabled}
        onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
        onChange={(event) => onEdit({ intro: event.target.value.replace(/[\r\n]+/g, " ") }, "intro")}
        hint={fieldStatus("intro") + " · " + value.intro.length + "/220"} />
      {layout !== "trip-guide" && <TextField label="Place line" optional value={value.place ?? ""} maxLength={40} disabled={disabled}
        onChange={(event) => onEdit({ place: event.target.value }, "place")} hint={fieldStatus("place")} />}
      <div className="v4-cover-photo-block">
        <strong>Cover photos · {slotCount} for this template</strong>
        {/* V4 · J: with no cover photo yet, the slot is the DS upload empty state, not a grey placeholder square. */}
        {noCover ? <FileDropzone className="v4-cover-drop" accept="image/jpeg,image/png,image/webp" label="Upload cover photo"
          hint="The first thing customers see" disabled={disabled || loading}
          onFile={(file) => void pickFile(file)} />
        : <div className="v4-cover-slots" data-layout={layout} data-count={slotCount}>
          {Array.from({ length: slotCount }, (_, index) => {
            const photo = value.photos[index];
            const replace = <IconButton size="xs" variant="outline" icon="image" label={"Replace photo " + (index + 1)}
              disabled={disabled} onClick={onBack ? () => setPicker(index) : undefined} />;
            return <div className="v4-cover-slot" key={index}>
              {photo ? <CoverFocalPoint photo={photo} index={index} disabled={disabled} onChange={(point) => focus(index, point)} /> : <span className="v4-cover-empty">Photo {index + 1}</span>}
              <div className="v4-cover-slot-actions">
                {onBack ? replace : desktopPicker(index, replace)}
                {photo && <IconButton size="xs" variant="outline" icon="x" label={"Remove photo " + (index + 1)} disabled={disabled}
                  onClick={() => onEdit({ photos: value.photos.filter((_, position) => position !== index) }, "photos")} />}
              </div>
            </div>;
          })}
        </div>}
        {!noCover && <p className="v4-cover-help">Click a photo to set what stays in view.</p>}
        {value.photos.length > slotCount && value.edited.includes("photos") &&
          <p className="v4-cover-help">{value.photos.length - slotCount} more {value.photos.length - slotCount === 1 ? "photo" : "photos"} saved for other templates.</p>}
        <div className="v4-cover-actions">
          {onBack ? choosePhotos : desktopPicker(firstEmpty, choosePhotos, -1)}
          {!noCover && <Button variant="tertiary" size={onBack ? "md" : "sm"} disabled={disabled || loading} onClick={() => fileInput.current?.click()}>Upload</Button>}
        </div>
        <input type="file" hidden aria-label="Upload cover photo" accept="image/jpeg,image/png,image/webp" ref={fileInput}
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void pickFile(file); event.target.value = ""; }} />
        {uploadError && <p className="v4-cover-error" role="alert">{uploadError}</p>}
        {upload && <div className="v4-cover-upload">
          <img src={upload.src} alt="" />
          {upload.short < 1200 && <p className="v4-cover-help">This photo is small ({upload.short} px). It may look soft on large screens.</p>}
          <TextField label="Photo description" hint="Describe the photo for people using screen readers." required maxLength={120}
            value={alt} onChange={(event) => setAlt(event.target.value)} />
          <div className="v4-cover-actions">
            <Button size="sm" variant="secondary" disabled={disabled || !alt.trim()} onClick={() => {
              storeMediaAsset(upload.filename, "image", upload.src, upload.src.startsWith("data:image/webp") ? "image/webp" : "image/png");
              choose(firstEmpty, { src: upload.src, alt: alt.trim(), focus: centerFocus });
              setUpload(undefined);
            }}>Add photo</Button>
            <Button size="sm" variant="tertiary" onClick={() => setUpload(undefined)}>Cancel</Button>
          </div>
        </div>}
      </div>
      <div className="v4-cover-reset">
        <p className="v4-cover-help">{value.edited.length ? "Edited" : "Suggested from your itinerary."}</p>
        <Popover open={reset} onOpenChange={setReset} width="sm" aria-label="Reset cover"
          trigger={<Button size="sm" variant="tertiary" disabled={disabled || !value.edited.length}>Reset to suggested</Button>}>
          <p>Replace your cover text and photos with suggestions?</p>
          <div className="v4-cover-actions">
            <Button size="sm" variant="secondary" onClick={() => setReset(false)}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={() => { setReset(false); setUpload(undefined); onReset(); }}>Reset cover</Button>
          </div>
        </Popover>
      </div>
    </div>
  </div>;
}
