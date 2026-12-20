import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "../Sidebar/Sidebar";
import { ConfirmDialog } from "../../overlays";
import { OpenRecordsList, OpenRecordsSwitcher } from "./OpenRecordsList";
import type { OpenRecord } from "./OpenRecordsList";

const records: OpenRecord[] = [
  { id: "q1", title: "Goa honeymoon · Dec", icon: "queries", reference: "Q-1078", typeLabel: "Query", unsaved: true },
  { id: "b1", title: "Golden Triangle · Aug", icon: "bookings", reference: "BK-101", typeLabel: "Booking" },
];

describe("OpenRecordsList", () => {
  it("renders nav-item rows with full accessible names and marks the active one", async () => {
    const onSelect = vi.fn();
    render(<OpenRecordsList defaultExpanded records={records} activeId="b1" onSelect={onSelect} onClose={vi.fn()} />);
    const active = screen.getByRole("button", { name: "Booking BK-101, Golden Triangle · Aug" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveClass("pt-nav-item", "pt-nav-item--active");
    await userEvent.click(screen.getByRole("button", { name: "Query Q-1078, Goa honeymoon · Dec, unsaved changes" }));
    expect(onSelect).toHaveBeenCalledWith("q1");
  });

  it("collapses and expands from the header, keeping the count", async () => {
    const onExpandedChange = vi.fn();
    render(<OpenRecordsList records={records} activeId={null} onSelect={vi.fn()} onClose={vi.fn()} onExpandedChange={onExpandedChange} />);
    const toggle = screen.getByRole("button", { name: /^Open records(?: \d+)?$/, expanded: false });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("2");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(toggle.closest("section")).toHaveAttribute("data-expanded", "true");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Booking BK-101, Golden Triangle · Aug" })).not.toBeInTheDocument();
  });

  it("closes with the hover button, Delete or middle click and reorders with Alt+arrows", async () => {
    const onClose = vi.fn();
    const onReorder = vi.fn();
    render(<OpenRecordsList defaultExpanded records={records} activeId={null} onSelect={vi.fn()} onClose={onClose} onReorder={onReorder} />);
    await userEvent.click(screen.getByRole("button", { name: "Close Goa honeymoon · Dec" }));
    expect(onClose).toHaveBeenCalledWith("q1");
    const row = screen.getByRole("button", { name: "Booking BK-101, Golden Triangle · Aug" });
    row.focus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(onReorder).toHaveBeenCalledWith("b1", "q1");
    await userEvent.keyboard("{Delete}");
    expect(onClose).toHaveBeenCalledWith("b1");
  });

  it("starts collapsed even with an active record and keeps it closed when records change", () => {
    const { rerender } = render(<OpenRecordsList records={records} activeId="q1" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^Open records(?: \d+)?$/, expanded: false })).toHaveTextContent("2");
    expect(screen.queryByRole("button", { name: /Query Q-1078/ })).not.toBeInTheDocument();
    rerender(<OpenRecordsList records={[...records, { id: "c1", title: "Jain Family", icon: "customers" }]} activeId="c1" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^Open records(?: \d+)?$/, expanded: false })).toHaveTextContent("3");
    expect(screen.queryByRole("button", { name: "Jain Family" })).not.toBeInTheDocument();
  });

  it("reports controlled expansion and returns focus when a focused row is collapsed externally", async () => {
    const onExpandedChange = vi.fn();
    const { rerender } = render(<OpenRecordsList records={records} activeId="q1" onSelect={vi.fn()} onClose={vi.fn()} expanded onExpandedChange={onExpandedChange} />);
    await userEvent.click(screen.getByRole("button", { name: /^Open records(?: \d+)?$/ }));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: /Query Q-1078/ })).toBeInTheDocument();
    screen.getByRole("button", { name: /Query Q-1078/ }).focus();
    rerender(<OpenRecordsList records={records} activeId="q1" onSelect={vi.fn()} onClose={vi.fn()} expanded={false} onExpandedChange={onExpandedChange} />);
    expect(screen.getByRole("button", { name: /^Open records(?: \d+)?$/ })).toHaveFocus();
  });

  it("keeps focus on the remaining record after close and on the header after the last close", async () => {
    function WorkingSet() {
      const [open, setOpen] = useState(records);
      return <OpenRecordsList defaultExpanded records={open} activeId="q1" onSelect={vi.fn()} onClose={(id) => setOpen((items) => items.filter((item) => item.id !== id))} />;
    }
    render(<WorkingSet />);
    await userEvent.click(screen.getByRole("button", { name: "Close Goa honeymoon · Dec" }));
    const remaining = screen.getByRole("button", { name: "Booking BK-101, Golden Triangle · Aug" });
    expect(remaining).toHaveFocus();
    await userEvent.keyboard("{Delete}");
    expect(screen.getByRole("button", { name: /^Open records(?: \d+)?$/ })).toHaveFocus();
  });

  it("does not move focus or remove an unsaved record before its owner confirms close", async () => {
    const onClose = vi.fn();
    render(<OpenRecordsList defaultExpanded records={records} activeId="q1" onSelect={vi.fn()} onClose={onClose} />);
    const close = screen.getByRole("button", { name: "Close Goa honeymoon · Dec" });
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledWith("q1");
    expect(close).toHaveFocus();
    expect(screen.getByRole("button", { name: /Query Q-1078/ })).toBeInTheDocument();
    fireEvent(screen.getByRole("button", { name: /Query Q-1078/ }).closest("li")!, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("waits for a real unsaved confirmation to dismiss before focusing the next surviving record", async () => {
    let resolveConfirmation!: () => void;
    function WorkingSet() {
      const [open, setOpen] = useState(records);
      const [closing, setClosing] = useState<string | null>(null);
      return <>
        <OpenRecordsList defaultExpanded records={open} activeId={null} onSelect={vi.fn()} onClose={setClosing} />
        <ConfirmDialog open={closing !== null} onOpenChange={(next) => { if (!next) setClosing(null); }} title="Discard unsaved changes?" confirmLabel="Discard and close"
          onConfirm={() => { setOpen((items) => items.filter((item) => item.id !== closing)); return new Promise<void>((resolve) => { resolveConfirmation = resolve; }); }} />
      </>;
    }
    const { container } = render(<WorkingSet />);
    screen.getByRole("button", { name: /Query Q-1078/ }).focus();
    await userEvent.keyboard("{Delete}");
    const dialog = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await userEvent.click(screen.getByRole("button", { name: "Discard and close" }));
    expect(container.querySelector('[data-open-record="q1"]')).not.toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await act(async () => resolveConfirmation());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Booking BK-101, Golden Triangle · Aug" })).toHaveFocus());
  });

  it("keeps the unsaved record and restores its close opener when confirmation is cancelled", async () => {
    function WorkingSet() {
      const [closing, setClosing] = useState(false);
      return <><OpenRecordsList defaultExpanded records={records} activeId={null} onSelect={vi.fn()} onClose={() => setClosing(true)} />
        <ConfirmDialog open={closing} onOpenChange={setClosing} title="Discard changes?" confirmLabel="Discard" onConfirm={vi.fn()} /></>;
    }
    render(<WorkingSet />);
    const close = screen.getByRole("button", { name: "Close Goa honeymoon · Dec" });
    await userEvent.click(close);
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(close).toHaveFocus());
    expect(screen.getByRole("button", { name: /Query Q-1078/ })).toBeInTheDocument();
  });

  it("honors a deliberate focus destination after confirmed removal", async () => {
    function WorkingSet() {
      const [open, setOpen] = useState(records);
      const [closing, setClosing] = useState<string | null>(null);
      const confirmed = useRef(false);
      const destination = useRef<HTMLButtonElement>(null);
      useEffect(() => { if (confirmed.current && closing === null) destination.current?.focus(); }, [closing]);
      return <><button ref={destination}>Return to collection</button>
        <OpenRecordsList defaultExpanded records={open} activeId={null} onSelect={vi.fn()} onClose={setClosing} />
        <ConfirmDialog open={closing !== null} onOpenChange={(next) => { if (!next) setClosing(null); }} title="Discard changes?" confirmLabel="Discard"
          onConfirm={() => { confirmed.current = true; setOpen((items) => items.filter((item) => item.id !== closing)); }} /></>;
    }
    render(<WorkingSet />);
    await userEvent.click(screen.getByRole("button", { name: "Close Goa honeymoon · Dec" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Return to collection" })).toHaveFocus());
  });

  it("offers Close all from the section menu", async () => {
    const onCloseAll = vi.fn();
    render(<OpenRecordsList records={records} activeId={null} onSelect={vi.fn()} onClose={vi.fn()} onCloseAll={onCloseAll} />);
    await userEvent.click(screen.getByRole("button", { name: "Open records options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Close all" }));
    expect(onCloseAll).toHaveBeenCalled();
  });

  it("is one icon with a popover list in a collapsed sidebar", async () => {
    render(<Sidebar navGroups={[]} activeNavId="" collapsed openRecords={<OpenRecordsList records={records} activeId="q1" onSelect={vi.fn()} onClose={vi.fn()} />} />);
    const button = screen.getByRole("button", { name: "Open records, 2. Viewing Goa honeymoon · Dec" });
    await userEvent.click(button);
    expect(await screen.findByRole("dialog", { name: "Open records · 2" })).toBeInTheDocument();
  });

  it("renders inside the Sidebar slot between nav and footer", () => {
    const { container } = render(<Sidebar navGroups={[]} activeNavId="" onCollapsedChange={vi.fn()} openRecords={<OpenRecordsList records={records} activeId={null} onSelect={vi.fn()} onClose={vi.fn()} />} />);
    const slot = container.querySelector(".pt-sidebar__records");
    expect(container.querySelector(".pt-sidebar")).toHaveClass("pt-sidebar--with-records");
    expect(slot?.previousElementSibling?.tagName).toBe("NAV");
    expect(slot?.nextElementSibling).toHaveClass("pt-sidebar__foot");
  });
});

describe("OpenRecordsSwitcher", () => {
  it("opens a sheet and goes back to the module page", async () => {
    const onSelect = vi.fn();
    render(<OpenRecordsSwitcher records={records} activeId="q1" onSelect={onSelect} onClose={vi.fn()} home={{ label: "Queries", icon: "queries" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Open records, 2, unsaved changes" }));
    await userEvent.click(await screen.findByRole("button", { name: "Queries" }));
    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
