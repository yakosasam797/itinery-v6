import { render, screen } from "@testing-library/react";
import { AgendaSummary } from "./AgendaSummary";

describe("AgendaSummary", () => {
  it("names today's events as Today and later events with their next date", () => {
    render(<AgendaSummary today="2026-09-28" events={[
      { id: "r", kind: "return", title: "Trip returns", start: "2026-09-28" },
      { id: "d", kind: "departure", title: "Trip departs", start: "2026-09-29" },
      { id: "p", kind: "payment", title: "Instalment", start: "2026-09-28", amount: 1200 },
    ]} />);
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Next: Tue, 29 Sep")).toBeInTheDocument();
    expect(screen.getByText("1 payment · Today")).toBeInTheDocument();
    expect(screen.queryByText(/Next today/i)).not.toBeInTheDocument();
  });
});
