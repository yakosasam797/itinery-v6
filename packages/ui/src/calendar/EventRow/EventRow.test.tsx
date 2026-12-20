import { render, screen } from "@testing-library/react";
import { EventRow } from "./EventRow";

describe("EventRow", () => {
  it("renders time, meta, status, amount and owner", () => {
    render(
      <EventRow
        today="2026-09-27"
        event={{
          id: "d",
          kind: "departure",
          title: "Aarav Singh · Munnar",
          start: "2026-09-29",
          end: "2026-10-03",
          meta: "Munnar, Kerala · 3 pax",
          code: "BK-2026-0398",
          status: { domain: "booking", key: "confirmed" },
          owner: { name: "Priya Nair" },
        }}
      />,
    );
    expect(screen.getByText("Departs")).toBeInTheDocument();
    expect(screen.getByText("5 days")).toBeInTheDocument();
    expect(screen.getByText("BK-2026-0398")).toBeInTheDocument();
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Priya Nair" })).toBeInTheDocument();
  });

  it("shows lateness and danger money for overdue payments", () => {
    const { container } = render(
      <EventRow
        today="2026-09-27"
        context="overdue"
        onOpen={() => undefined}
        event={{ id: "p", kind: "payment", title: "Balance · Deccan Tours", start: "2026-09-26", amount: 64000 }}
      />,
    );
    expect(screen.getByText("26 Sep")).toBeInTheDocument();
    expect(screen.getByText("1 day late")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("data-tone", "danger");
    expect(screen.getByRole("button", { name: "Payment due: Balance · Deccan Tours, 26 Sep 2026, 1 day late, ₹64,000" })).toBeInTheDocument();
  });

  it("renders a link when the event has an href", () => {
    render(<EventRow today="2026-09-27" event={{ id: "m", kind: "meeting", title: "Ops stand-up", start: "2026-09-28", startTime: "09:30", endTime: "10:00", href: "/meetings/m" }} />);
    expect(screen.getByRole("link", { name: /Meeting: Ops stand-up, 09:30–10:00/ })).toHaveAttribute("href", "/meetings/m");
  });
  it("shows a single accurate time for a timed event without an end time", () => {
    const { container } = render(<EventRow today="2026-09-28" event={{ id: "f", kind: "follow-up", title: "Send options", start: "2026-09-28", startTime: "16:00" }} />);
    expect(container.querySelector(".pt-event-row__time")).toHaveTextContent(/^16:00$/);
    expect(screen.queryByText("Any time")).not.toBeInTheDocument();
  });
  it("shows the complete time range rather than an unrelated all-day label", () => {
    const { container } = render(<EventRow today="2026-09-28" event={{ id: "m", kind: "meeting", title: "Sales huddle", start: "2026-09-28", startTime: "10:30", endTime: "11:00" }} />);
    expect(container.querySelector(".pt-event-row__time")).toHaveTextContent(/^10:30–11:00$/);
  });

});
