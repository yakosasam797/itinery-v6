import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { createFormatters } from "@paryatech/format";
import { Button, IconButton, Avatar } from "../../primitives";
import { Panel } from "../../content/Panel/Panel";
import { TextArea } from "../../forms";
import { cx } from "../../utils/cx";
import { useReturnFocus } from "../../overlays/shared/focus";
import { useShell } from "../shared/types";

export interface Note {
  id: string;
  author: string;
  /** Civil date or offset-qualified instant. Date-only entries have no recorded time. */
  at: string;
  body: string;
}

export interface NoteLinkedRecord {
  id: string;
  title: string;
  href: string;
  reference?: string;
}

export interface NotesPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  notes: Note[];
  onAdd?: (body: string) => void;
  autoCompose?: boolean;
  /** Review directions: top composer, thread + records, grouped days, dense rows. */
  variant?: "list" | "cards" | "timeline" | "compact";
  linkedRecords?: NoteLinkedRecord[];
  className?: string;
}

const formatters = createFormatters();
function formatAt(at: string): string {
  if (/^\d{4}-\d{2}-\d{2}T/.test(at)) {
    const time = Date.parse(at);
    return Number.isNaN(time) ? at : formatters.dateTime(at);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(at)) return `${formatters.date(at)} · Time not recorded`;
  return at;
}
function groupNotes(notes: Note[]) {
  const groups: {label: string; notes: Note[]}[] = [];
  for (const note of notes) {
    const label = /^\d{4}-\d{2}-\d{2}/.test(note.at) ? formatters.date(note.at.slice(0,10)) : note.at;
    const group = groups.find((entry) => entry.label === label);
    if (group) group.notes.push(note);
    else groups.push({label, notes:[note]});
  }
  return groups;
}

/** Context notes replace the workspace page while preserving the shell. */
export function NotesPanel({ open, onOpenChange, title, notes, onAdd, autoCompose = false, variant = "list", linkedRecords = [], className }: NotesPanelProps) {
  const shell = useShell();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [composing, setComposing] = useState(autoCompose);
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useReturnFocus(open);
  const pinnedComposer = variant === "list" || variant === "cards";

  useEffect(() => { setHost(shell?.mainRef?.current ?? null); }, [shell?.mainRef]);
  useLayoutEffect(() => {
    if (!open || !host) return;
    // The previous page stays mounted for state preservation, but is not keyboard/AT reachable.
    const page = host.querySelector<HTMLElement>(".pt-shell__content");
    if (!page) return;
    const previous = page.inert;
    const previousScroll = host.scrollTop;
    host.scrollTop = 0;
    page.inert = true;
    return () => { page.inert = previous; host.scrollTop = previousScroll; };
  }, [open, host]);
  useEffect(() => { if (open) { setComposing(autoCompose); setDraft(""); } }, [open, autoCompose]);
  useEffect(() => { if (composing) textareaRef.current?.focus(); }, [composing]);

  const submit = () => {
    const body = draft.trim();
    if (!body || !onAdd) return;
    onAdd(body); setDraft(""); setComposing(false);
  };
  const composer = onAdd && (composing || pinnedComposer) ? (
    <form className="pt-notes-panel__composer" onSubmit={(event) => {event.preventDefault();submit();}}>
      <TextArea ref={textareaRef} label="New note" rows={variant === "cards" ? 2 : 3} value={draft} onValueChange={setDraft}
        onKeyDown={(event) => {if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {event.preventDefault();submit();}}} />
      <div className="pt-notes-panel__actions">
        {draft && <Button variant="tertiary" size="sm" onClick={() => {setDraft("");setComposing(false);}}>{pinnedComposer ? "Clear" : "Cancel"}</Button>}
        <Button variant="primary" size="sm" type="submit" disabled={!draft.trim()}>Add note</Button>
      </div>
    </form>
  ) : null;
  const noteRow = (note: Note, grouped = false) => (
    <article key={note.id} className="pt-notes-panel__note">
      {variant === "cards" && <Avatar name={note.author} size="sm" aria-hidden="true" />}
      <div className="pt-notes-panel__note-copy">
        <p className="pt-notes-panel__meta">{note.author} · {grouped ? /^\d{4}-\d{2}-\d{2}T/.test(note.at) ? formatters.time(note.at) : "Time not recorded" : formatAt(note.at)}</p>
        <p className="pt-notes-panel__body">{note.body}</p>
      </div>
    </article>
  );
  const noteList = notes.length === 0 ? <p className="pt-notes-panel__empty">No notes yet.</p>
    : variant === "timeline" ? groupNotes(notes).map((group) => <section key={group.label} className="pt-notes-panel__day-group"><h2 className="pt-notes-panel__day">{group.label}</h2>{group.notes.map((note) => noteRow(note,true))}</section>)
    : notes.map((note) => noteRow(note));

  return <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
    <Dialog.Portal container={host ?? undefined}>
      <Dialog.Content className={cx("pt-notes-panel", `pt-notes-panel--${variant}`, host && "pt-notes-panel--in-shell", className)}
        onCloseAutoFocus={returnFocus} onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {if (autoCompose) {event.preventDefault();textareaRef.current?.focus();}}}>
        <header className="pt-notes-panel__head">
          <div className="pt-notes-panel__titles"><Dialog.Title className="pt-notes-panel__title">{title}</Dialog.Title><Dialog.Description className="pt-notes-panel__count">{notes.length === 1 ? "1 note" : `${formatters.number(notes.length)} notes`}</Dialog.Description></div>
          <div className="pt-notes-panel__head-actions">
            {onAdd && !pinnedComposer && !composing && <Button variant="primary" size="sm" leadingIcon="plus" onClick={() => setComposing(true)}>Write note</Button>}
            <Dialog.Close asChild><IconButton icon="x" label="Close notes" size="md" tooltip={false} /></Dialog.Close>
          </div>
        </header>
        <div className="pt-notes-panel__workspace">
          <div className="pt-notes-panel__main">
            {variant !== "cards" && composer && <div className="pt-notes-panel__compose-top">{composer}</div>}
            <div className="pt-notes-panel__list">{variant === "compact" && <div className="pt-notes-panel__columns" aria-hidden="true"><span>Note</span><span>Author · Added</span></div>}{noteList}</div>
            {variant === "cards" && composer && <div className="pt-notes-panel__compose-thread">{composer}</div>}
          </div>
          {variant === "cards" && <aside className="pt-notes-panel__rail"><Panel title="Linked records" padding="none">{linkedRecords.length ? <ul className="pt-notes-panel__records">{linkedRecords.map((record) => <li key={record.id}><a className="pt-notes-panel__record-link" href={record.href} onClick={() => onOpenChange(false)}><span>{record.title}</span>{record.reference && <span className="pt-notes-panel__record-reference">{record.reference}</span>}</a></li>)}</ul> : <p className="pt-notes-panel__empty">No linked records.</p>}</Panel></aside>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
