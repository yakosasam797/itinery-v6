import { useState } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { KanbanBoard } from "./KanbanBoard";
import { KanbanCard } from "../KanbanCard/KanbanCard";
import type { KanbanColumn, KanbanDropZone, KanbanMove, KanbanMoveResult } from "../shared/types";

interface Deal {
  id: string;
  code: string;
  title: string;
  stage: string;
  value: number;
}

const COLUMNS: KanbanColumn[] = [
  { id: "new", label: "New", tone: "info", probability: 10 },
  { id: "quoting", label: "Quoting", tone: "warning", probability: 50, wipLimit: 1 },
  { id: "empty", label: "Negotiation", tone: "warning", quickAdd: false },
];
const ZONES: KanbanDropZone[] = [
  { id: "won", label: "Won", tone: "success", icon: "check-circle", hint: "Drop to mark as won" },
  { id: "lost", label: "Lost", tone: "danger", icon: "x-circle", hint: "Drop to mark as lost" },
];
const DEALS: Deal[] = [
  { id: "d1", code: "QRY-1", title: "Goa beach escape", stage: "new", value: 186000 },
  { id: "d2", code: "QRY-2", title: "Kerala backwaters", stage: "quoting", value: 124000 },
  { id: "d3", code: "QRY-3", title: "Maldives villa", stage: "quoting", value: 545000 },
  { id: "d4", code: "QRY-4", title: "Japan blossoms", stage: "won", value: 1320000 },
];

function Board({
  onMove = () => {},
  items = DEALS,
  ...props
}: Partial<Parameters<typeof KanbanBoard<Deal>>[0]> & { onMove?: (move: KanbanMove) => KanbanMoveResult; items?: Deal[] }) {
  return (
    <KanbanBoard<Deal>
      label="Queries board"
      columns={COLUMNS}
      dropZones={ZONES}
      items={items}
      getId={(d) => d.id}
      getColumn={(d) => d.stage}
      getItemLabel={(d) => `query ${d.code}, ${d.title}`}
      getValue={(d) => d.value}
      noun={{ one: "query", other: "queries" }}
      renderCard={(d) => <KanbanCard title={d.title} code={d.code} />}
      onMove={onMove}
      {...props}
    />
  );
}

