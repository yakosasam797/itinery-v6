import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Avatar, Button, IconButton, Skeleton } from "../../primitives";
import { SearchField, TextArea, TextField } from "../../forms";
import { EmptyState } from "../../data";
import { ConfirmDialog, Menu, Modal } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";
import { PageHeader } from "../PageHeader/PageHeader";
import { DateText } from "../DateText/DateText";
import { formatters } from "../shared/format";
import type { EmailTemplate } from "../EmailCommunication/EmailCommunication";

export interface InboxAttachment { id: string; name: string; sizeBytes?: number; mime?: string; file?: File }
export interface InboxDraft { subject: string; body: string; attachments: InboxAttachment[] }
export interface InboxMessage { id: string; direction: "in" | "out"; fromName: string; toName: string; subject: string; body: string; at: string; sentBy?: { name: string; email?: string }; attachments?: InboxAttachment[] }
export interface InboxConversation { id: string; name: string; email: string; preview: string; at: string; unread: boolean; hasAttachments: boolean; messageCount: number; hasDraft?: boolean; code?: string }
export interface InboxContact { id: string; name: string; email: string; code?: string; location?: string }
export interface InboxWorkspaceProps {
  conversations: InboxConversation[];
  contacts: InboxContact[];
  selectedId?: string;
  messages: InboxMessage[];
  draft: InboxDraft;
  sender: { name: string; email?: string; agencyName: string };
  templates?: EmailTemplate[];
  illustrationSrc?: string;
  readOnly?: boolean;
  canDeleteConversation?: boolean;
  state?: "ready" | "loading" | "error" | "no-access";
  detailState?: "ready" | "loading" | "error";
  errorText?: string;
  detailErrorText?: string;
  context?: ReactNode;
  onRetry?: () => void;
  onDetailRetry?: () => void;
  onSelect: (id: string | undefined) => void | Promise<void>;
  onCreate: (contactId: string) => Promise<string>;
  onDraftChange: (draft: InboxDraft) => void;
  onSend: (draft: InboxDraft) => Promise<void>;
  onDiscardDraft: () => Promise<void>;
  onDeleteConversation: () => Promise<void>;
  onMarkUnread?: () => Promise<void>;
  className?: string;
}
const hasDraft = (draft: InboxDraft) => Boolean(draft.subject.trim() || draft.body.trim() || draft.attachments.length);
const failure = (error: unknown) => error instanceof Error && error.message ? error.message : "This action could not be completed. Your draft is preserved; try again.";
const FILTERS = [{value:"all",label:"All"},{value:"read",label:"Read"},{value:"unread",label:"Unread"},{value:"attachments",label:"With attachments"}] as const;
type Filter = typeof FILTERS[number]["value"];

