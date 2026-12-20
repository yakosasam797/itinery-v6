import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ActivityTimeline } from "./ActivityTimeline";

describe("ActivityTimeline", () => {
  it("renders time in IST with the date only in section headings, title, context and actor without a latest-event halo", () => {
    const { container } = render(
      <ActivityTimeline
        items={[
          { id: "a", at: "2026-09-17T09:50:00Z", title: "Coverage reviewed", description: "Services · Activities", icon: "briefcase", actor: { name: "Priya Nair", subtitle: "Staff member" } },
          { id: "b", at: "2026-09-11T05:15:00Z", title: "Base location confirmed" },
        ]}
      />,
    );
    const first = screen.getAllByRole("listitem")[0]!;
    expect(first).not.toHaveTextContent("17 Sep");
    expect(screen.getByText("17 Sep 2026")).toBeInTheDocument();
    expect(first).toHaveTextContent("15:20");
    expect(first).toHaveTextContent("Coverage reviewed");
    expect(first).toHaveTextContent("Priya Nair");
    expect(first.querySelector("time")).toHaveAttribute("datetime", "2026-09-17T09:50:00Z");
    expect(container.querySelectorAll("[data-latest]")).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "17 Sep 2026" })).toBeInTheDocument();
  });

  it("groups by day and shows an empty message", () => {
    const { rerender } = render(
      <ActivityTimeline
        groupByDay
        items={[
          { id: "a", at: "2026-09-17T09:50:00Z", title: "One" },
          { id: "b", at: "2026-09-17T04:00:00Z", title: "Two" },
          { id: "c", at: "2026-09-11T05:15:00Z", title: "Three" },
        ]}
      />,
    );
    expect(screen.getByText("17 Sep 2026")).toBeInTheDocument();
    expect(screen.getByText("11 Sep 2026")).toBeInTheDocument();
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(screen.getAllByRole("listitem").every((row) => row.querySelector(".pt-activity-timeline__date") === null)).toBe(true);
    rerender(<ActivityTimeline items={[]} emptyText="No activity yet" />);
    expect(screen.getByText("No activity yet")).toBeInTheDocument();
  });
  it("uses explicit marker semantics rather than deriving a success colour from the title", () => {
    const { container } = render(<ActivityTimeline items={[
      { id: "a", at: "2026-10-08T09:00:00+05:30", title: "Booking accepted" },
      { id: "b", at: "2026-10-08T10:00:00+05:30", title: "Review completed", markerTone: "success" },
    ]} />);
    const markers = container.querySelectorAll(".pt-activity-timeline__marker");
    expect(markers[0]).toHaveAttribute("data-tone", "default");
    expect(markers[1]).toHaveAttribute("data-tone", "success");
    expect(screen.getByRole("list", { name: "8 Oct 2026" })).toBeInTheDocument();
  });
  it("preserves full event and actor text, inline links, and ungrouped date/time semantics", () => {
    render(<ActivityTimeline groupByDay={false} items={[{
      id: "a", at: "2026-09-17T09:50:00Z", title: "Coverage reviewed for a long family itinerary and every confirmed activity",
      description: <a href="/bookings/BK-2026-0398">Open the complete booking itinerary</a>,
      actor: { name: "Anjali Menon and the extended operations team", subtitle: "Customer travel coordination" },
    }]} />);
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Coverage reviewed for a long family itinerary and every confirmed activity");
    expect(row).toHaveTextContent("Anjali Menon and the extended operations team");
    expect(row).toHaveTextContent("Customer travel coordination");
    expect(screen.getByRole("link", { name: "Open the complete booking itinerary" })).toHaveAttribute("href", "/bookings/BK-2026-0398");
    expect(row.querySelector("time")).toHaveAttribute("datetime", "2026-09-17T09:50:00Z");
    expect(row.querySelector("time")).toHaveTextContent("17 Sep15:20");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("keeps time, marker, event/context and actor as independent cells, including absent actors", () => {
    render(<ActivityTimeline items={[
      { id: "a", at: "2026-10-08T09:00:00+05:30", title: "Proposal sent", description: "Shared with the family's primary contact", actor: { name: "Anjali Menon", subtitle: "Sales" } },
      { id: "b", at: "2026-10-08T10:00:00+05:30", title: "Booking accepted", markerTone: "success" },
    ]} />);
    const rows = screen.getAllByRole("listitem");
    const [when, marker, event, actor] = Array.from(rows[0]!.children);
    expect(when).toHaveTextContent("09:00");
    expect(when!.tagName).toBe("TIME");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(event).toHaveTextContent("Proposal sent");
    expect(event).toHaveTextContent("Shared with the family's primary contact");
    expect(event).not.toHaveTextContent("Anjali Menon");
    expect(actor).toHaveTextContent("Anjali Menon");
    expect(actor).toHaveTextContent("Sales");
    expect(actor!.querySelector(".pt-avatar")).toHaveAttribute("aria-hidden", "true");
    expect(actor!.querySelector(".pt-avatar__initials")).toHaveTextContent("AM");
    expect(rows[1]!.children).toHaveLength(4);
    expect(rows[1]!.lastElementChild).toBeEmptyDOMElement();
    expect(within(rows[0]!).queryByRole("img")).not.toBeInTheDocument();
  });

  it("groups on workspace-local midnight and updates accessible day labels when an instant changes", () => {
    const { rerender, container } = render(<ActivityTimeline items={[
      { id: "a", at: "2026-10-08T18:30:00Z", title: "After midnight" },
      { id: "b", at: "2026-10-08T18:29:00Z", title: "Before midnight" },
    ]} />);
    expect(within(screen.getByRole("list", { name: "9 Oct 2026" })).getByText("00:00")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "8 Oct 2026" })).getByText("23:59")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map(row => row.querySelector(".pt-activity-timeline__title")!.textContent)).toEqual(["After midnight", "Before midnight"]);
    const ids = Array.from(container.querySelectorAll("h3")).map(heading => heading.id);
    expect(new Set(ids).size).toBe(2);
    rerender(<ActivityTimeline items={[
      { id: "a", at: "2026-10-09T18:30:00Z", title: "After midnight" },
      { id: "b", at: "2026-10-09T18:31:00Z", title: "Before midnight" },
    ]} />);
    expect(screen.getAllByRole("list")).toHaveLength(1);
    expect(screen.getByRole("list", { name: "10 Oct 2026" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "8 Oct 2026" })).not.toBeInTheDocument();
  });

  it("formats numeric local headings and ungrouped dates without changing instants", () => {
    const formatDate = (_: string, style: "date" | "dayMonth") => style === "date" ? "09/10/2026" : "09/10";
    const items = [{ id: "a", at: "2026-10-08T18:30:00Z", title: "After local midnight" }];
    const { rerender } = render(<ActivityTimeline items={items} formatDate={formatDate} />);
    expect(screen.getByRole("list", { name: "09/10/2026" })).toHaveTextContent("00:00");
    rerender(<ActivityTimeline items={items} formatDate={formatDate} groupByDay={false} />);
    expect(screen.getByRole("listitem").querySelector("time")).toHaveTextContent("09/1000:00");
    expect(screen.getByRole("listitem").querySelector("time")).toHaveAttribute("datetime", items[0]!.at);
  });

  it("keeps different local days separate when custom labels collide", () => {
    render(<ActivityTimeline formatDate={() => "A day"} items={[
      { id: "a", at: "2026-10-08T18:30:00Z", title: "Today" },
      { id: "b", at: "2026-10-08T18:29:00Z", title: "Yesterday" },
    ]} />);
    expect(screen.getAllByRole("list", { name: "A day" })).toHaveLength(2);
    expect(screen.getAllByRole("heading", { name: "A day" })).toHaveLength(2);
  });

  it("uses default validated date copy when a custom formatter throws", () => {
    render(<ActivityTimeline formatDate={() => { throw new Error("Copy unavailable"); }} items={[
      { id: "a", at: "2026-10-08T18:30:00Z", title: "Fallback" },
    ]} />);
    expect(screen.getByRole("list", { name: "9 Oct 2026" })).toHaveTextContent("00:00");
  });

});