describe("KanbanBoard", () => {
  it("captures the current pickup footprint, shares it with the overlay, and remeasures after cancellation", async () => {
    const user = userEvent.setup();
    const { container } = render(<Board />);
    const card = screen.getByRole("article", { name: "Goa beach escape" });
    const slot = card.closest<HTMLElement>("[data-kanban-id]")!;
    const preview = card.querySelector<HTMLElement>(".pt-kanban-card__preview")!;
    let height = 150.75, previewHeight = 48.75;
    const rect = (currentHeight: number): DOMRect => ({ x: 40, y: 70, left: 40, top: 70, right: 290, bottom: 70 + currentHeight, width: 250, height: currentHeight, toJSON: () => ({}) });
    vi.spyOn(slot, "getBoundingClientRect").mockImplementation(() => rect(height));
    vi.spyOn(card, "getBoundingClientRect").mockImplementation(() => rect(height));
    vi.spyOn(preview, "getBoundingClientRect").mockImplementation(() => rect(previewHeight));
    act(() => card.focus());
    await user.keyboard("[Space]");
    const overlay = container.querySelector<HTMLElement>(".pt-kanban__overlay")!;
    expect(slot).toHaveAttribute("data-dragging", "true");
    expect(slot.style.getPropertyValue("--pt-kanban-slot-height")).toBe("150.75px");
    expect(overlay.style.getPropertyValue("--pt-kanban-overlay-height")).toBe("150.75px");
    expect(overlay.style.getPropertyValue("--pt-kanban-overlay-width")).toBe("250px");
    expect(preview.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("48.75px");
    expect(overlay.querySelector<HTMLElement>(".pt-kanban-card__preview")!.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("48.75px");
    await user.keyboard("{Escape}");
    expect(slot).not.toHaveAttribute("data-dragging");
    expect(slot.style.getPropertyValue("--pt-kanban-slot-height")).toBe("");
    expect(preview).not.toHaveAttribute("data-drag-frozen");
    height = 170.25; previewHeight = 68.25;
    await user.keyboard("[Space]");
    expect(slot.style.getPropertyValue("--pt-kanban-slot-height")).toBe("170.25px");
    expect(container.querySelector<HTMLElement>(".pt-kanban__overlay")!.style.getPropertyValue("--pt-kanban-overlay-height")).toBe("170.25px");
    expect(preview.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("68.25px");
    await user.keyboard("{Escape}");
  });

  it("shows exact header counts without the generic badge's 99-plus truncation", () => {
    const many = Array.from({ length: 123 }, (_, i) => ({ ...DEALS[0]!, id: `many-${i}` }));
    render(<Board items={many} getValue={undefined} />);
    const header = screen.getByRole("heading", { name: "New", level: 2 }).closest("header")!;
    expect(within(header).getByText("123")).toBeVisible();
    expect(within(header).getByText("123 queries")).toBeInTheDocument();
    expect(within(header).queryByText("99+")).not.toBeInTheDocument();
    const emptyHeader = screen.getByRole("heading", { name: "Quoting", level: 2 }).closest("header")!;
    expect(within(emptyHeader).getByText("0 queries")).toBeInTheDocument();
  });

  it("hides unavailable card data and counts in the saved-lane loading composition", () => {
    render(<Board loading pinnedIds={["d1"]} />);
    expect(screen.getByRole("region", { name: "Queries board" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Goa beach escape")).not.toBeInTheDocument();
    expect(screen.queryByText("1 query")).not.toBeInTheDocument();
    expect(screen.getByText("Pinned")).toBeInTheDocument();
  });

  it("pins existing filtered items without changing workflow membership and unpins either presentation", async () => {
    const user = userEvent.setup(), onMove = vi.fn();
    function ControlledPins() {
      const [pins, setPins] = useState<string[]>(["d1", "not-visible"]);
      return <Board pinnedIds={pins} onMove={onMove} onPinChange={(id, pinned) => setPins((all) => pinned ? [...all, id] : all.filter((value) => value !== id))} />;
    }
    const { container } = render(<ControlledPins />);
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    const ids = [...container.querySelectorAll("[data-kanban-id]")].map((element) => element.getAttribute("data-kanban-id"));
    expect(new Set(ids).size).toBe(ids.length);
    await user.click(screen.getByRole("button", { name: "Pin a card" }));
    await user.click(screen.getByRole("menuitem", { name: "query QRY-2, Kerala backwaters" }));
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).getByText("Kerala backwaters")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Quoting queries" })).getByText("Kerala backwaters")).toBeInTheDocument();
    await user.click(within(screen.getByRole("list", { name: "Pinned queries" })).getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).queryByText("Goa beach escape")).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moves a pinned presentation with its original ID and stage", async () => {
    const user = userEvent.setup(), onMove = vi.fn(() => false);
    render(<Board pinnedIds={["d1"]} onMove={onMove} />);
    await user.click(within(screen.getByRole("list", { name: "Pinned queries" })).getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Quoting" }));
    expect(onMove).toHaveBeenCalledWith({ id: "d1", from: "new", to: "quoting", beforeId: null, source: "menu" });
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
  });

  it("hides the pinned header picker while keeping native card pinning and source membership", async () => {
    const user = userEvent.setup(), onMove = vi.fn();
    function Controlled() {
      const [pins, setPins] = useState<string[]>([]);
      return <Board pinnedIds={pins} showPinnedAdd={false} onMove={onMove}
        onPinChange={(id, pinned) => setPins((all) => pinned ? [...all, id] : all.filter((value) => value !== id))} />;
    }
    render(<Controlled />);
    expect(screen.queryByRole("button", { name: "Pin a card" })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole("list", { name: "New queries" })).getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(screen.getByRole("menuitem", { name: "Pin" }));
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    expect(onMove).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("list", { name: "Pinned queries" })).getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).queryByText("Goa beach escape")).not.toBeInTheDocument();
  });

  it("does not offer pin mutations without a callback or in read-only mode", () => {
    const callback = vi.fn();
    const { rerender } = render(<Board pinnedIds={["d1"]} />);
    expect(screen.queryByRole("button", { name: "Pin a card" })).not.toBeInTheDocument();
    rerender(<Board readOnly pinnedIds={["d1"]} onPinChange={callback} />);
    expect(screen.getByRole("list", { name: "Pinned queries" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pin a card" })).not.toBeInTheDocument();
    expect(callback).not.toHaveBeenCalled();
  });

  it("announces a failed pin callback without changing stage", async () => {
    const user = userEvent.setup();
    render(<Board pinnedIds={[]} onPinChange={() => { throw new Error("save failed"); }} />);
    await user.click(screen.getByRole("button", { name: "Pin a card" }));
    await user.click(screen.getByRole("menuitem", { name: "query QRY-1, Goa beach escape" }));
    expect(screen.getByText("Could not pin query QRY-1, Goa beach escape. Its stage is unchanged.")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Pinned queries" })).queryByText("Goa beach escape")).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
  });

  it("does not replace an unresolved move with a competing menu request", async () => {
    const user = userEvent.setup();
    let resolve!: (result: boolean) => void;
    const onMove = vi.fn(() => new Promise<boolean>((settle) => { resolve = settle; }));
    render(<Board onMove={onMove} />);
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Quoting" }));
    await user.click(screen.getByRole("button", { name: "Actions for QRY-3" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Negotiation" }));
    expect(onMove).toHaveBeenCalledOnce();
    expect(screen.getByText("Wait for the current move to finish.")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Quoting queries" })).getByText("Goa beach escape")).toBeInTheDocument();
    await act(async () => resolve(false));
    expect(within(screen.getByRole("list", { name: "New queries" })).getByText("Goa beach escape")).toBeInTheDocument();
  });

  it("renders a named region with stage columns, card lists, totals and drop zones", () => {
    render(<Board />);
    const region = screen.getByRole("region", { name: "Queries board" });
    expect(within(region).getByRole("heading", { level: 2, name: "New" })).toBeInTheDocument();
    const quoting = within(region).getByRole("list", { name: "Quoting queries" });
    expect(within(quoting).getAllByRole("listitem")).toHaveLength(2);
    expect(within(quoting).getByRole("article", { name: "Kerala backwaters" })).toHaveAttribute("aria-roledescription", "draggable card");
    // ₹ totals are compact with the exact amount for screen readers
    expect(within(region).getByText("₹6,69,000")).toHaveClass("pt-visually-hidden");
    // Over the WIP limit of 1
    expect(within(region).getByText(/Over the limit of 1 by 1/)).toBeInTheDocument();
    // Won items are counted in their zone, not rendered as cards
    expect(screen.queryByRole("article", { name: "Japan blossoms" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Won: 1 query" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Lost: 0 queries" })).toBeInTheDocument();
    // Empty column keeps a drop hint
    expect(within(screen.getByRole("list", { name: "Negotiation queries" })).getByText("Drop a card here")).toBeInTheDocument();
  });

  it("moves a card with the Move to menu, including into a drop zone, and announces it", async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitemradio", { name: "New" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(menu).getByRole("menuitemradio", { name: "Lost" }));
    expect(onMove).toHaveBeenCalledWith({ id: "d1", from: "new", to: "lost", beforeId: null, source: "menu" });
    expect(screen.getByText("Moved query QRY-1, Goa beach escape to Lost.")).toHaveAttribute("role", "status");
  });

  it("rolls back and announces a rejected move", async () => {
    const user = userEvent.setup();
    render(<Board onMove={() => false} />);
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "Won" }));
    expect(screen.getByText("query QRY-1, Goa beach escape stays in New.")).toHaveAttribute("role", "status");
    expect(within(screen.getByRole("list", { name: "New queries" })).getByRole("article", { name: "Goa beach escape" })).toBeInTheDocument();
  });

  it("keeps the card at its target while an async move is pending, then settles", async () => {
    const user = userEvent.setup();
    let resolve: (ok: boolean) => void = () => {};
    render(<Board onMove={() => new Promise<boolean>((r) => (resolve = r))} />);
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "Negotiation" }));
    const target = screen.getByRole("list", { name: "Negotiation queries" });
    expect(within(target).getByRole("article", { name: "Goa beach escape" })).toHaveAttribute("data-pending", "true");
    await act(async () => resolve(false));
    expect(within(screen.getByRole("list", { name: "New queries" })).getByRole("article", { name: "Goa beach escape" })).toBeInTheDocument();
    expect(screen.getByText(/stays in New/)).toHaveAttribute("role", "status");
  });

  it("opens a card with Enter or a click and marks the selected card", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Board onSelect={onSelect} selectedId="d2" />);
    const card = screen.getByRole("article", { name: "Goa beach escape" });
    act(() => card.focus());
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith(DEALS[0]);
    await user.click(screen.getByText("Maldives villa"));
    expect(onSelect).toHaveBeenLastCalledWith(DEALS[2]);
    expect(screen.getByRole("article", { name: "Kerala backwaters" })).toHaveAttribute("aria-current", "true");
    // The menu button does not open the card
    onSelect.mockClear();
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("picks a card up with Space and cancels with Escape, announcing both", async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    const card = screen.getByRole("article", { name: "Goa beach escape" });
    expect(card).toHaveAttribute("aria-describedby");
    act(() => card.focus());
    await user.keyboard(" ");
    try {
      // Lifted: the slot is marked, drop zones switch to their hints, the live region follows the card.
      expect(card.closest("[role='listitem']")).toHaveAttribute("data-dragging", "true");
      for (const tab of screen.getAllByRole("tab")) expect(tab).toBeDisabled();
      expect(screen.getByText("Drop to mark as lost")).toBeInTheDocument();
      expect(document.body.textContent).toMatch(/query QRY-1, Goa beach escape is over New\./);
    } finally {
      await user.keyboard("{Escape}");
    }
    expect(document.body.textContent).toContain("Move cancelled. query QRY-1, Goa beach escape is back in New.");
    expect(onMove).not.toHaveBeenCalled();
    for (const tab of screen.getAllByRole("tab")) expect(tab).toBeEnabled();
  });

  it("quick-adds from the column header and hides + where quickAdd is false", async () => {
    const user = userEvent.setup();
    const onQuickAdd = vi.fn();
    render(<Board onQuickAdd={onQuickAdd} quickAddPlaceholder="Query title" />);
    expect(screen.queryByRole("button", { name: "Add to Negotiation" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add to New" }));
    const field = screen.getByRole("textbox", { name: "Add to New" });
    expect(field).toHaveFocus();
    await user.type(field, "Hampi weekend{Enter}");
    expect(onQuickAdd).toHaveBeenCalledWith("new", "Hampi weekend");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: "Add to New" })).not.toBeInTheDocument();
  });

  it("opens the app create surface with the clicked stage, taking precedence over inline quick add", async () => {
    const user = userEvent.setup(), onColumnAdd = vi.fn(), onQuickAdd = vi.fn();
    render(<Board onColumnAdd={onColumnAdd} onQuickAdd={onQuickAdd} />);
    await user.click(screen.getByRole("button", { name: "Add to New" }));
    await user.click(screen.getByRole("button", { name: "Add to Quoting" }));
    expect(onColumnAdd.mock.calls).toEqual([["new"], ["quoting"]]);
    expect(onQuickAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Add to New" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to Negotiation" })).not.toBeInTheDocument();
  });

  it("supports app creation without an inline callback and hides it in read-only mode", async () => {
    const user = userEvent.setup(), onColumnAdd = vi.fn();
    const { rerender } = render(<Board onColumnAdd={onColumnAdd} />);
    const button = screen.getByRole("button", { name: "Add to New" });
    button.focus(); await user.keyboard("{Enter}");
    expect(onColumnAdd).toHaveBeenCalledWith("new");
    rerender(<Board readOnly onColumnAdd={onColumnAdd} />);
    expect(screen.queryByRole("button", { name: "Add to New" })).not.toBeInTheDocument();
  });

  it("collapses empty columns to a rail that expands", async () => {
    const user = userEvent.setup();
    render(<Board collapseEmpty />);
    await user.click(screen.getByRole("button", { name: "Expand Negotiation (empty)" }));
    expect(screen.getByRole("list", { name: "Negotiation queries" })).toBeInTheDocument();
  });

  it("shows the forecast summary with probability and weighted value", () => {
    render(<Board columnSummary="forecast" />);
    expect(screen.getByRole("meter", { name: "Quoting win probability 50%" })).toBeInTheDocument();
    expect(screen.getByText(/50% · weighted/)).toBeInTheDocument();
  });

  it("renders loading skeletons and the empty state", () => {
    const { rerender } = render(<Board loading />);
    expect(screen.getByRole("region", { name: "Queries board" })).toHaveAttribute("aria-busy", "true");
    rerender(<Board items={[]} empty={<p>No queries yet</p>} />);
    expect(screen.getByText("No queries yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("works as a controlled board: parent state applies the move", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [items, setItems] = useState(DEALS);
      return <Board items={items} onMove={(m) => setItems((all) => all.map((d) => (d.id === m.id ? { ...d, stage: m.to } : d)))} />;
    }
    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
    await user.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "Quoting" }));
    expect(within(screen.getByRole("list", { name: "Quoting queries" })).getAllByRole("article")).toHaveLength(3);
  });
  describe("readOnly", () => {
    it("renders columns of cards with no drag affordances, drop zones, drop hints or quick add", () => {
      const { container } = render(<Board readOnly onMove={undefined} onQuickAdd={() => {}} collapseEmpty={false} />);
      const region = screen.getByRole("region", { name: "Queries board" });
      expect(region).toHaveAttribute("data-readonly", "true");
      // Columns, cards and totals still render
      const quoting = within(region).getByRole("list", { name: "Quoting queries" });
      const card = within(quoting).getByRole("article", { name: "Kerala backwaters" });
      expect(within(region).getByText("₹6,69,000")).toHaveClass("pt-visually-hidden");
      // Not draggable: no roledescription / drag instructions, and no keyboard pick-up
      expect(card).not.toHaveAttribute("aria-roledescription");
      expect(card).not.toHaveAttribute("aria-describedby");
      expect(document.body.textContent).not.toMatch(/Space to pick it up/);
      // No Won/Lost drop zones, no "Drop a card here", no quick-add "+"
      expect(screen.queryByRole("group", { name: /Won/ })).not.toBeInTheDocument();
      expect(screen.queryByText("Drop a card here")).not.toBeInTheDocument();
      expect(within(screen.getByRole("list", { name: "Negotiation queries" })).getByText("No queries")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Add to/ })).not.toBeInTheDocument();
      expect(container.querySelector("[data-drop-target]")).toBeNull();
    });

    it("still opens cards with a click or Enter, and the card menu has Open but no Move to", async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onMove = vi.fn();
      render(
        <Board
          readOnly
          onMove={onMove}
          onSelect={onSelect}
          selectedId="d2"
          renderCard={(d) => <KanbanCard title={d.title} code={d.code} menuItems={[{ id: "copy", label: "Copy link", onSelect: () => {} }]} />}
        />,
      );
      const card = screen.getByRole("article", { name: "Goa beach escape" });
      expect(card).toHaveAttribute("tabindex", "0");
      act(() => card.focus());
      await user.keyboard("{Enter}");
      expect(onSelect).toHaveBeenLastCalledWith(DEALS[0]);
      // Space does not pick the card up
      await user.keyboard(" ");
      expect(card.closest("[role='listitem']")).not.toHaveAttribute("data-dragging");
      await user.click(screen.getByText("Maldives villa"));
      expect(onSelect).toHaveBeenLastCalledWith(DEALS[2]);
      expect(screen.getByRole("article", { name: "Kerala backwaters" })).toHaveAttribute("aria-current", "true");
      await user.click(screen.getByRole("button", { name: "Actions for QRY-1" }));
      const menu = screen.getByRole("menu");
      expect(within(menu).getByRole("menuitem", { name: "Open" })).toBeInTheDocument();
      expect(within(menu).getByRole("menuitem", { name: "Copy link" })).toBeInTheDocument();
      expect(within(menu).queryByRole("menuitemradio")).not.toBeInTheDocument();
      expect(onMove).not.toHaveBeenCalled();
    });

    it("keeps collapsed empty columns expandable", async () => {
      const user = userEvent.setup();
      render(<Board readOnly collapseEmpty />);
      await user.click(screen.getByRole("button", { name: "Expand Negotiation (empty)" }));
      expect(screen.getByRole("list", { name: "Negotiation queries" })).toBeInTheDocument();
      expect(screen.queryByText("Drop a card here")).not.toBeInTheDocument();
    });

    it("hides drop zones in the loading skeleton", () => {
      const { container } = render(<Board readOnly loading />);
      expect(container.querySelector(".pt-kanban__zones")).toBeNull();
    });
  });
});

