import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Avatar, Button, IconButton, Skeleton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { TextArea, TextField } from "../../forms";
import { EmptyState } from "../../data";
import { ConfirmDialog, Menu } from "../../overlays";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";
import { DateText } from "../DateText/DateText";

export interface EmailAttachment { id: string; name: string; size?: number }
export interface EmailMessage {
  id: string;
  /** Messages sharing a threadId appear together in the detail pane. */
  threadId?: string;
  folder: "inbox" | "sent";
  from: string;
  to: string;
  subject: string;
  body: string;
  /** Offset-qualified instant. */
  at: string;
  attachments?: EmailAttachment[];
}
export interface EmailDraft { to: string; subject: string; body: string; attachments: File[] }
export interface EmailTemplate { id: string; name: string; subject: string; body: string }
export interface EmailCommunicationProps {
  contact: { name: string; email?: string; avatarSrc?: string };
  messages: EmailMessage[];
  draft: EmailDraft;
  onDraftChange: (draft: EmailDraft) => void;
  /** Caller owns delivery and message updates. Reject to preserve the draft and show an error. */
  onSend: (draft: EmailDraft) => Promise<void>;
  templates?: EmailTemplate[];
  initialCompose?: boolean;
  state?: "ready" | "loading" | "error" | "no-access";
  errorText?: string;
  onRetry?: () => void;
  /** Provider or simulation context, displayed beneath the contact header. */
  context?: ReactNode;
  onAttachmentOpen?: (attachment: EmailAttachment) => void;
  /** The message whose thread is visible; caller owns scoped read state. Includes the initial/folder default. */
  onMessageOpen?: (message: EmailMessage) => void;
  className?: string;
}

const validRecipient = (value: string) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(value.trim());
const hasContent = (draft: EmailDraft) => Boolean(draft.subject.trim() || draft.body.trim() || draft.attachments.length);