/** Controlled, contact-first global Inbox. The caller owns permissions, storage and delivery. */
export function InboxWorkspace({ conversations, contacts, selectedId, messages, draft, sender, templates = [], illustrationSrc,
  readOnly = false, canDeleteConversation = false, state = "ready", detailState = "ready", errorText, detailErrorText, context,
  onRetry, onDetailRetry, onSelect, onCreate, onDraftChange, onSend, onDiscardDraft, onDeleteConversation, onMarkUnread, className }: InboxWorkspaceProps) {
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState<Filter>("all");
  const [composing,setComposing] = useState(false);
  const [picker,setPicker] = useState(false);
  const [contactQuery,setContactQuery] = useState("");
  const [contactId,setContactId] = useState<string>();
  const [contactPage,setContactPage] = useState(0);
  const [contactPageSize,setContactPageSize] = useState(4);
  const [pending,setPending] = useState(false);
  const [actionError,setActionError] = useState<string>();
  const [pickerError,setPickerError] = useState<string>();
  const [confirmation,setConfirmation] = useState<"discard" | "delete" | undefined>();
  const [confirmError,setConfirmError] = useState<string>();
  const [replacement,setReplacement] = useState<EmailTemplate>();
  const [notice,setNotice] = useState<string>();
  const [pickerElement,setPickerElement] = useState<HTMLDivElement | null>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const composeRef = useRef<HTMLFormElement>(null);
  const replyRef = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const actionsRef = useRef<HTMLButtonElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const templateRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const newSelection = useRef<string | undefined>(undefined);
  const returnFocus = useRef<"reply" | "add" | undefined>(undefined);
  const confirmedAction = useRef<"discard" | "delete" | undefined>(undefined);
  const busy = useRef(false);
  const mounted = useRef(true);
  const id = useId();
  const selected = conversations.find((conversation) => conversation.id === selectedId);
  const blocked = pending || readOnly || state !== "ready" || detailState !== "ready";
  useEffect(() => { mounted.current = true; return () => {mounted.current = false;}; }, []);
  useEffect(() => {
    setComposing(newSelection.current === selectedId && Boolean(selectedId));
    if (newSelection.current === selectedId) newSelection.current = undefined;
    setActionError(undefined); setNotice(undefined);
    // A deletion may clear controlled selection before its provider promise finishes.
    // Keep the pending confirmation mounted until its supported close lifecycle runs.
    if (!busy.current) setConfirmation(undefined);
  }, [selectedId]);
  useEffect(() => {
    if (readOnly || state !== "ready") { setComposing(false); setPicker(false); setConfirmation(undefined); setReplacement(undefined); }
  }, [readOnly,state]);
  useLayoutEffect(() => {
    if (composing && !blocked) { subjectRef.current?.focus(); composeRef.current?.scrollIntoView?.({block:"nearest"}); }
  }, [composing,selectedId,detailState,pending]);
  useLayoutEffect(() => {
    if (confirmation) confirmedAction.current = confirmation;
    if (!pending && !confirmation && returnFocus.current) {
      const target = returnFocus.current === "add" ? addRef.current : replyRef.current;
      if (target?.isConnected && !target.disabled) {target.focus();returnFocus.current=undefined;}
    }
  }, [pending,selectedId,composing,confirmation]);
  const edit = (patch: Partial<InboxDraft>) => { if (!blocked) {setActionError(undefined);setNotice(undefined);onDraftChange({...draft,...patch});} };
  const openComposer = () => { if (!blocked) {setComposing(true);setActionError(undefined);setNotice(undefined); subjectRef.current?.focus();} };
  const selectConversation = async (nextId: string | undefined) => {
    if (busy.current) return;
    busy.current = true;setPending(true);setActionError(undefined);
    try {await onSelect(nextId); if (mounted.current && nextId === undefined) {returnFocus.current="add";}}
    catch (error) {if (mounted.current) setActionError(failure(error));} finally {finish();}
  };
  const closeComposer = async () => {
    if (busy.current) return;
    busy.current = true;setPending(true);setActionError(undefined);
    try {await onSelect(selectedId);if (mounted.current) {returnFocus.current="reply";setComposing(false);}}
    catch (error) {if (mounted.current) setActionError(failure(error));} finally {finish();}
  };
  const openPicker = () => { setContactQuery("");setContactId(undefined);setContactPage(0);setPickerError(undefined);setPicker(true); };
  const filtered = conversations.filter((conversation) =>
    (filter === "all" || filter === "unread" && conversation.unread || filter === "read" && !conversation.unread || filter === "attachments" && conversation.hasAttachments) &&
    `${conversation.name} ${conversation.email} ${conversation.code ?? ""} ${conversation.preview}`.toLowerCase().includes(query.toLowerCase().trim()));
  const matchingContacts = contacts.filter((contact) => `${contact.name} ${contact.email} ${contact.code ?? ""} ${contact.location ?? ""}`.toLowerCase().includes(contactQuery.toLowerCase().trim()));
  const pages = Math.max(1,Math.ceil(matchingContacts.length / contactPageSize));
  const page = Math.min(contactPage,pages - 1);
  const visibleContacts = matchingContacts.slice(page * contactPageSize,page * contactPageSize + contactPageSize);
  useLayoutEffect(() => {
    if (!picker) return;
    const content = pickerElement;
    const body = content?.parentElement;
    const modal = body?.closest<HTMLElement>('[role="dialog"]');
    if (!content || !body || !modal) return;
    const measure = () => {
      const choices = content.querySelector<HTMLElement>(".pt-inbox__choices");
      const rows = choices ? [...choices.children].map((row)=>row.getBoundingClientRect().height) : [];
      if (!choices || !rows.length || !modal.getBoundingClientRect().height) return;
      const modalStyle = getComputedStyle(modal);
      const bodyStyle = getComputedStyle(body);
      const overlay = modal.parentElement;
      const overlayStyle = overlay ? getComputedStyle(overlay) : undefined;
      const padding = (parseFloat(overlayStyle?.paddingTop ?? "0") || 0) + (parseFloat(overlayStyle?.paddingBottom ?? "0") || 0);
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const maxHeight = Math.min(parseFloat(modalStyle.maxHeight) || viewportHeight - padding,viewportHeight - padding);
      // Measure actual DS header/footer/field geometry, rather than assuming a fixed phone height.
      const chrome = modal.getBoundingClientRect().height - body.getBoundingClientRect().height;
      const bodyPadding = (parseFloat(bodyStyle.paddingTop) || 0) + (parseFloat(bodyStyle.paddingBottom) || 0);
      const extras = content.getBoundingClientRect().height - choices.getBoundingClientRect().height;
      const gap = parseFloat(getComputedStyle(choices).rowGap) || 0;
      const rowHeight = Math.max(...rows);
      const size = Math.max(1,Math.min(4,Math.floor((maxHeight - chrome - bodyPadding - extras + gap) / (rowHeight + gap))));
      if (size !== contactPageSize) {
        const selectedIndex = matchingContacts.findIndex((contact)=>contact.id === contactId);
        setContactPage(selectedIndex >= 0 ? Math.floor(selectedIndex / size) : Math.floor(page * contactPageSize / size));
        setContactPageSize(size);
      }
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(content); observer?.observe(modal);
    window.addEventListener("resize",measure); window.visualViewport?.addEventListener("resize",measure);
    return () => {observer?.disconnect();window.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("resize",measure);};
  }, [picker,pickerElement,contactPageSize,matchingContacts.length,contactId,page,pickerError]);
  const count = (value: Filter) => conversations.filter((conversation) => value === "all" || value === "unread" && conversation.unread || value === "read" && !conversation.unread || value === "attachments" && conversation.hasAttachments).length;
  const finish = () => {busy.current = false; if (mounted.current) setPending(false);};
  const create = async () => {
    if (!contactId || busy.current || readOnly) return;
    busy.current = true; setPending(true);setPickerError(undefined);
    try { const createdId = await onCreate(contactId); if (!mounted.current) return;
      newSelection.current = createdId; await onSelect(createdId); if (mounted.current) {setPicker(false);setComposing(true);}
    } catch(error) {if (mounted.current) setPickerError(failure(error));} finally {finish();}
  };
  const send = async (event: FormEvent) => {
    event.preventDefault(); if (blocked || busy.current || !draft.subject.trim() || !draft.body.trim()) return;
    busy.current = true;setPending(true);setActionError(undefined);setNotice(undefined);
    try {await onSend({...draft,subject:draft.subject.trim(),attachments:[...draft.attachments]});
      if (mounted.current) {returnFocus.current="reply";setComposing(false);setNotice("Message added to this conversation.");}
    } catch(error) {if (mounted.current) setActionError(failure(error));} finally {finish();}
  };
  const confirm = async () => {
    if (blocked || busy.current) return false;
    busy.current = true;setPending(true);setConfirmError(undefined);
    try {if (confirmation === "delete") {await onDeleteConversation(); if (mounted.current) {returnFocus.current="add";setComposing(false);await onSelect(undefined);}}
      else {await onDiscardDraft();if (mounted.current) {setComposing(false);setNotice("Draft discarded.");}}
    } catch(error) {if (mounted.current) setConfirmError(failure(error));return false;} finally {finish();}
  };
  const confirmFocus = (event: Event) => {
    const target = confirmedAction.current === "delete" ? (selected ? actionsRef.current : addRef.current) : (composing ? discardRef.current : replyRef.current);
    const fallback = replyRef.current ?? addRef.current;
    const connected = target?.isConnected ? target : fallback;
    if (connected?.isConnected) {event.preventDefault();connected.focus();}
  };
  const actions: MenuItem[] = [
    ...(!readOnly && (hasDraft(draft) || selected?.hasDraft) ? [{id:"edit",label:"Edit draft",icon:"pencil" as const,disabled:pending,onSelect:openComposer}] : []),
    ...(onMarkUnread && !readOnly ? [{id:"unread",label:"Mark unread",icon:"mail" as const,disabled:pending,onSelect:() => {if (busy.current) return;busy.current=true;setPending(true);setActionError(undefined);void onMarkUnread().catch((error: unknown)=>{if(mounted.current)setActionError(failure(error));}).finally(finish);}}] : []),
    ...(!readOnly && (hasDraft(draft) || selected?.hasDraft) ? [{id:"discard",label:"Discard draft",icon:"trash" as const,destructive:true,disabled:pending,onSelect:() => {setConfirmError(undefined);setConfirmation("discard");}}] : []),
    ...(!readOnly && canDeleteConversation ? [{id:"delete",label:"Delete conversation",icon:"trash" as const,destructive:true,disabled:pending,onSelect:() => {setConfirmError(undefined);setConfirmation("delete");}}] : []),
  ];
  const startAction = !readOnly && <Button variant="primary" leadingIcon="plus" ref={addRef} disabled={pending} onClick={openPicker}>Add conversation</Button>;
  if (state === "no-access") return <section className={cx("pt-inbox",className)} aria-label="Inbox"><EmptyState variant="permission" title="Inbox access unavailable" description="Ask your administrator for Inbox access." /></section>;
  if (state === "error") return <section className={cx("pt-inbox",className)} aria-label="Inbox"><EmptyState variant="error" title="Inbox could not load" description={errorText ?? "Try loading your conversations again."} action={onRetry && <Button onClick={onRetry}>Try again</Button>} /></section>;
  if (state === "loading") return <section className={cx("pt-inbox",className)} aria-label="Inbox" aria-busy="true"><PageHeader title="All inbox" /><p role="status">Loading conversations</p><div className="pt-inbox__panes" aria-hidden="true"><div className="pt-inbox__list">{[0,1,2,3,4,5].map((row)=><div className="pt-inbox__loading" key={row}><Skeleton lines={3} /></div>)}</div><div className="pt-inbox__thread"><Skeleton lines={8} /></div></div></section>;
  return <section className={cx("pt-inbox",className)} aria-label="Inbox">
    <PageHeader title="All inbox" count={conversations.length} actions={startAction} />
    {context && <div className="pt-inbox__context">{context}</div>}
    <div className="pt-inbox__panes" data-selected={Boolean(selected)}>
      <aside className="pt-inbox__contacts" aria-label="Conversations">
        <div className="pt-inbox__toolbar"><SearchField value={query} onValueChange={setQuery} placeholder="Search conversations" disabled={pending} />
          <div className="pt-inbox__filters" role="group" aria-label="Conversation filters">{FILTERS.map(({value,label})=><button type="button" key={value} aria-pressed={filter === value} disabled={pending} onClick={()=>setFilter(value)}>{label}<span>{formatters().number(count(value))}</span></button>)}</div>
        </div>
        <ul className="pt-inbox__list" aria-label="Conversation list" ref={listRef}>{filtered.map((conversation)=><li key={conversation.id}><button type="button" className="pt-inbox__row" aria-current={selectedId === conversation.id ? "true" : undefined} disabled={pending} onClick={()=>void selectConversation(conversation.id)}>
          <Avatar name={conversation.name} tone="person" size="sm" aria-hidden="true" /><span className="pt-inbox__row-copy"><span className="pt-inbox__row-head"><strong>{conversation.name}</strong>{conversation.unread && <span className="pt-inbox__unread">Unread</span>}</span><span className="pt-inbox__preview">{conversation.preview || "No messages yet"}</span><span className="pt-inbox__row-meta">{conversation.hasDraft && <span>Draft</span>}{conversation.hasAttachments && <Icon name="paperclip" size="xs" />}{conversation.at && <DateText value={conversation.at} />}</span></span>
        </button></li>)}</ul>
        {filtered.length === 0 && <EmptyState variant={conversations.length ? "no-results" : "first-use"} title={conversations.length ? "No conversations found" : "No conversations yet"} description={conversations.length ? "Try a different search or filter." : "Start a conversation with a customer."} action={conversations.length ? <Button onClick={()=>{setQuery("");setFilter("all");}}>Clear filters</Button> : undefined} />}
      </aside>
      <div className="pt-inbox__detail">
        {selected ? <><header className="pt-inbox__detail-head"><IconButton icon="arrow-left" label="Back to conversations" variant="ghost" disabled={pending} onClick={()=>void selectConversation(undefined)} /><Avatar name={selected.name} tone="person" size="sm" aria-hidden="true" /><div className="pt-inbox__identity"><strong>{selected.name}</strong><span>{selected.email}</span></div><div className="pt-inbox__head-actions">{!readOnly && detailState === "ready" && <Button ref={replyRef} variant="brand" leadingIcon={hasDraft(draft) || selected.hasDraft ? "pencil" : "message"} disabled={pending} onClick={openComposer}>{hasDraft(draft) || selected.hasDraft ? "Edit draft" : "Reply"}</Button>}{actions.length > 0 && detailState === "ready" && <Menu aria-label="Conversation actions" trigger={<IconButton ref={actionsRef} icon="more-vertical" label="Conversation actions" disabled={pending} />} items={actions} />}</div></header>
        <div className="pt-inbox__thread" tabIndex={0} aria-label={`Messages with ${selected.name}`}>
          {detailState === "loading" ? <div aria-busy="true"><p role="status">Loading conversation</p><Skeleton lines={6} /></div> : detailState === "error" ? <EmptyState variant="error" title="Conversation could not load" description={detailErrorText ?? "Your saved draft is preserved. Try again."} action={onDetailRetry && <Button onClick={onDetailRetry}>Try again</Button>} /> : <>
          {messages.length === 0 && <p className="pt-inbox__empty-history">No messages yet. {readOnly ? "Messages will appear here." : "Write the first message below."}</p>}
          {messages.map((message)=><article className="pt-inbox__message" key={message.id} aria-label={message.subject}><header><Avatar name={message.fromName} tone={message.direction === "in" ? "person" : "work"} size="sm" aria-hidden="true" /><div className="pt-inbox__message-identity"><strong>{message.fromName}</strong><span className="pt-inbox__message-meta">To {message.toName}</span></div><span className="pt-inbox__message-meta"><DateText value={message.at} withTime /></span></header><h2>{message.subject}</h2>{message.direction === "out" && <p className="pt-inbox__author">Sent by {message.sentBy ? `${message.sentBy.name}${message.sentBy.email ? ` · ${message.sentBy.email}` : ""}` : "Agency sender not recorded"}</p>}<p className="pt-inbox__body">{message.body}</p>{Boolean(message.attachments?.length) && <ul className="pt-inbox__attachments" aria-label="Message attachments">{message.attachments?.map((attachment)=><li key={attachment.id}><Icon name="paperclip" size="sm" /><span className="pt-inbox__attachment-name">{attachment.name}</span></li>)}</ul>}</article>)}
          {composing && !readOnly && <form ref={composeRef} className="pt-inbox__compose" aria-label="New message" aria-busy={pending || undefined} onSubmit={send} onKeyDown={(event)=>{if(event.key === "Escape" && !pending && !confirmation && !replacement){event.preventDefault();void closeComposer();}}}>
            <header className="pt-inbox__compose-head"><strong>New message</strong><IconButton icon="x" label="Close new message" variant="outline" size="sm" disabled={pending} onClick={()=>void closeComposer()} /></header>
            <div className="pt-inbox__fields"><div className="pt-inbox__address"><span>From</span><strong>{sender.name}{sender.email ? ` · ${sender.email}` : ""}<span>{sender.agencyName}</span></strong></div><div className="pt-inbox__address"><span>To</span><strong>{selected.name}<span>{selected.email}</span></strong></div><TextField ref={subjectRef} label="Subject" placeholder="Add a subject" value={draft.subject} onValueChange={(subject)=>edit({subject})} disabled={pending} required /><TextArea label="Message" placeholder="Write your message..." rows={8} value={draft.body} onValueChange={(body)=>edit({body})} disabled={pending} required />
              {draft.attachments.length > 0 && <ul className="pt-inbox__attachments" aria-label="Draft attachments">{draft.attachments.map((attachment)=><li key={attachment.id}><Icon name="paperclip" size="sm" /><span className="pt-inbox__attachment-name">{attachment.name}</span><IconButton icon="x" label={`Remove attachment ${attachment.name}`} size="xs" variant="ghost" disabled={pending} onClick={()=>edit({attachments:draft.attachments.filter((item)=>item.id !== attachment.id)})} /></li>)}</ul>}
              {actionError && <p className="pt-inbox__error" role="alert">{actionError}</p>}
            </div>
            <footer className="pt-inbox__compose-foot"><Button type="submit" variant="primary" leadingIcon="send" loading={pending} disabled={blocked || !draft.subject.trim() || !draft.body.trim()}>Send</Button><input ref={uploadRef} type="file" multiple hidden aria-label="Attach files" disabled={pending} onChange={(event)=>{const files = Array.from(event.target.files ?? []);edit({attachments:[...draft.attachments,...files.map((file)=>({id:globalThis.crypto.randomUUID(),name:file.name,sizeBytes:file.size,mime:file.type,file}))]});event.target.value="";}} /><IconButton icon="upload" label="Upload attachment" disabled={pending} onClick={()=>uploadRef.current?.click()} />{templates.length > 0 && <Menu aria-label="Message templates" trigger={<Button ref={templateRef} leadingIcon="message" disabled={pending}>Template</Button>} items={templates.map((template)=>({id:template.id,label:template.name,onSelect:()=>hasDraft(draft) ? setReplacement(template) : edit({subject:template.subject,body:template.body})}))} />}<span className="pt-inbox__foot-spacer" /><IconButton ref={discardRef} icon="trash" label="Discard draft" disabled={pending} onClick={()=>{setConfirmError(undefined);setConfirmation("discard");}} /></footer>
          </form>}
          {notice && <p role="status">{notice}</p>}{actionError && !composing && <p className="pt-inbox__error" role="alert">{actionError}</p>}
          </>}
        </div></> : <div className="pt-inbox__welcome">{illustrationSrc && <img src={illustrationSrc} alt="" className="pt-inbox__illustration" />}<h2>Start a conversation</h2><p>Select a conversation or start one with a customer.</p>{!readOnly && <Button variant="brand" leadingIcon="plus" disabled={pending} onClick={openPicker}>Start conversation</Button>}</div>}
      </div>
    </div>
    <Modal open={picker} onOpenChange={setPicker} title="Start a conversation" description={`${formatters().number(contacts.length)} available customers`} onCloseAutoFocus={(event)=>{if(composing && subjectRef.current?.isConnected){event.preventDefault();subjectRef.current.focus();}}} busy={pending} footer={<><Button disabled={pending} onClick={()=>setPicker(false)}>Cancel</Button><Button variant="primary" disabled={!contactId} loading={pending} onClick={()=>void create()}>Start conversation</Button></>}>
      <div ref={setPickerElement} className="pt-inbox__picker"><SearchField value={contactQuery} onValueChange={(value)=>{setContactQuery(value);setContactPage(0);setContactId(undefined);}} placeholder="Search customers" disabled={pending} shortcut="" /><div className="pt-inbox__choices" role="listbox" aria-label="Customers" aria-activedescendant={contactId ? `${id}-${contactId}` : undefined}>
      {visibleContacts.map((contact,index)=><button type="button" role="option" id={`${id}-${contact.id}`} aria-selected={contactId === contact.id} tabIndex={contactId === contact.id || !visibleContacts.some((item)=>item.id === contactId) && index === 0 ? 0 : -1} key={contact.id} disabled={pending} className="pt-inbox__choice" onClick={()=>setContactId(contact.id)} onKeyDown={(event)=>{if(["ArrowDown","ArrowUp","Home","End"].includes(event.key)){event.preventDefault();const next = event.key === "Home" ? 0 : event.key === "End" ? visibleContacts.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + visibleContacts.length) % visibleContacts.length;const target=visibleContacts[next];if(target){setContactId(target.id);document.getElementById(`${id}-${target.id}`)?.focus();}}}}><Avatar name={contact.name} tone="person" size="sm" aria-hidden="true" /><span className="pt-inbox__choice-copy"><strong>{contact.name}</strong><span className="pt-inbox__choice-meta">{[contact.code,contact.location].filter(Boolean).join(" · ") || contact.email}</span></span>{contactId === contact.id && <Icon name="check" size="md" />}</button>)}
      </div>{matchingContacts.length === 0 && <p role="status">{contacts.length === 0 ? "No available customer contacts. Customer contacts with an email address will appear here." : "No customers found. Try another search."}</p>}{pages > 1 && <div className="pt-inbox__picker-pages"><Button size="xs" disabled={pending || page === 0} onClick={()=>{setContactPage(page - 1);setContactId(undefined);}}>Previous</Button><span>Page {formatters().number(page + 1)} of {formatters().number(pages)}</span><Button size="xs" disabled={pending || page + 1 === pages} onClick={()=>{setContactPage(page + 1);setContactId(undefined);}}>Next</Button></div>}{pickerError && <p className="pt-inbox__error" role="alert">{pickerError}</p>}</div>
    </Modal>
    <ConfirmDialog open={Boolean(confirmation)} onOpenChange={(open)=>{if(!open)setConfirmation(undefined);}} title={confirmation === "delete" ? "Delete this conversation?" : "Discard this draft?"} description={confirmation === "delete" ? "The conversation and its drafts will be removed from this workspace. This does not delete the customer or recall delivered mail." : "The unsent subject, message and attachments will be removed. Sent messages stay in the conversation."} confirmLabel={confirmation === "delete" ? "Delete conversation" : "Discard draft"} onConfirm={confirm} onCloseAutoFocus={confirmFocus}>{confirmError && <p role="alert" className="pt-inbox__error">{confirmError}</p>}</ConfirmDialog>
    <ConfirmDialog open={Boolean(replacement)} onOpenChange={(open)=>{if(!open)setReplacement(undefined);}} title="Replace this draft with a template?" description="The subject and message will be replaced. Your attachments stay saved." confirmLabel="Use template" tone="primary" onCloseAutoFocus={(event)=>{if(templateRef.current?.isConnected){event.preventDefault();templateRef.current.focus();}}} onConfirm={()=>{if(replacement){edit({subject:replacement.subject,body:replacement.body});setReplacement(undefined);}}} />
  </section>;
}
