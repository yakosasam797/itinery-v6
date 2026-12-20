import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KanbanCard } from "./KanbanCard";
import { KanbanSignal, describeKanbanSignal } from "../KanbanSignal/KanbanSignal";
import { StageLabel } from "../StageLabel/StageLabel";
import { PriorityDot } from "../PriorityDot/PriorityDot";
import { BoardViewSwitch } from "../BoardViewSwitch/BoardViewSwitch";
import { KanbanItemContext } from "../shared/itemContext";
import type { KanbanItemContextValue } from "../shared/itemContext";

describe("KanbanCard", () => {
  it.each(["urgent", "high", "medium", "low"] as const)("offers a named %s pill without changing the priority vocabulary", (priority) => {
    const label = `${priority[0]!.toUpperCase()}${priority.slice(1)}`;
    const { container, rerender } = render(<KanbanCard title="Check booking details" priority={priority} />);
    expect(screen.getByRole("img", { name: `${label} priority` })).toHaveClass("pt-priority-dot");
    expect(container.querySelector(".pt-kanban-card__priority-pill")).toBeNull();
    rerender(<KanbanCard title="Check booking details" priority={priority} priorityAppearance="pill" />);
    const pill = screen.getByRole("img", { name: `${label} priority` });
    expect(pill).toHaveTextContent(label);
    expect(pill).toHaveAttribute("data-priority", priority);
    expect(container.querySelector(".pt-priority-dot")).toBeNull();
    expect(screen.getByRole("article", { name: "Check booking details" })).not.toHaveAttribute("priorityAppearance");
  });

  it("keeps omitted priority empty in every density and preserves pill card keyboard opening", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const { container, rerender } = render(<KanbanCard title="Confirm transfers" priorityAppearance="pill" />);
    for (const density of ["standard", "rich", "compact"] as const) {
      rerender(<KanbanCard title="Confirm transfers" density={density} priorityAppearance="pill" />);
      expect(container.querySelector(".pt-kanban-card__priority-pill")).toBeNull();
      expect(container.querySelector(".pt-priority-dot")).toBeNull();
    }
    rerender(<KanbanCard title="Confirm transfers" priority="urgent" priorityAppearance="pill" onOpen={onOpen} />);
    act(() => screen.getByRole("article", { name: "Confirm transfers" }).focus());
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("pins the updated text to today (civil date or instant)", () => {
    const { rerender } = render(<KanbanCard title="Udaipur palace wedding" updatedAt="2026-09-28T09:20:00+05:30" today="2026-09-28" />);
    // A civil today reads as 12:00 Asia/Kolkata
    const time = screen.getByText("2h ago");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", "2026-09-28T09:20:00+05:30");
    rerender(<KanbanCard title="Udaipur palace wedding" updatedAt="2026-09-28T09:20:00+05:30" today="2026-09-30T09:20:00+05:30" />);
    expect(screen.getByText("2d ago")).toBeInTheDocument();
  });

  it("renders slots, the unassigned owner slot and standalone open", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <KanbanCard
        title="Kashmir winter escape"
        code="QRY-2141"
        priority="high"
        meta="Kavya Reddy"
        value={<span>₹1,42,000</span>}
        person={null}
        onOpen={onOpen}
      />,
    );
    const card = screen.getByRole("article", { name: "Kashmir winter escape" });
    expect(within(card).getByText("QRY-2141")).toBeInTheDocument();
    expect(within(card).getByRole("img", { name: "High priority" })).toBeInTheDocument();
    expect(within(card).getByRole("img", { name: "Owner: unassigned" })).toBeInTheDocument();
    await user.click(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
    await user.click(within(card).getByRole("button", { name: "Actions for QRY-2141" }));
    await user.click(screen.getByRole("menuitem", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("assigns an owner from the dashed action without opening the card", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const onOpen = vi.fn();
    render(
      <KanbanCard
        title="Sikkim in the Puja holidays"
        person={null}
        onOpen={onOpen}
        assign={{ label: "Assign primary owner", options: [{ value: "Priya Nair", label: "Priya Nair" }], onAssign }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Assign primary owner" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Priya Nair" }));
    expect(onAssign).toHaveBeenCalledWith("Priya Nair");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("compact density keeps the title on one line", () => {
    render(<KanbanCard title="Call Kavya about budget" code="TSK-510" density="compact" />);
    expect(screen.getByText("Call Kavya about budget")).toHaveAttribute("data-lines", "1");
  });

  it("names every assignee including overflow and preserves an exact optional amount", () => {
    const names = ["Priya Nair", "Asha Menon", "Rahul Shah", "Ravi Kumar"];
    render(<KanbanCard title="Confirm hotel options" assignees={names.map((name) => ({ name }))} value={<span>₹29,60,000</span>} />);
    expect(screen.getByRole("img", { name: `Assignees: ${names.join(", ")}` })).toBeInTheDocument();
    expect(screen.getByText("+2")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("₹29,60,000")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Owner" })).not.toBeInTheDocument();
  });

  it("keeps a full title accessible and makes the related record a native independent link", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const title = "Check which option the customer prefers and book the hotel before the quote expires";
    render(<KanbanCard title={title} onOpen={onOpen} relatedRecord={{ label: "Delhi–Agra family holiday (Query)", href: "#query-record" }} />);
    const card = screen.getByRole("article", { name: title });
    const link = within(card).getByRole("link", { name: "Delhi–Agra family holiday (Query)" });
    expect(link).toHaveAttribute("href", "#query-record");
    await user.click(link);
    expect(onOpen).not.toHaveBeenCalled();
    act(() => card.focus());
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("preserves original stage in the pin action and offers a keyboard move alternative", async () => {
    const user = userEvent.setup();
    const togglePin = vi.fn();
    const moveTo = vi.fn();
    const context: KanbanItemContextValue = {
      id: "task-12", columnId: "open", label: "Call customer", overlay: false,
      selected: false, pending: false, dragging: false, setActivatorRef: vi.fn(),
      moveTargets: [{ value: "open", label: "Open" }, { value: "done", label: "Done" }],
      moveTo, pinned: true, togglePin,
    };
    render(<KanbanItemContext.Provider value={context}><KanbanCard title="Call customer" code="TSK-12" /></KanbanItemContext.Provider>);
    await user.click(screen.getByRole("button", { name: "Actions for TSK-12" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(togglePin).toHaveBeenCalledTimes(1);
    expect(moveTo).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Actions for TSK-12" }));
    expect(screen.getByRole("menuitemradio", { name: "Open" })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: "Done" }));
    expect(moveTo).toHaveBeenCalledWith("done");
  });

  it("retains rich/compact detail slots and suppresses duplicate overlay controls", () => {
    const { rerender } = render(<KanbanCard title="Family holiday" density="rich" meta="Kavya Reddy" details="Departure 12 October" person="Priya Nair" />);
    expect(screen.getByText("Departure 12 October")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Owner: Priya Nair" })).toBeInTheDocument();
    const context: KanbanItemContextValue = {
      id: "task-12", columnId: "open", label: "Family holiday", overlay: true,
      selected: false, pending: false, dragging: true, setActivatorRef: vi.fn(),
      moveTargets: [], moveTo: vi.fn(), open: vi.fn(), togglePin: vi.fn(),
    };
    rerender(<KanbanItemContext.Provider value={context}><KanbanCard title="Family holiday" onOpen={vi.fn()} /></KanbanItemContext.Provider>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});

describe("KanbanSignal", () => {
  const today = "2026-09-27";
  it("describes due dates by distance from today", () => {
    expect(describeKanbanSignal({ kind: "due", date: "2026-09-25", label: "Follow up", today })).toMatchObject({ tone: "danger", text: "Overdue 2d" });
    expect(describeKanbanSignal({ kind: "due", date: "2026-09-27", label: "Follow up", today })).toMatchObject({ tone: "warning", text: "Follow up today" });
    expect(describeKanbanSignal({ kind: "due", date: "2026-09-28", today })).toMatchObject({ tone: "warning", text: "Due tomorrow" });
    expect(describeKanbanSignal({ kind: "due", date: "2026-10-01", today, compact: true })).toMatchObject({ tone: "neutral", text: "1 Oct" });
  });

  it("describes time in stage with warning/danger thresholds", () => {
    expect(describeKanbanSignal({ kind: "age", since: "2026-09-27", today }).text).toBe("New today");
    expect(describeKanbanSignal({ kind: "age", since: "2026-09-18", today }).tone).toBe("warning");
    expect(describeKanbanSignal({ kind: "age", since: "2026-09-01", today }).tone).toBe("danger");
  });

  it("renders short text visually and the full sentence for screen readers", () => {
    render(<KanbanSignal kind="due" date="2026-09-25" label="Follow up" today={today} />);
    expect(screen.getByText("Overdue 2d")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Follow up 25 Sep 2026, overdue by 2 days")).toHaveClass("pt-visually-hidden");
  });

  it("renders a named flag", () => {
    render(<KanbanSignal kind="flag" tone="warning" label="Awaiting confirm" description="Proposal accepted; booking not confirmed" />);
    expect(screen.getByText("Proposal accepted; booking not confirmed")).toBeInTheDocument();
  });
});

describe("StageLabel, PriorityDot, BoardViewSwitch", () => {
  it("StageLabel shows a tone dot and the label", () => {
    const { container } = render(<StageLabel stage={{ label: "Quoting", tone: "warning" }} size="sm" />);
    expect(screen.getByText("Quoting")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("data-tone", "warning");
  });

  it("PriorityDot is a named image", () => {
    render(<PriorityDot priority="urgent" />);
    expect(screen.getByRole("img", { name: "Urgent priority" })).toBeInTheDocument();
  });

  it("BoardViewSwitch is a radio group named View", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<BoardViewSwitch value="board" onValueChange={onValueChange} />);
    const group = screen.getByRole("radiogroup", { name: "View" });
    expect(within(group).getByRole("radio", { name: "Board" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(group).getByRole("radio", { name: "List" }));
    expect(onValueChange).toHaveBeenCalledWith("list");
  });
});

describe("reference card context and signal variants", () => {
  it("keeps structured context visible to accessibility and the related native link independent", () => {
    const onOpen = vi.fn();
    render(<KanbanCard title="Check hotel preferences" onOpen={onOpen} relatedRecord={{ label: "Delhi–Agra family holiday", contextLabel: "Query", href: "/ds/queries/q7" }} />);
    const link = screen.getByRole("link", { name: "Delhi–Agra family holiday (Query)" });
    expect(link).toHaveAttribute("href", "/ds/queries/q7");
    expect(link.querySelector(".pt-kanban-card__related-context")).toHaveTextContent("(Query)");
    // Native link activation stays independent; prevent browser navigation in this unit test only.
    link.addEventListener("click", event => event.preventDefault());
    fireEvent.click(link);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("preserves rich relative wording and existing compact avatar size", () => {
    const { rerender } = render(<KanbanCard title="Family holiday" density="rich" updatedAt="2026-09-28T09:20:00+05:30" today="2026-09-28" person="Priya Nair" />);
    expect(screen.getByText("3 hours ago")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Owner: Priya Nair" })).toHaveClass("pt-avatar--xs");
    rerender(<KanbanCard title="Family holiday" density="compact" person="Priya Nair" />);
    expect(screen.getByRole("img", { name: "Owner: Priya Nair" })).toHaveClass("pt-avatar--xs");
  });

  it("uses supported chip avatars for standard people and keeps all overflow names", () => {
    const names = ["Priya Nair", "Asha Menon", "Ravi Shah"];
    const { container } = render(<KanbanCard title="Hotel options" assignees={names.map(name => ({ name }))} />);
    expect(screen.getByRole("img", { name: `Assignees: ${names.join(", ")}` })).toBeInTheDocument();
    expect(container.querySelectorAll(".pt-avatar--chip")).toHaveLength(2);
    expect(screen.getByText("+1")).toHaveAttribute("aria-hidden", "true");
  });

  it("shows simple solid-overdue copy without losing date or duration", () => {
    const { container } = render(<KanbanSignal kind="due" appearance="card" date="2026-10-07" today="2026-10-09" />);
    expect(screen.getByText("Overdue")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Due 7 Oct 2026, overdue by 2 days")).toHaveClass("pt-visually-hidden");
    expect(container.querySelector(".pt-kanban-signal--card")).toHaveAttribute("data-overdue", "true");
    expect(describeKanbanSignal({ kind: "due", appearance: "card", date: "2026-10-07", today: "2026-10-09" })).toEqual(describeKanbanSignal({ kind: "due", date: "2026-10-07", today: "2026-10-09" }));
  });

  it("keeps due today/tomorrow and flags named in card appearance", () => {
    const { rerender } = render(<KanbanSignal kind="due" appearance="card" date="2026-10-09" today="2026-10-09" />);
    expect(screen.getByText("Due today")).toBeInTheDocument();
    rerender(<KanbanSignal kind="due" appearance="card" date="2026-10-10" today="2026-10-09" />);
    expect(screen.getByText("Due tomorrow")).toBeInTheDocument();
    rerender(<KanbanSignal kind="flag" appearance="card" tone="warning" label="Waiting for customer" description="Customer needs to choose a hotel" />);
    expect(screen.getByText("Customer needs to choose a hotel")).toHaveClass("pt-visually-hidden");
  });

  it.each(["low", "medium", "high", "urgent"] as const)("keeps %s priority named in both appearances", priority => {
    const { rerender } = render(<PriorityDot priority={priority} />);
    const label = `${priority[0].toUpperCase()}${priority.slice(1)} priority`;
    expect(screen.getByRole("img", { name: label })).toHaveAttribute("data-appearance", "default");
    rerender(<PriorityDot priority={priority} appearance="card" />);
    expect(screen.getByRole("img", { name: label })).toHaveAttribute("data-appearance", "card");
  });
});

describe("reference card pointer protocol", () => {
  const pointer = (element: HTMLElement, type: "pointerover" | "pointerout", pointerType: "mouse" | "touch") => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    fireEvent(element, event);
  };
  const configure = (card: HTMLElement) => {
    card.style.setProperty("--pt-motion-kanban-enter-delay", "50ms");
    card.style.setProperty("--pt-motion-kanban-hold", "1500ms");
    return card;
  };
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

  it("waits50ms, expands for1500ms, then resets until pointer reenters", () => {
    const onOpen = vi.fn();
    render(<KanbanCard title="Check which option the customer prefers and book the hotel" onOpen={onOpen} />);
    const card = configure(screen.getByRole("article"));
    pointer(card, "pointerover", "mouse");
    act(() => vi.advanceTimersByTime(49));
    expect(card).not.toHaveAttribute("data-expanded");
    act(() => vi.advanceTimersByTime(1));
    expect(card).toHaveAttribute("data-expanded", "true");
    act(() => vi.advanceTimersByTime(1499));
    expect(card).toHaveAttribute("data-expanded", "true");
    act(() => vi.advanceTimersByTime(1));
    expect(card).not.toHaveAttribute("data-expanded");
    expect(onOpen).not.toHaveBeenCalled();
    pointer(card, "pointerout", "mouse");
    pointer(card, "pointerover", "mouse");
    act(() => vi.advanceTimersByTime(50));
    expect(card).toHaveAttribute("data-expanded", "true");
  });

  it("cancels an entry when the pointer leaves and cleans timers on unmount", () => {
    const { unmount } = render(<KanbanCard title="Check hotel options" />);
    const card = configure(screen.getByRole("article"));
    pointer(card, "pointerover", "mouse");
    pointer(card, "pointerout", "mouse");
    act(() => vi.advanceTimersByTime(60));
    expect(card).not.toHaveAttribute("data-expanded");
    pointer(card, "pointerover", "mouse");
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps keyboard-focused titles expanded after pointer auto-reset and preserves Enter open", () => {
    const onOpen = vi.fn();
    render(<KanbanCard title="Check which hotel the customer prefers" onOpen={onOpen} />);
    const card = configure(screen.getByRole("article"));
    fireEvent.focus(card);
    pointer(card, "pointerover", "mouse");
    act(() => vi.advanceTimersByTime(1550));
    expect(card).toHaveAttribute("data-expanded", "true");
    fireEvent.keyDown(card, { key: "Enter" });
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.blur(card);
    expect(card).not.toHaveAttribute("data-expanded");
  });

  it("reveals a clipped title on first hybrid-touch tap and opens on the next tap", () => {
    const onOpen = vi.fn();
    render(<KanbanCard title="Check which option the customer prefers and book the hotel" onOpen={onOpen} />);
    const card = configure(screen.getByRole("article"));
    const preview = card.querySelector(".pt-kanban-card__preview-rest")!;
    Object.defineProperty(preview, "scrollWidth", { value: 440 });
    Object.defineProperty(preview, "clientWidth", { value: 228 });
    pointer(card, "pointerover", "touch");
    fireEvent.click(card);
    expect(card).toHaveAttribute("data-expanded", "true");
    expect(onOpen).not.toHaveBeenCalled();
    pointer(card, "pointerout", "touch");
    act(() => vi.advanceTimersByTime(5000));
    expect(card).toHaveAttribute("data-expanded", "true");
    pointer(card, "pointerover", "touch");
    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("does not swallow an unclipped touch card open", () => {
    const onOpen = vi.fn();
    render(<KanbanCard title="Call customer" onOpen={onOpen} />);
    const card = configure(screen.getByRole("article"));
    pointer(card, "pointerover", "touch");
    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("skips the entry delay for reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true, media: "(prefers-reduced-motion: reduce)", onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() });
    render(<KanbanCard title="Check hotel options" />);
    const card = configure(screen.getByRole("article"));
    pointer(card, "pointerover", "mouse");
    act(() => vi.advanceTimersByTime(0));
    expect(card).toHaveAttribute("data-expanded", "true");
  });

  it("keeps source and overlay full during drag while overlay has no duplicate controls", () => {
    const context: KanbanItemContextValue = {
      id: "task-12", columnId: "open", label: "Check hotel options", overlay: false,
      selected: false, pending: false, dragging: true, setActivatorRef: vi.fn(),
      moveTargets: [{ value: "open", label: "Open" }, { value: "done", label: "Done" }], moveTo: vi.fn(), open: vi.fn(),
    };
    const { rerender, container } = render(<KanbanItemContext.Provider value={context}><KanbanCard title="Check hotel options" /></KanbanItemContext.Provider>);
    expect(screen.getByRole("article")).toHaveAttribute("data-expanded", "true");
    rerender(<KanbanItemContext.Provider value={{ ...context, overlay: true }}><KanbanCard title="Check hotel options" /></KanbanItemContext.Provider>);
    expect(container.querySelector("article")).toHaveAttribute("data-expanded", "true");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});


describe("cancelled pointer gesture", () => {
  const context = (open: () => void): KanbanItemContextValue => ({ id:"task",columnId:"open",label:"Hotel options",overlay:false,selected:false,pending:false,dragging:true,setActivatorRef:()=>{},moveTargets:[],moveTo:()=>{},open });
  it("consumes the completed cancelled drag gesture, then allows a new deliberate pointer click", () => {
    const open=vi.fn(),item=context(open);
    const {rerender}=render(<KanbanItemContext.Provider value={item}><KanbanCard title="Hotel options"/></KanbanItemContext.Provider>);
    rerender(<KanbanItemContext.Provider value={{...item,dragging:false}}><KanbanCard title="Hotel options"/></KanbanItemContext.Provider>);
    const card=screen.getByRole("article",{name:"Hotel options"});
    fireEvent.click(card);expect(open).not.toHaveBeenCalled();
    fireEvent.pointerDown(card);fireEvent.click(card);expect(open).toHaveBeenCalledOnce();
  });
  it("keeps Enter and a new native related-link gesture independent after cancellation", () => {
    const open=vi.fn(),item=context(open),props={title:"Hotel options",relatedRecord:{label:"Kerala holiday",href:"/ds/queries/q7"}};
    const {rerender}=render(<KanbanItemContext.Provider value={item}><KanbanCard {...props}/></KanbanItemContext.Provider>);
    rerender(<KanbanItemContext.Provider value={{...item,dragging:false}}><KanbanCard {...props}/></KanbanItemContext.Provider>);
    fireEvent.keyDown(screen.getByRole("article",{name:"Hotel options"}),{key:"Enter"});expect(open).toHaveBeenCalledOnce();
    const link=screen.getByRole("link",{name:"Kerala holiday"});link.addEventListener("click",event=>event.preventDefault());fireEvent.pointerDown(link);fireEvent.click(link);expect(open).toHaveBeenCalledOnce();expect(link).toHaveAttribute("href","/ds/queries/q7");
  });
});

describe("card absolute timestamp copy", () => {
  it("keeps short created age with the numeric timestamp accessible", () => {
    render(<KanbanCard title="Created query" updatedAt="2026-10-08T13:00:00+05:30" today="2026-10-09T12:00:00+05:30" formatTimestamp={() => "08/10/2026, 13:00"} />);
    const time = screen.getByText("23h ago");
    expect(time).toHaveAttribute("datetime", "2026-10-08T13:00:00+05:30");
    expect(time.getAttribute("title")).toContain("08/10/2026, 13:00 ·");
    expect(time).toHaveAttribute("aria-label", time.getAttribute("title"));
  });

  it("formats a valid civil fallback while leaving invalid values and default copy intact", () => {
    const formatter = vi.fn(() => "09/10/2026");
    const { rerender } = render(<KanbanCard title="Civil timestamp" updatedAt="2026-10-09" formatTimestamp={formatter} />);
    expect(screen.getByText("09/10/2026")).toHaveAttribute("datetime", "2026-10-09");
    formatter.mockClear();
    rerender(<KanbanCard title="Civil timestamp" updatedAt="invalid" formatTimestamp={formatter} />);
    expect(screen.getByText("invalid")).toBeInTheDocument();
    expect(formatter).not.toHaveBeenCalled();
    rerender(<KanbanCard title="Civil timestamp" updatedAt="2026-10-09" />);
    expect(screen.getByText("9 Oct 2026")).toBeInTheDocument();
  });

  it("retains rich-card long relative age with custom absolute copy", () => {
    const props = { title: "Rich timestamp", density: "rich" as const, updatedAt: "2026-10-08T13:00:00+05:30", today: "2026-10-09T12:00:00+05:30" };
    const { container, rerender } = render(<KanbanCard {...props} />);
    const text = container.querySelector("time")!.textContent;
    rerender(<KanbanCard {...props} formatTimestamp={() => "08/10/2026, 13:00"} />);
    expect(container.querySelector("time")!.textContent).toBe(text);
    expect(container.querySelector("time")!.getAttribute("title")).toContain("08/10/2026, 13:00");
  });
});

describe("labelled priority appearance", () => {
  it.each(["high", "medium", "low", "urgent"] as const)("shows a named %s capsule and preserves the standard rows", (priority) => {
    render(<KanbanCard title="Confirm the customer selection" code="QRY-2003" priority={priority} priorityAppearance="pill" relatedRecord={{label: "Agarwal family", contextLabel: "CUS-0007"}} updatedAt="2026-10-12T09:00:00+05:30" today="2026-10-12" person={null} />);
    const card = screen.getByRole("article");
    const marker = within(card).getByRole("img", {name: `${priority[0].toUpperCase()}${priority.slice(1)} priority`});
    expect(marker).toHaveTextContent(new RegExp(priority, "i"));
    expect(marker).toHaveClass("pt-kanban-card__priority-pill");
    expect(card).toHaveAttribute("data-priority-appearance", "pill");
    expect(card.querySelector(".pt-kanban-card__signals")).not.toBeNull();
    expect(card.querySelector(".pt-kanban-card__foot")).not.toBeNull();
    expect(card.querySelector(".pt-kanban-card__preview-full")).toHaveTextContent("Confirm the customer selection");
  });
  it("retains the original dot by default", () => {
    render(<KanbanCard title="Default card" priority="high" />);
    expect(screen.getByRole("img", {name: "High priority"})).toHaveClass("pt-priority-dot");
  });
});