describe("optional saved-lane header picker", () => {
  it("hides only the picker while card pinning retains canonical stage membership", async () => {
    const user = userEvent.setup();
    const onPinChange = vi.fn();
    render(<Board pinnedIds={["d1"]} showPinnedAdd={false} onPinChange={onPinChange} />);
    expect(screen.queryByRole("button", {name: "Pin a card"})).not.toBeInTheDocument();
    const cards = screen.getAllByRole("article", {name: "Goa beach escape"});
    expect(cards).toHaveLength(2);
    await user.click(within(cards[0]).getByRole("button", {name: "Actions for QRY-1"}));
    await user.click(screen.getByRole("menuitem", {name: "Unpin"}));
    expect(onPinChange).toHaveBeenCalledWith("d1", false);
    expect(screen.getByRole("heading", {name: "New"}).closest("section")).toContainElement(cards[1]);
  });
  it("retains the original picker by default", () => {
    render(<Board pinnedIds={[]} onPinChange={() => {}} />);
    expect(screen.getByRole("button", {name: "Pin a card"})).toBeInTheDocument();
  });
});


describe("caller-owned column creation", () => {
  it("opens the selected column directly and does not mount an inline form", async () => {
    const user = userEvent.setup(); const onColumnAdd = vi.fn(); const onQuickAdd = vi.fn();
    render(<Board onColumnAdd={onColumnAdd} onQuickAdd={onQuickAdd} />);
    await user.click(screen.getByRole("button", { name: "Add to New" }));
    expect(onColumnAdd).toHaveBeenCalledWith("new"); expect(onQuickAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Add to New" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to Negotiation" })).not.toBeInTheDocument();
  });
  it("keeps creation unavailable for read-only boards", () => {
    render(<Board readOnly onColumnAdd={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Add to New" })).not.toBeInTheDocument();
  });
});
