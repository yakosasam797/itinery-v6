import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { ActivityTimeline, Button, ConfirmDialog, EmptyState, FileDropzone, IconButton, ItemList, Modal, Panel, SearchField, Skeleton, toast, type ActivityItem } from "@paryatech/ui";
import { operations, type OperationalProposal } from "../l-model";
import { assignee, currentUser } from "../team";
import { isVariantS } from "../variant";
import { nExampleActivity } from "./n-demo";
import {
  addProposalAttachment, attachmentAccept, attachmentSizeLimit, attachmentType, proposalAttachments,
  removeProposalAttachment, type ProposalAttachment,
} from "./n-attachments";
import "./n-activity.css";

const format = createFormatters();

function activityActor(name: string) {
  return name ? { name, subtitle: assignee(name)?.role } : undefined;
}

function attachmentEvents(attachments: ProposalAttachment[]): ActivityItem[] {
  return attachments.flatMap(({ id, addedAt, addedBy, removedAt, removedBy, name }) => {
    const added: ActivityItem = {
      id: `attached-${id}`, at: addedAt, title: "Attached a file", description: name, icon: "paperclip",
      actor: activityActor(addedBy),
    };
    return removedAt ? [added, {
      id: `removed-${id}`, at: removedAt, title: "Removed an attachment", description: name, icon: "paperclip",
      actor: activityActor(removedBy ?? ""),
    }] : [added];
  });
}

function downloadAttachment({ blob, name }: ProposalAttachment) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Leave the URL alive while the browser hands the blob to its download manager.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

interface NActivityProps {
  proposal: OperationalProposal;
  disabled: boolean;
}

