import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InboxWorkspace } from "./InboxWorkspace";
import type { InboxConversation, InboxDraft, InboxMessage, InboxWorkspaceProps } from "./InboxWorkspace";
const contacts = [{id:"alice",name:"Alice Fernandes",email:"alice@example.com",code:"CG-ALICE",location:"Kochi"},{id:"bob",name:"Bob Jain",email:"bob@example.com",code:"CG-BOB",location:"Mumbai"}];
const rows: InboxConversation[] = contacts.map((contact,index)=>({...contact,preview:"Travel dates",at:"2026-10-13T10:00:00+05:30",unread:index===0,hasAttachments:index===0,messageCount:index===0?2:1}));
const messages: InboxMessage[] = [{id:"in",direction:"in",fromName:contacts[0]!.name,toName:"Paryatech Travel",subject:"Travel dates",body:"Please confirm our dates.",at:rows[0]!.at},{id:"out",direction:"out",fromName:"Paryatech Travel",toName:contacts[0]!.name,subject:"Date confirmation",body:"The requested dates are noted.",at:rows[0]!.at,sentBy:{name:"Anjali Menon",email:"anjali@example.com"}}];
const empty: InboxDraft = {subject:"",body:"",attachments:[]};
const filled: InboxDraft = {subject:"Next steps",body:"Please confirm your dates.",attachments:[]};
function Harness({draft:initialDraft, ...props}: Partial<InboxWorkspaceProps> = {}) {
  const [selectedId,setSelectedId]=useState<string | undefined>("alice");
  const [draft,setDraft]=useState(initialDraft ?? empty);
  const [conversations,setConversations]=useState(rows);
  return <InboxWorkspace conversations={conversations} contacts={contacts} selectedId={selectedId} messages={messages} draft={draft} sender={{name:"Rishi Charan",email:"rishi@example.com",agencyName:"Paryatech Travel"}}
    onSelect={setSelectedId} onDraftChange={setDraft} onCreate={async(id)=>id} onSend={async()=>{setDraft(empty);}}
    onDiscardDraft={async()=>{setDraft(empty);}} onDeleteConversation={async()=>{setConversations((items)=>items.filter((row)=>row.id !== selectedId));setSelectedId(undefined);}} canDeleteConversation {...props} />;
}
const open = async () => userEvent.click(screen.getByRole("button",{name:"Reply"}));
describe("InboxWorkspace",()=>{
it("keeps deletion confirmation mounted through early provider selection removal, then focuses enabled Add", async () => {
  let resolveDelete!: () => void;
  const deletion = new Promise<void>((resolve) => {resolveDelete=resolve;});
  function EarlyDeleteProvider() {
    const [selectedId,setSelectedId] = useState<string | undefined>("alice");
    const [conversations,setConversations] = useState(rows);
    return <InboxWorkspace conversations={conversations} contacts={contacts} selectedId={selectedId} messages={messages} draft={empty}
      sender={{name:"Rishi Charan",agencyName:"Paryatech Travel"}} canDeleteConversation onSelect={setSelectedId}
      onCreate={async(id)=>id} onDraftChange={()=>{}} onSend={async()=>{}} onDiscardDraft={async()=>{}}
      onDeleteConversation={async()=>{setConversations((items)=>items.filter((row)=>row.id !== selectedId));setSelectedId(undefined);await deletion;}} />;
  }
  render(<EarlyDeleteProvider />);
  await userEvent.click(screen.getByRole("button",{name:"Conversation actions"}));
  await userEvent.click(screen.getByRole("menuitem",{name:"Delete conversation"}));
  await userEvent.click(screen.getByRole("button",{name:"Delete conversation"}));
  await waitFor(()=>expect(screen.getByRole("list",{name:"Conversation list",hidden:true}).children).toHaveLength(1));
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  expect(within(screen.getByRole("alertdialog")).getByRole("button",{name:"Cancel"})).toBeDisabled();
  expect(screen.getByRole("button",{name:"Add conversation",hidden:true})).toBeDisabled();
  resolveDelete();
  await waitFor(()=>expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  await waitFor(()=>expect(screen.getByRole("button",{name:"Add conversation"})).toHaveFocus());
});


  it("preserves full selected history when unread filter hides its contact",async()=>{
    render(<Harness />);
    await userEvent.click(screen.getByRole("button",{name:"Read 1"}));
    const list=screen.getByRole("list",{name:"Conversation list"});
    expect(list.children).toHaveLength(1);
    expect(within(list).queryByText("Alice Fernandes")).not.toBeInTheDocument();
    expect(screen.getByText("Please confirm our dates.")).toBeInTheDocument();
    expect(screen.getByText("The requested dates are noted.")).toBeInTheDocument();
    expect(screen.getByText("Sent by Anjali Menon · anjali@example.com")).toBeInTheDocument();
  });
  it("opens blank inline composition with the subject focused and both sender identities",async()=>{
    render(<Harness />);await open();
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveFocus();
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveValue("");
    expect(screen.getByRole("textbox",{name:"Message"})).toHaveValue("");
    const compose=screen.getByRole("form",{name:"New message"});
    expect(within(compose).getByText("Rishi Charan · rishi@example.com")).toBeInTheDocument();
    expect(within(compose).getByText("Paryatech Travel")).toBeInTheDocument();
    expect(within(compose).getByRole("button",{name:"Send"})).toBeDisabled();
  });
  it("closes and explicitly resumes a saved draft",async()=>{
    render(<Harness />);await open();
    await userEvent.type(screen.getByRole("textbox",{name:"Subject"}),"Dates");
    await userEvent.type(screen.getByRole("textbox",{name:"Message"}),"December dates");
    await userEvent.click(screen.getByRole("button",{name:"Close new message"}));
    expect(screen.queryByRole("form",{name:"New message"})).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveValue("Dates");
    expect(screen.getByRole("textbox",{name:"Message"})).toHaveValue("December dates");
  });
  it("retains composition and shows errors if saving before close or switch fails",async()=>{
    const onSelect=vi.fn().mockRejectedValue(new Error("Draft could not save"));
    render(<Harness onSelect={onSelect} draft={filled} />);
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    await userEvent.click(screen.getByRole("button",{name:"Close new message"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Draft could not save");
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveValue("Next steps");
    await userEvent.click(within(screen.getByRole("list",{name:"Conversation list"})).getByRole("button",{name:/Bob Jain/}));
    expect(onSelect).toHaveBeenLastCalledWith("bob");
    expect(screen.getByRole("textbox",{name:"Message"})).toHaveValue(filled.body);
  });
  it("awaits create, selects existing contact and opens its blank composer",async()=>{
    let resolve!: (id:string)=>void;
    const onCreate=vi.fn(()=>new Promise<string>((done)=>{resolve=done;}));
    render(<Harness onCreate={onCreate} />);
    await userEvent.click(screen.getByRole("button",{name:"Add conversation"}));
    await userEvent.click(screen.getByRole("option",{name:/Bob Jain/}));
    await userEvent.click(screen.getByRole("button",{name:"Start conversation"}));
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy","true");
    expect(onCreate).toHaveBeenCalledExactlyOnceWith("bob");
    resolve("bob");
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveFocus();
    expect(within(screen.getByRole("form",{name:"New message"})).getByText("Bob Jain")).toBeInTheDocument();
  });
  it("supports customer search and arrow selection, handles failed creation inside the picker",async()=>{
    render(<Harness onCreate={async()=>{throw new Error("Customer no longer accessible");}} />);
    await userEvent.click(screen.getByRole("button",{name:"Add conversation"}));
    await userEvent.type(screen.getByRole("searchbox",{name:"Search customers"}),"Kochi");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    const choice=screen.getByRole("option",{name:/Alice Fernandes/});choice.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(choice).toHaveAttribute("aria-selected","true");
    await userEvent.click(screen.getByRole("button",{name:"Start conversation"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Customer no longer accessible");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    screen.getByRole("searchbox",{name:"Search customers"}).focus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("searchbox",{name:"Search customers"})).toHaveValue("");
    await userEvent.keyboard("{Escape}");
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button",{name:"Add conversation"})).toHaveFocus();
  });
  it("preserves the draft on send rejection and locks duplicate send",async()=>{
    let reject!: (error:Error)=>void;
    const onSend=vi.fn(()=>new Promise<void>((_,fail)=>{reject=fail;}));
    render(<Harness draft={filled} onSend={onSend} />);
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    const send=screen.getByRole("button",{name:"Send"});await userEvent.click(send);
    expect(screen.getByRole("textbox",{name:"Subject"})).toBeDisabled();
    fireEvent.submit(screen.getByRole("form",{name:"New message"}));
    expect(onSend).toHaveBeenCalledTimes(1);
    reject(new Error("Provider unavailable"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Provider unavailable");
    expect(screen.getByRole("textbox",{name:"Message"})).toHaveValue(filled.body);
  });
  it("confirms discard, preserves cancel and restores connected focus",async()=>{
    render(<Harness draft={filled} />);
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    await userEvent.click(screen.getByRole("button",{name:"Discard draft"}));
    await userEvent.click(screen.getByRole("button",{name:"Cancel"}));
    await waitFor(()=>expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveValue(filled.subject);
    expect(screen.getByRole("button",{name:"Discard draft"})).toHaveFocus();
    await userEvent.click(screen.getByRole("button",{name:"Discard draft"}));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button",{name:"Discard draft"}));
    await waitFor(()=>expect(screen.queryByRole("form",{name:"New message"})).not.toBeInTheDocument());
    expect(screen.getByRole("button",{name:"Reply"})).toHaveFocus();
    expect(screen.getByText("Please confirm our dates.")).toBeInTheDocument();
  });
  it("keeps a failed destructive confirmation visible and retryable without logging handled errors",async()=>{
    const errorLog=vi.spyOn(console,"error").mockImplementation(()=>{});
    render(<Harness draft={filled} onDiscardDraft={async()=>{throw new Error("Draft could not be discarded");}} />);
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    await userEvent.click(screen.getByRole("button",{name:"Discard draft"}));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button",{name:"Discard draft"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Draft could not be discarded");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("textbox",{name:"Subject",hidden:true})).toHaveValue(filled.subject);
    expect(errorLog).not.toHaveBeenCalled();errorLog.mockRestore();
  });
  it("retains failed deletion data and returns Cancel focus to its connected action trigger", async()=>{
    const onDelete=vi.fn(async()=>{throw new Error("Conversation could not be deleted");});
    render(<Harness onDeleteConversation={onDelete} />);
    await userEvent.click(screen.getByRole("button",{name:"Conversation actions"}));
    await userEvent.click(screen.getByRole("menuitem",{name:"Delete conversation"}));
    await userEvent.click(screen.getByRole("button",{name:"Delete conversation"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Conversation could not be deleted");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("list",{name:"Conversation list",hidden:true}).children).toHaveLength(2);
    await userEvent.click(screen.getByRole("button",{name:"Cancel"}));
    await waitFor(()=>expect(screen.getByRole("button",{name:"Conversation actions"})).toHaveFocus());
    expect(screen.getByText("Please confirm our dates.")).toBeInTheDocument();
  });
  it("removes private confirmation and data when access is revoked during pending deletion", async()=>{
    let resolveDelete!:()=>void;
    const deletion=new Promise<void>((resolve)=>{resolveDelete=resolve;});
    const {rerender}=render(<Harness onDeleteConversation={()=>deletion} />);
    await userEvent.click(screen.getByRole("button",{name:"Conversation actions"}));
    await userEvent.click(screen.getByRole("menuitem",{name:"Delete conversation"}));
    await userEvent.click(screen.getByRole("button",{name:"Delete conversation"}));
    rerender(<Harness state="no-access" onDeleteConversation={()=>deletion} />);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Please confirm our dates.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Add conversation"})).not.toBeInTheDocument();
    resolveDelete();
    await waitFor(()=>expect(screen.getByText("Inbox access unavailable")).toBeInTheDocument());
    expect(screen.queryByRole("button",{name:"Add conversation"})).not.toBeInTheDocument();
  });
  it("gates conversation deletion separately and confirms before removing collection",async()=>{
    const {rerender}=render(<Harness canDeleteConversation={false} />);
    expect(screen.queryByRole("button",{name:"Conversation actions"})).not.toBeInTheDocument();
    rerender(<Harness canDeleteConversation />);
    await userEvent.click(screen.getByRole("button",{name:"Conversation actions"}));
    await userEvent.click(screen.getByRole("menuitem",{name:"Delete conversation"}));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("This does not delete the customer or recall delivered mail");
    await userEvent.click(screen.getByRole("button",{name:"Cancel"}));
    expect(screen.getByRole("list",{name:"Conversation list"}).children).toHaveLength(2);
    await userEvent.click(screen.getByRole("button",{name:"Conversation actions"}));
    await userEvent.click(screen.getByRole("menuitem",{name:"Delete conversation"}));
    await userEvent.click(screen.getByRole("button",{name:"Delete conversation"}));
    await waitFor(()=>expect(screen.getByRole("list",{name:"Conversation list"}).children).toHaveLength(1));
    await waitFor(()=>expect(screen.getByRole("button",{name:"Add conversation"})).toHaveFocus());
  });
  it("hides private data in loading/error/no-access and closes authoring on read-only change",async()=>{
    const {rerender}=render(<Harness />);await open();
    rerender(<Harness readOnly />);
    expect(screen.queryByRole("form",{name:"New message"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Add conversation"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Reply"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Conversation actions"})).not.toBeInTheDocument();
    expect(screen.getByText("Please confirm our dates.")).toBeInTheDocument();
    for(const state of ["loading","error","no-access"] as const){rerender(<Harness state={state} />);expect(screen.queryByText("Please confirm our dates.")).not.toBeInTheDocument();expect(screen.queryByText("Alice Fernandes")).not.toBeInTheDocument();}
  });
  it("hides stale history and draft during detail loading and error",async()=>{
    const {rerender}=render(<Harness draft={filled} detailState="loading" />);
    expect(screen.queryByText(messages[0]!.body)).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Edit draft"})).not.toBeInTheDocument();
    const retry=vi.fn();rerender(<Harness detailState="error" onDetailRetry={retry} />);
    await userEvent.click(screen.getByRole("button",{name:"Try again"}));expect(retry).toHaveBeenCalledOnce();
  });
  it("uploads named File objects and confirms template replacement without removing attachments",async()=>{
    const file = new File(["outline"],"outline.txt",{type:"text/plain"});
    render(<Harness draft={filled} templates={[{id:"dates",name:"Confirm dates",subject:"Travel dates",body:"Confirm your dates."}]} />);
    await userEvent.click(screen.getByRole("button",{name:"Edit draft"}));
    await userEvent.upload(screen.getByLabelText("Attach files"),file);
    expect(within(screen.getByRole("list",{name:"Draft attachments"})).getByText(file.name)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Template"}));
    await userEvent.click(screen.getByRole("menuitem",{name:"Confirm dates"}));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Use template"}));
    expect(screen.getByRole("textbox",{name:"Subject"})).toHaveValue("Travel dates");
    expect(within(screen.getByRole("list",{name:"Draft attachments"})).getByText(file.name)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:`Remove attachment ${file.name}`}));
    expect(screen.queryByRole("list",{name:"Draft attachments"})).not.toBeInTheDocument();
  });
  it("paginates the bounded picker and clears a previous-page selection before creating", async()=>{
    const many=[...contacts,...Array.from({length:3},(_,index)=>({id:`contact-${index}`,name:`Customer ${index}`,email:`customer-${index}@example.com`}))];
    const onCreate=vi.fn(async(id:string)=>id);
    render(<Harness contacts={many} onCreate={onCreate} />);
    await userEvent.click(screen.getByRole("button",{name:"Add conversation"}));
    expect(screen.getAllByRole("option")).toHaveLength(4);
    await userEvent.click(screen.getByRole("option",{name:/Alice Fernandes/}));
    await userEvent.click(screen.getByRole("button",{name:"Next"}));
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("button",{name:"Start conversation"})).toBeDisabled();
    expect(screen.getByRole("button",{name:"Next"})).toBeDisabled();
    await userEvent.click(screen.getByRole("option",{name:/Customer 2/}));
    await userEvent.click(screen.getByRole("button",{name:"Start conversation"}));
    expect(onCreate).toHaveBeenCalledExactlyOnceWith("contact-2");
  });
  it("does not fabricate sending-member attribution for historical outgoing messages",()=>{
    render(<Harness messages={[{...messages[1]!,sentBy:undefined}]} />);
    expect(screen.getByText("Sent by Agency sender not recorded")).toBeInTheDocument();
    expect(screen.queryByText("Sent by Rishi Charan")).not.toBeInTheDocument();
  });
});
