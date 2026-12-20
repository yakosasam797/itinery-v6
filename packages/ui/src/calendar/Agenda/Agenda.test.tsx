import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Agenda } from "./Agenda";
import type { CalendarEvent } from "../events";

const TODAY = "2026-09-27";
const EVENTS: CalendarEvent[] = [
  { id: "pay-late", kind: "payment", title: "Balance · Deccan Tours", start: "2026-09-20", amount: 64000, status: { domain: "payment", key: "overdue" } },
  { id: "call", kind: "follow-up", title: "Check-in call · Jain Family", start: "2026-09-27", startTime: "10:30", endTime: "11:00", owner: { name: "Anjali Menon" } },
  { id: "dep", kind: "departure", title: "Aarav Singh · Munnar", start: "2026-09-28", end: "2026-10-02", code: "BK-2026-0398", status: { domain: "booking", key: "confirmed" } },
  { id: "pay", kind: "payment", title: "Final payment · Aarav Singh", start: "2026-09-29", amount: 45000, status: { domain: "payment", key: "due" } },
  { id: "later", kind: "meeting", title: "Rate card review", start: "2026-10-20", startTime: "11:00" },
];

describe("Agenda", () => {
  it("groups by day with headings and list semantics; overdue first", () => {
    render(<Agenda events={EVENTS} today={TODAY} range={{ days: 7 }} />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Overdue", "Today·Sun, 27 Sep", "Tomorrow·Mon, 28 Sep", "Tue, 29 Sep"]);
    const today = screen.getByRole("region", { name: /Today/ });
    expect(within(today).getAllByRole("listitem")).toHaveLength(1);
    // Out of range events are not listed.
    expect(screen.queryByText("Rate card review")).not.toBeInTheDocument();
    expect(screen.getByText("7 days late")).toBeInTheDocument();
    expect(screen.getByText("End of schedule · 27 Sep – 3 Oct 2026")).toBeInTheDocument();
  });

  it("filters by kind chips with counts, and offers Show all types when nothing matches", async () => {
    const user = userEvent.setup();
    const onKindsChange = vi.fn();
    render(<Agenda events={EVENTS} today={TODAY} range={{ days: 7 }} onKindsChange={onKindsChange} filterKinds={["departure", "payment", "task"]} />);
    const group = screen.getByRole("group", { name: "Event types" });
    const payments = within(group).getByRole("button", { name: /Payments due/ });
    expect(payments).toHaveTextContent("2");
    expect(within(group).getByRole("button", { name: /All/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(payments);
    expect(onKindsChange).toHaveBeenLastCalledWith(["payment"]);
    expect(payments).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Aarav Singh · Munnar")).not.toBeInTheDocument();
    expect(screen.getByText("Final payment · Aarav Singh")).toBeInTheDocument();

    await user.click(payments);
    await user.click(within(group).getByRole("button", { name: /Tasks/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Nothing of these types in this period");
    await user.click(screen.getByRole("button", { name: "Show all types" }));
    expect(onKindsChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByText("Aarav Singh · Munnar")).toBeInTheDocument();
  });

  it("opens events and keeps row actions separate", async () => {
    const user = userEvent.setup();
    const onEventOpen = vi.fn();
    const onAction = vi.fn();
    render(
      <Agenda
        events={EVENTS}
        today={TODAY}
        range={{ days: 7 }}
        onEventOpen={onEventOpen}
        renderEventActions={(e) => (
          <button type="button" onClick={() => onAction(e.id)}>
            {`Act on ${e.id}`}
          </button>
        )}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Departure: Aarav Singh · Munnar, Departs, Confirmed/ }));
    expect(onEventOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "dep" }));
    await user.click(screen.getByRole("button", { name: "Act on pay" }));
    expect(onAction).toHaveBeenCalledWith("pay");
    expect(onEventOpen).toHaveBeenCalledTimes(1);
  });

  it("shows loading, first-use and empty-range states", () => {
    const { rerender } = render(<Agenda events={EVENTS} today={TODAY} loading />);
    expect(screen.getByRole("region", { name: "Agenda" })).toHaveAttribute("aria-busy", "true");
    rerender(<Agenda events={[]} today={TODAY} />);
    expect(screen.getByText("Nothing scheduled yet")).toBeInTheDocument();
    rerender(<Agenda events={[EVENTS[4]!]} today={TODAY} range={{ days: 7 }} />);
    expect(screen.getByText("Nothing scheduled in this period")).toBeInTheDocument();
  });

  it("shows day markers in the heading row", () => {
    render(<Agenda events={EVENTS} today={TODAY} range={{ days: 7 }} markers={[{ start: "2026-09-28", label: "Gandhi Jayanti eve", kind: "holiday" }]} />);
    const tomorrow = screen.getByRole("region", { name: /Tomorrow/ });
    expect(within(tomorrow).getByText("Gandhi Jayanti eve")).toBeInTheDocument();
  });
});
