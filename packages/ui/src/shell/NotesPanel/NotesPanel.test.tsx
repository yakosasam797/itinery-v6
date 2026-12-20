import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "../AppShell/AppShell";
import { NotesPanel } from "./NotesPanel";

describe("NotesPanel", () => {
  it("lists notes and adds a note through the composer", async () => {
    const onAdd = vi.fn();
    render(
      <NotesPanel
        open
        onOpenChange={vi.fn()}
        title="Vendor notes"
        notes={[{ id: "1", author: "Priya Nair", at: "Yesterday", body: "Confirm MAP rates." }]}
        onAdd={onAdd}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Vendor notes" })).toBeInTheDocument();
    expect(screen.getByText("Priya Nair · Yesterday")).toBeInTheDocument();

    const add = screen.getByRole("button", { name: "Add note" });
    expect(add).toBeDisabled();
    await userEvent.type(screen.getByLabelText("New note"), "  Call the hotel  ");
    await userEvent.click(add);
    expect(onAdd).toHaveBeenCalledWith("Call the hotel");
    expect(screen.getByLabelText("New note")).toHaveValue("");
    expect(add).toBeDisabled();
  });

  it("groups days and opens a single composer on demand", async () => {
    const onAdd = vi.fn();
    render(<NotesPanel open onOpenChange={vi.fn()} title="Module notes" variant="timeline" notes={[{id:"1",author:"Priya",at:"2026-09-24T16:05:00+05:30",body:"Rates confirmed"},{id:"2",author:"Anjali",at:"2026-09-24T17:05:00+05:30",body:"Contract signed"}]} onAdd={onAdd} />);
    expect(document.querySelectorAll(".pt-notes-panel__day")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button",{name:"Write note"}));
    expect(screen.queryByRole("button",{name:"Write note"})).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("New note"),"Confirm transport");
    await userEvent.click(screen.getByRole("button",{name:"Add note"}));
    expect(onAdd).toHaveBeenCalledWith("Confirm transport");
    expect(screen.getByRole("button",{name:"Write note"})).toBeInTheDocument();
  });

  it("does not invent a time for civil-date notes", () => {
    render(<NotesPanel open onOpenChange={vi.fn()} title="Module notes" variant="timeline" notes={[{id:"1",author:"Priya",at:"2026-09-24",body:"Legacy note"}]} />);
    expect(screen.getByText("Priya · Time not recorded")).toBeInTheDocument();
    expect(document.querySelectorAll(".pt-notes-panel__day")).toHaveLength(1);
  });

  it("replaces only the workspace, preserving the page state and shell navigation", async () => {
    function Example() {
      const [open,setOpen]=useState(false);
      return <AppShell activeNavId="home" account={{name:"Priya"}} navGroups={[{id:"main",items:[{id:"home",label:"Home",icon:"home",href:"/home"}]}]} breadcrumbs={[{label:"Home"}]} notes={{label:"Module notes",onOpen:()=>setOpen(true)}}><input aria-label="Page draft" defaultValue="Unsaved draft" /><NotesPanel open={open} onOpenChange={setOpen} title="Module notes" notes={[]} variant="cards" linkedRecords={[{id:"1",title:"A linked record",href:"/record"}]} /></AppShell>;
    }
    render(<Example />);
    await userEvent.click(screen.getByRole("button",{name:"Module notes"}));
    const dialog=screen.getByRole("dialog",{name:"Module notes"});
    expect(dialog.closest(".pt-shell__scroll")).toHaveClass("pt-shell__scroll");
    expect(screen.getByRole("link",{name:"Home"})).toBeVisible();
    expect(document.querySelector(".pt-shell__content")).toHaveProperty("inert",true);
    await userEvent.click(screen.getByRole("button",{name:"Close notes"}));
    expect(document.querySelector<HTMLElement>(".pt-shell__content")?.inert).not.toBe(true);
    expect(screen.getByLabelText("Page draft")).toHaveValue("Unsaved draft");
  });

  it("shows the empty state and no composer without onAdd", () => {
    render(<NotesPanel open onOpenChange={vi.fn()} title="Module notes" notes={[]} />);
    expect(screen.getByText("No notes yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Write note" })).not.toBeInTheDocument();
  });
  it.each(["list", "cards", "timeline", "compact"] as const)("returns keyboard focus to the opener in %s", async (variant) => {
    function NotesExample() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>Open notes</button><NotesPanel open={open} onOpenChange={setOpen} title="Module notes" notes={[]} variant={variant} /></>;
    }
    const user = userEvent.setup();
    render(<NotesExample />);
    const opener = screen.getByRole("button", {name:"Open notes"});
    opener.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog", {name:"Module notes"})).toBeInTheDocument();
    await user.click(screen.getByRole("button", {name:"Close notes"}));
    await waitFor(() => expect(opener).toHaveFocus());
    await user.keyboard("{Enter}");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(opener).toHaveFocus());
  });

});
