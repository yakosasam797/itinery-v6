import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { Icon } from "../../icons";
import { IconButton } from "../../primitives";
import { Menu } from "../Menu/Menu";
import { Sheet } from "../Sheet/Sheet";

function Harness({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Edit vendor
      </button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
        }}
        title="Edit vendor"
        description="Update the vendor profile."
        size="lg"
        nav={[
          { id: "identity", label: "Identity" },
          { id: "contact", label: "Primary contact" },
        ]}
        footer={<button type="button">Save changes</button>}
      >
        <section id="identity">
          <label>
            Vendor name <input defaultValue="Trailmakers" />
          </label>
        </section>
        <section id="contact">Contact fields</section>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("uses the whole heading as a keyboard menu while preserving canonical dialog names, drafts and focus", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    function QueryTitleHarness() {
      const [type, setType] = useState("trip");
      const title = `New ${type} query`;
      return <Modal open onOpenChange={onOpenChange} title={title} description="Capture the customer's request."
        titleContent={<Menu trigger={<button type="button">{title}<Icon name="chevron-down" /></button>} items={[
          { id: "flight", label: "Flight query", onSelect: () => setType("flight") },
        ]} />}>
        <label>Destination <input defaultValue="Singapore" /></label>
      </Modal>;
    }
    render(<QueryTitleHarness />);
    expect(screen.getByRole("dialog", { name: "New trip query" })).toHaveAccessibleDescription("Capture the customer's request.");
    const heading = screen.getByRole("heading", { level: 2, name: "New trip query" });
    const trigger = screen.getByRole("button", { name: "New trip query" });
    expect(heading).toContainElement(trigger);
    await user.clear(screen.getByLabelText("Destination"));
    await user.type(screen.getByLabelText("Destination"), "Delhi");
    await user.keyboard("{Shift>}{Tab}{Tab}{/Shift}");
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menuitem", { name: "Flight query" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "New trip query" })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog", { name: "New flight query" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "New flight query" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New flight query" })).toHaveFocus();
    expect(screen.getByLabelText("Destination")).toHaveValue("Delhi");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("operates a title menu without adding controls to the dialog name or losing form values", async () => {
    const user = userEvent.setup();
    function QueryHarness() {
      const [type, setType] = useState("Trip");
      return <Modal open onOpenChange={() => {}} title={`${type} query`} description="Capture the customer's request."
        titleAction={<Menu trigger={<IconButton icon="chevron-down" label="Change query type" />} items={[
          { id: "flight", label: "Flight query", onSelect: () => setType("Flight") },
        ]} />}>
        <label>Destination <input defaultValue="Singapore" /></label>
      </Modal>;
    }
    render(<QueryHarness />);
    expect(screen.getByRole("dialog", { name: "Trip query" })).toHaveAccessibleDescription("Capture the customer's request.");
    expect(screen.getByRole("heading", { level: 2, name: "Trip query" })).toHaveTextContent("Trip query");
    await user.clear(screen.getByLabelText("Destination"));
    await user.type(screen.getByLabelText("Destination"), "Delhi");
    await user.click(screen.getByRole("button", { name: "Change query type" }));
    await user.click(screen.getByRole("menuitem", { name: "Flight query" }));
    expect(screen.getByRole("dialog", { name: "Flight query" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Flight query" })).toBeInTheDocument();
    expect(screen.getByLabelText("Destination")).toHaveValue("Delhi");
    expect(screen.getByRole("button", { name: "Change query type" })).toHaveFocus();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("keeps the title and description accessible with staged query context", () => {
    render(
      <Modal open onOpenChange={() => {}} size="form" eyebrow="NEW QUERY" title="Select a query type" description="Choose the service the customer needs.">
        Query choices
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Select a query type" });
    expect(dialog).toHaveClass("pt-modal--form");
    expect(dialog).toHaveAccessibleDescription("Choose the service the customer needs.");
    expect(screen.getByText("NEW QUERY")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Select a query type" })).toBeInTheDocument();
  });

  it("omits staged query context and keeps the default medium size", () => {
    render(<Modal open onOpenChange={() => {}} title="Edit contact" description="Update the primary contact.">Contact fields</Modal>);
    expect(screen.getByRole("dialog", { name: "Edit contact" })).toHaveClass("pt-modal--md");
    expect(document.querySelector(".pt-overlay-head__eyebrow")).not.toBeInTheDocument();
    expect(document.querySelector(".pt-modal__title-row")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Edit contact" })).not.toHaveAttribute("aria-label");
  });

  it("guards the staged query close controls while busy", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Modal open busy onOpenChange={onOpenChange} size="form" eyebrow="NEW QUERY" title="Select a query type" description="Choose the service the customer needs.">Query choices</Modal>);
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    await user.keyboard("{Escape}");
    await user.click(document.querySelector<HTMLElement>(".pt-modal-overlay")!);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Select a query type" })).toHaveAttribute("aria-busy", "true");
  });

  it("opens with title, description, nav and footer, focusing the first field", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Edit vendor" }));

    const dialog = screen.getByRole("dialog", { name: "Edit vendor" });
    expect(dialog).toHaveAccessibleDescription("Update the vendor profile.");
    expect(screen.getByRole("navigation", { name: "Edit vendor sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Identity" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.getByLabelText("Vendor name")).toHaveFocus();
  });

  it("marks the clicked section current", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Edit vendor" }));
    await user.click(screen.getByRole("button", { name: "Primary contact" }));
    expect(screen.getByRole("button", { name: "Primary contact" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Identity" })).not.toHaveAttribute("aria-current");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Harness onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole("button", { name: "Edit vendor" });
    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes from the close button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Edit vendor" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Sheet", () => {
  it("renders a labelled dialog and closes on Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Sheet open onOpenChange={onOpenChange} title="New rate card" footer={<button type="button">Create</button>}>
        Body
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "New rate card" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});


describe("Modal intentional close destination", () => {
  it("respects a workflow destination and retains default opener restoration on later cancellation", async () => {
    function Workflow() {
      const [open,setOpen]=useState(false);
      const [done,setDone]=useState(false);
      return <><button onClick={()=>{setDone(false);setOpen(true);}}>Pick contact</button><input aria-label="New subject" />
        <Modal open={open} onOpenChange={setOpen} title="Pick contact" description="Choose a contact."
          onCloseAutoFocus={(event)=>{if(done){event.preventDefault();screen.getByLabelText("New subject").focus();}}}
          footer={<button onClick={()=>{setDone(true);setOpen(false);}}>Continue</button>}><input aria-label="Search contacts" /></Modal></>;
    }
    render(<Workflow />);
    await userEvent.click(screen.getByRole("button",{name:"Pick contact"}));
    await userEvent.click(screen.getByRole("button",{name:"Continue"}));
    await waitFor(()=>expect(screen.getByLabelText("New subject")).toHaveFocus());
    await userEvent.click(screen.getByRole("button",{name:"Pick contact"}));
    await userEvent.keyboard("{Escape}");
    await waitFor(()=>expect(screen.getByRole("button",{name:"Pick contact"})).toHaveFocus());
  });
});