export function NActivity({ proposal, disabled }: NActivityProps) {
  const record = operations(proposal);
  const compactTimeline = isVariantS();
  const headingId = useId();
  const [search, setSearch] = useState("");
  const [filesView, setFilesView] = useState(false);
  const [fileSearch, setFileSearch] = useState("");
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachments, setAttachments] = useState<ProposalAttachment[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [working, setWorking] = useState(false);
  const [remove, setRemove] = useState<ProposalAttachment | null>(null);
  const [removeError, setRemoveError] = useState("");
  const filesButton = useRef<HTMLButtonElement>(null);
  const filesHeading = useRef<HTMLHeadingElement>(null);
  const fileSearchInput = useRef<HTMLInputElement>(null);
  const activitySearchInput = useRef<HTMLInputElement>(null);
  const attachButton = useRef<HTMLButtonElement>(null);
  const changeViewFocus = useRef(false);
  const attachedFile = useRef(false);
  const removedTrigger = useRef(false);

  useLayoutEffect(() => {
    if (!changeViewFocus.current) return;
    changeViewFocus.current = false;
    (filesView ? filesHeading.current : filesButton.current)?.focus();
  }, [filesView]);

  function changeView(showFiles: boolean) {
    changeViewFocus.current = true;
    setFilesView(showFiles);
  }

  function closeAttach() {
    setAttachOpen(false);
    setSelected(null);
    setUploadError("");
  }

  useEffect(() => {
    let active = true;
    proposalAttachments(proposal.id).then((files) => {
      if (!active) return;
      setAttachments(files);
      setLoadState("ready");
    }, () => { if (active) setLoadState("failed"); });
    return () => { active = false; };
  }, [proposal.id, attempt]);

  const pending = useRef(false);
  const upload = async () => {
    if (disabled || pending.current || !selected || loadState !== "ready") return;
    pending.current = true;
    setWorking(true);
    setUploadError("");
    try {
      const file = await addProposalAttachment(proposal.id, selected, currentUser.name);
      setAttachments((current) => [file, ...current]);
      setFileSearch("");
      attachedFile.current = true;
      closeAttach();
      toast({ title: "File attached", tone: "success" });
    } catch {
      setUploadError("Could not attach the file. Free up browser storage or try again.");
    } finally {
      pending.current = false;
      setWorking(false);
    }
  };

  const removeSelected = async () => {
    if (disabled || !remove) return false;
    setRemoveError("");
    try {
      const deleted = await removeProposalAttachment(proposal.id, remove.id, currentUser.name);
      setAttachments((current) => current.flatMap((file) => (
        file.id !== remove.id ? [file] : deleted ? [deleted] : []
      )));
      removedTrigger.current = true;
      toast({ title: "Attachment removed", tone: "success" });
      return true;
    } catch {
      setRemoveError("Could not remove the attachment. Try again.");
      return false;
    }
  };

  const available = attachments.filter(({ blob }) => Boolean(blob)).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const fileQuery = fileSearch.trim().toLowerCase();
  const shownFiles = available.filter(({ name }) => [name, attachmentType(name).label]
    .some((entry) => entry.toLowerCase().includes(fileQuery)));
  const fileCount = `${format.number(available.length)} ${available.length === 1 ? "file" : "files"}`;
  const fileSummary = fileQuery && shownFiles.length < available.length
    ? `${format.number(shownFiles.length)} of ${fileCount}` : fileCount;
  const examples = nExampleActivity(proposal);
  const history = examples.length
    ? record.events.filter(({ title, actor }) => title !== "Draft created" || actor !== "Demo Owner")
    : record.events;
  const items: ActivityItem[] = [
    ...history.map(({ id, at, title, note, actor }) => ({
      id, at, title, description: note || undefined, actor: activityActor(actor),
    })),
    ...examples.map(({ id, at, title, note, actor, icon, markerTone }) => ({
      id, at, title, description: note, actor: activityActor(actor), icon, markerTone,
    })),
    ...attachmentEvents(attachments),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const query = search.trim().toLowerCase();
  const shown = items.filter(({ title, description, actor }) =>
    [title, description, actor?.name].some((entry) => typeof entry === "string" && entry.toLowerCase().includes(query)));
  const count = `${format.number(shown.length)} ${shown.length === 1 ? "event" : "events"}`;
  const openAttach = () => { setAttachOpen(true); };
  const activitySearch = <SearchField ref={activitySearchInput} value={search} onValueChange={setSearch}
    placeholder="Search activity" shortcut="" clearLabel="Clear activity search input" />;

  return (
    <section className="n-activity" aria-labelledby={filesView || !compactTimeline ? headingId : undefined}>
      {filesView ? <>
        <div className="n-activity__file-navigation">
          <Button size="sm" variant="tertiary" leadingIcon="arrow-left" onClick={() => changeView(false)}>Back to activity</Button>
        </div>
        <header className="n-activity__head">
          <h2 id={headingId} ref={filesHeading} tabIndex={-1}>Proposal files</h2>
          {available.length > 0 && <div className="n-activity__tools">
            <SearchField ref={fileSearchInput} value={fileSearch} onValueChange={setFileSearch}
              placeholder="Search files" shortcut="" clearLabel="Clear file search input" />
            {!disabled && <Button ref={attachButton} size="sm" variant="primary" leadingIcon="paperclip" onClick={openAttach}>Attach file</Button>}
          </div>}
        </header>
        <Panel title="Attachments" padding="none" meta={loadState === "ready" ? <span aria-live="polite">{fileSummary}</span> : undefined}
          footer={<span className="n-activity__storage-note">Stored in this browser for staff use.</span>}>
          {loadState === "loading" && <div className="n-activity__attachment-status" role="status" aria-label="Loading attachments" aria-busy="true">
            <Skeleton height="var(--pt-space-12)" />
          </div>}
          {loadState === "failed" && <EmptyState size="sm" variant="error" icon="paperclip" title="Attachments couldn't load"
            description="Open the file list again to retry." action={<Button size="sm" variant="secondary" onClick={() => { setLoadState("loading"); setAttempt((n) => n + 1); }}>Retry</Button>} />}
          {loadState === "ready" && <ItemList items={shownFiles.map((file) => {
              const kind = attachmentType(file.name);
              return {
                id: file.id, icon: kind.icon, label: file.name,
                meta: `${kind.label} · ${format.fileSize(file.size)}`,
                action: <>
                  <IconButton icon="download" size="sm" variant="ghost" label={`Download ${file.name}`} onClick={() => downloadAttachment(file)} />
                  {!disabled && <IconButton icon="trash" size="sm" variant="ghost" label={`Remove ${file.name}`} disabled={working}
                    onClick={() => { setRemove(file); setRemoveError(""); }} />}
                </>,
              };
            })} empty={available.length > 0 ? <EmptyState size="sm" variant="no-results" title="No matching files"
              description="Try a filename or a file type." action={<Button size="sm" variant="secondary" onClick={() => {
                setFileSearch("");
                fileSearchInput.current?.focus();
              }}>Clear search</Button>} />
              : <EmptyState size="sm" icon="paperclip" title="No files attached"
              action={!disabled && <Button ref={attachButton} size="sm" variant="primary" leadingIcon="paperclip" onClick={openAttach}>Attach file</Button>} />} />}
        </Panel>
      </> : <>
        {!compactTimeline && <header className="n-activity__head">
          <div className="n-activity__heading">
            <h2 id={headingId}>Activity history</h2>
            <p>{count}{examples.length > 0 && " · Includes example activity"}</p>
          </div>
          <div className="n-activity__tools">
            {activitySearch}
            <Button ref={filesButton} size="sm" variant="secondary" leadingIcon="paperclip" onClick={() => changeView(true)}>Files</Button>
          </div>
        </header>}
        <Panel padding="none" aria-label={compactTimeline ? "Activity timeline" : undefined}>
          {compactTimeline && <div className="n-activity__timeline-toolbar">{activitySearch}</div>}
          {query && shown.length === 0 ? <EmptyState variant="no-results" size="sm" title="No matching activity"
            description="Try an event, a name or a filename." action={<Button variant="secondary" size="sm" onClick={() => {
              setSearch("");
              activitySearchInput.current?.focus();
            }}>Clear search</Button>} />
            : <ActivityTimeline items={shown} emptyText="Updates will appear here as this proposal changes." />}
        </Panel>
      </>}
      <Modal open={attachOpen} onOpenChange={(open) => { if (!open) closeAttach(); }}
        size="sm" title="Attach a file" busy={working}
        onCloseAutoFocus={(event) => {
          if (!attachedFile.current) return;
          attachedFile.current = false;
          event.preventDefault();
          (attachButton.current ?? filesHeading.current)?.focus({ preventScroll: true });
        }}
        footer={<>
          <Button variant="secondary" onClick={closeAttach} disabled={working}>Cancel</Button>
          <Button variant="primary" leadingIcon="paperclip" loading={working} disabled={!selected || disabled} onClick={upload}>Attach file</Button>
        </>}>
        <div className="n-activity__attach-dialog">
          <FileDropzone label="Choose an attachment" accept={attachmentAccept} file={selected} disabled={working || disabled}
            hint="Up to 10 MB per file" readyText="Ready to attach"
            onFile={(file) => {
              if (file.size > attachmentSizeLimit) {
                setSelected(null);
                setUploadError("Choose a file up to 10 MB.");
                return;
              }
              setUploadError("");
              setSelected(file);
            }}
            onClear={() => { setSelected(null); setUploadError(""); }} />
          {!selected && <p className="n-activity__formats">PDF, Word, Excel, PowerPoint, text, JPG, PNG and WebP</p>}
          {uploadError && <p className="n-activity__error" role="alert">{uploadError}</p>}
        </div>
      </Modal>
      <ConfirmDialog open={Boolean(remove)} onOpenChange={(open) => { if (!open) setRemove(null); }}
        title="Remove attachment?" description={remove ? <><strong className="n-activity__filename">{remove.name}</strong> will no longer be available to download.</> : undefined}
        confirmLabel="Remove attachment" onConfirm={removeSelected} onCloseAutoFocus={(e) => {
          // Successful removal unmounts the trigger. Cancel keeps the original focus target.
          if (removedTrigger.current) {
            removedTrigger.current = false;
            e.preventDefault();
            (attachButton.current ?? filesHeading.current)?.focus({ preventScroll: true });
          }
        }}>
        {removeError && <p className="n-activity__error" role="alert">{removeError}</p>}
      </ConfirmDialog>
    </section>
  );
}