/** A record-scoped email workspace. Messages and draft are controlled; no transport is assumed. */
export function EmailCommunication({ contact, messages, draft, onDraftChange, onSend, templates = [], initialCompose = false,
  state = "ready", errorText, onRetry, context, onAttachmentOpen, onMessageOpen, className }: EmailCommunicationProps) {
  const [folder, setFolder] = useState<"all" | "inbox" | "sent">("all");
  const [selectedId, setSelectedId] = useState<string>();
  const [composing, setComposing] = useState(initialCompose);
  const [pending, setPending] = useState(false);
  const [sendError, setSendError] = useState<string>();
  const [submitted, setSubmitted] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [replacement, setReplacement] = useState<EmailTemplate>();
  const recipientRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const composeRef = useRef<HTMLButtonElement>(null);
  const templateRef = useRef<HTMLButtonElement>(null);
  const returnToCompose = useRef(false);
  const sending = useRef(false);
  const sentBeforeSend = useRef<Set<string> | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const regionId = useId();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (composing && state === "ready") recipientRef.current?.focus(); }, [composing, state]);
  useEffect(() => { if (!composing && !pending && returnToCompose.current) { returnToCompose.current = false; composeRef.current?.focus(); } }, [composing, pending]);
  useEffect(() => {
    if (!sentBeforeSend.current || folder !== "sent" || composing || pending) return;
    const added = messages.find((message) => message.folder === "sent" && !sentBeforeSend.current!.has(message.id));
    if (added) { setSelectedId(added.id); sentBeforeSend.current = null; }
  }, [messages, folder, composing, pending]);
  const filtered = messages.filter((message) => folder === "all" || message.folder === folder);
  const selected = filtered.find((message) => message.id === selectedId) ?? filtered[0];
  const thread = selected ? messages.filter((message) => message.id === selected.id || (selected.threadId && message.threadId === selected.threadId)) : [];
  const openedMessageId = useRef<string | undefined>(undefined);
  const messageOpenCallback = useRef(onMessageOpen);
  messageOpenCallback.current = onMessageOpen;
  useEffect(() => {
    if (state !== "ready" || composing || pending || !selected) { openedMessageId.current = undefined; return; }
    if (openedMessageId.current === selected.id) return;
    openedMessageId.current = selected.id;
    messageOpenCallback.current?.(selected);
  }, [state, composing, pending, selected?.id]);
  const valid = validRecipient(draft.to) && Boolean(draft.subject.trim()) && Boolean(draft.body.trim());
  const edit = (patch: Partial<EmailDraft>) => { setSendError(undefined); onDraftChange({ ...draft, ...patch }); };
  const clearDraft = () => onDraftChange({ to: contact.email ?? "", subject: "", body: "", attachments: [] });
  const closeComposer = () => { returnToCompose.current = true; setComposing(false); };
  const applyTemplate = (template: EmailTemplate) => { edit({ subject: template.subject, body: template.body }); setReplacement(undefined); };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setSubmitted(true);
    if (!valid) { (!validRecipient(draft.to) ? recipientRef.current : !draft.subject.trim() ? subjectRef.current : messageRef.current)?.focus(); return; }
    sending.current = true;
    const previousIds = new Set(messages.map((message) => message.id));
    setPending(true); setSendError(undefined);
    try {
      await onSend({ ...draft, to: draft.to.trim(), subject: draft.subject.trim(), attachments: [...draft.attachments] });
      if (!mounted.current) return;
      sentBeforeSend.current = previousIds;
      clearDraft(); setSubmitted(false); setFolder("sent"); setSelectedId(undefined); closeComposer();
    } catch (error) {
      if (mounted.current) setSendError(error instanceof Error && error.message ? error.message : "Email could not be sent. Your draft is saved; try again.");
    } finally { sending.current = false; if (mounted.current) setPending(false); }
  };
  if (state === "no-access") return <section className={cx("pt-email", className)} aria-label="Email communication"><EmptyState variant="permission" title="Email access unavailable" description="Ask your workspace administrator for permission to view and send record emails." /></section>;
  if (state === "loading") return <section className={cx("pt-email", className)} aria-label="Email communication" aria-busy="true">
    <VisuallyHidden role="status" aria-label="Loading email">Loading email</VisuallyHidden>
    <div aria-hidden="true">
      <div className="pt-email__header">
        <div className="pt-email__contact"><Skeleton width="var(--pt-size-avatar-sm)" height="var(--pt-size-avatar-sm)" radius="md" /><div className="pt-email__identity pt-email__loading-identity"><Skeleton width="60%" height="calc(var(--pt-type-body-sm-size) * var(--pt-type-body-line))" /><Skeleton height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /></div></div>
        <Skeleton width="calc(var(--pt-space-12) * 3)" height="var(--pt-size-control-sm)" radius="md" />
      </div>
      {context && <div className="pt-email__context"><Skeleton width="75%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /></div>}
      <div className="pt-email__workspace">
        <div className="pt-email__folders">{[0, 1, 2].map((item) => <div className="pt-email__folder" key={item}><Skeleton width="var(--pt-size-icon-sm)" height="var(--pt-size-icon-sm)" /><Skeleton width="60%" /><Skeleton width="var(--pt-space-3)" /></div>)}</div>
        <div className="pt-email__main">
          {composing ? <div className="pt-email__compose">
            {[0, 1, 2].map((field) => <div className="pt-email__loading-field" key={field}><Skeleton width="var(--pt-space-14)" height="calc(var(--pt-type-label-size) * var(--pt-type-label-line))" /><Skeleton height={field === 2 ? "calc(var(--pt-type-body-size) * var(--pt-type-body-line) * 10 + var(--pt-space-5) + var(--pt-space-0-5))" : "var(--pt-size-input)"} radius="md" /></div>)}
            <div className="pt-email__footer"><div className="pt-email__tools"><Skeleton width="calc(var(--pt-space-12) * 2)" height="var(--pt-size-control-sm)" radius="md" /><Skeleton width="calc(var(--pt-space-14) * 2)" height="var(--pt-size-control-sm)" radius="md" /></div><div className="pt-email__actions"><Skeleton width="calc(var(--pt-space-12) * 1.5)" height="var(--pt-size-control-sm)" radius="md" /><Skeleton width="calc(var(--pt-space-14) * 2)" height="var(--pt-size-control-sm)" radius="md" /></div></div>
          </div> : <div className="pt-email__mail">
            <div className="pt-email__list">{[0, 1].map((message) => <div className="pt-email__message" key={message}><Skeleton height="calc(var(--pt-type-body-sm-size) * var(--pt-type-body-line))" /><Skeleton width="75%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /><Skeleton width="60%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /></div>)}</div>
            <div className="pt-email__thread"><div className="pt-email__detail"><header><Skeleton width="65%" height="calc(var(--pt-type-section-title-size) * var(--pt-type-section-title-line))" /><Skeleton width="80%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /><Skeleton width="70%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /><Skeleton width="55%" height="calc(var(--pt-type-caption-size) * var(--pt-type-body-line))" /></header><div className="pt-email__loading-body"><Skeleton lines={6} height="calc(var(--pt-type-body-sm-size) * var(--pt-type-body-line))" /></div></div></div>
          </div>}
        </div>
      </div>
    </div>
  </section>;
  if (state === "error") return <section className={cx("pt-email", className)} aria-label="Email communication"><EmptyState variant="error" title="Email could not load" description={errorText ?? "Your draft is preserved. Try loading this record's mailbox again."} action={onRetry && <Button onClick={onRetry}>Try again</Button>} /></section>;
  return <section className={cx("pt-email", className)} aria-label={`Email communication with ${contact.name}`}>
    <header className="pt-email__header">
      <div className="pt-email__contact"><Avatar name={contact.name} src={contact.avatarSrc} tone="person" size="sm" aria-hidden="true" /><div className="pt-email__identity"><strong>{contact.name}</strong><span>{contact.email ?? "No email recorded"}</span></div></div>
      <Button ref={composeRef} variant="primary" leadingIcon="plus" disabled={pending} onClick={() => { setComposing(true); setSendError(undefined); recipientRef.current?.focus(); }}>Compose email</Button>
    </header>
    {context && <div className="pt-email__context">{context}</div>}
    <div className="pt-email__workspace">
      <nav className="pt-email__folders" aria-label="Mailbox folders">
        {(["all", "inbox", "sent"] as const).map((value) => <button type="button" key={value} className="pt-email__folder" aria-current={folder === value ? "page" : undefined} disabled={pending} onClick={() => { setFolder(value); setSelectedId(undefined); setComposing(false); }}>
          <Icon name={value === "sent" ? "send" : value === "inbox" ? "inbox" : "mail"} size="sm" /><span>{value === "all" ? "All mail" : value === "inbox" ? "Inbox" : "Sent"}</span><span className="pt-email__count">{value === "all" ? messages.length : messages.filter((message) => message.folder === value).length}</span>
        </button>)}
      </nav>
      <div className="pt-email__main" id={regionId}>
        {composing ? <form className="pt-email__compose" aria-label="Compose email" onSubmit={send} noValidate aria-busy={pending || undefined}>
          <TextField label="To" type="email" autoComplete="email" required ref={recipientRef} value={draft.to} disabled={pending} error={submitted && !validRecipient(draft.to) ? "Enter one valid email address." : undefined} onValueChange={(to) => edit({to})} />
          <TextField label="Subject" required ref={subjectRef} value={draft.subject} disabled={pending} error={submitted && !draft.subject.trim() ? "Enter a subject." : undefined} onValueChange={(subject) => edit({subject})} />
          <TextArea label="Message" required ref={messageRef} rows={10} value={draft.body} disabled={pending} error={submitted && !draft.body.trim() ? "Write a message." : undefined} onValueChange={(body) => edit({body})} />
          {draft.attachments.length > 0 && <ul className="pt-email__attachments" aria-label="Draft attachments">{draft.attachments.map((file, index) => <li key={`${file.name}-${index}`}><Icon name="paperclip" size="sm" /><span>{file.name}</span><IconButton icon="x" variant="ghost" size="xs" label={`Remove attachment ${file.name}`} disabled={pending} onClick={() => edit({attachments: draft.attachments.filter((_, position) => position !== index)})} /></li>)}</ul>}
          {sendError && <p className="pt-email__error" role="alert">{sendError}</p>}
          <footer className="pt-email__footer">
            <div className="pt-email__tools"><input ref={uploadRef} type="file" multiple hidden aria-label="Attach files" disabled={pending} onChange={(event) => { edit({attachments:[...draft.attachments, ...Array.from(event.target.files ?? [])]}); event.target.value = ""; }} /><Button leadingIcon="upload" disabled={pending} onClick={() => uploadRef.current?.click()}>Upload</Button>
              {templates.length > 0 && <Menu trigger={<Button ref={templateRef} leadingIcon="file-text" disabled={pending}>Template</Button>} items={templates.map((template) => ({id:template.id,label:template.name,onSelect:() => hasContent(draft) ? setReplacement(template) : applyTemplate(template)}))} />}
            </div>
            <div className="pt-email__actions"><Button disabled={pending} onClick={() => hasContent(draft) ? setDiscarding(true) : (clearDraft(), closeComposer())}>Discard</Button><Button type="submit" variant="primary" leadingIcon="send" loading={pending} disabled={!valid}>Send email</Button></div>
          </footer>
        </form> : filtered.length === 0 ? <EmptyState title={folder === "sent" ? "No sent emails" : folder === "inbox" ? "Inbox is empty" : "No emails yet"} description="Emails for this record will appear here." /> : <div className="pt-email__mail">
          <ul className="pt-email__list" aria-label="Email messages">{filtered.map((message) => <li key={message.id}><button type="button" className="pt-email__message" aria-current={selected?.id === message.id ? "true" : undefined} onClick={() => setSelectedId(message.id)}><strong>{message.subject}</strong><span>{message.folder === "sent" ? `To: ${message.to}` : message.from}</span><DateText value={message.at} withTime /></button></li>)}</ul>
          <section className="pt-email__thread" aria-label={selected?.subject}>{thread.map((message) => <article key={message.id} className="pt-email__detail"><header><h3>{message.subject}</h3><span>From: {message.from}</span><span>To: {message.to}</span><DateText value={message.at} withTime /></header><p>{message.body}</p>{message.attachments?.length ? <ul className="pt-email__attachments" aria-label="Message attachments">{message.attachments.map((attachment) => <li key={attachment.id}><Icon name="paperclip" size="sm" />{onAttachmentOpen ? <Button variant="link" onClick={() => onAttachmentOpen(attachment)}>{attachment.name}</Button> : <span>{attachment.name}</span>}</li>)}</ul> : null}</article>)}</section>
        </div>}
      </div>
    </div>
    <ConfirmDialog open={discarding} onOpenChange={setDiscarding} title="Discard this draft?" description="The subject, message and attachments will be removed." confirmLabel="Discard draft" onConfirm={() => {clearDraft(); setSendError(undefined); setSubmitted(false); closeComposer();}} />
    <ConfirmDialog open={Boolean(replacement)} onOpenChange={(open) => {if (!open) setReplacement(undefined);}} title="Replace draft with template?" description="The current subject and message will be replaced. Your recipient and attachments stay saved." confirmLabel="Use template" tone="primary" onCloseAutoFocus={(event) => { if (templateRef.current?.isConnected) { event.preventDefault(); templateRef.current.focus(); } }} onConfirm={() => {if (replacement) applyTemplate(replacement);}} />
  </section>;
}
