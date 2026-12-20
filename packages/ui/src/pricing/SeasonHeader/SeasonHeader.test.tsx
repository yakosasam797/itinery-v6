import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeasonHeader, SeasonLegend, describeBlackouts } from "./SeasonHeader";

describe("SeasonHeader", () => {
  it("shows the name, compact range chips and a blackout count with full dates for screen readers", () => {
    render(
      <SeasonHeader
        name="High"
        tone="high"
        ranges={[{ from: "2026-10-01", to: "2026-12-19" }, { from: "2027-01-06", to: "2027-03-31" }]}
        blackouts={[{ from: "2026-11-14", to: "2026-11-14", reason: "Diwali" }]}
      />,
    );
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("1 Oct – 19 Dec")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("1 Oct – 19 Dec 2026")).toHaveClass("pt-visually-hidden");
    expect(screen.getByText("1 blackout")).toBeInTheDocument();
    expect(screen.getByText(/Blackout: 14 Nov 2026 \(Diwali\)/)).toBeInTheDocument();
  });

  it("renders only the name for seasons without dates", () => {
    const { container } = render(<SeasonHeader name="All year" />);
    expect(container.querySelector(".pt-season-header__meta")).toBeNull();
  });

  it("describes several blackouts", () => {
    expect(describeBlackouts([{ from: "2026-08-08", to: "2026-08-08", reason: "Boat race" }, { from: "2026-12-31", to: "2027-01-01" }])).toMatch(
      /^Blackout: 8 Aug 2026 \(Boat race\); 31 Dec 2026\s–\s1 Jan 2027$/,
    );
    expect(describeBlackouts([])).toBe("");
  });
});

describe("SeasonLegend", () => {
  it("lists every season with ranges, nights, rule and blackouts", () => {
    render(
      <SeasonLegend
        seasons={[
          { id: "peak", name: "Peak", tone: "peak", note: "Overrides High", ranges: [{ from: "2026-12-20", to: "2027-01-05" }], blackouts: [{ from: "2026-12-31", to: "2027-01-01", reason: "New Year" }] },
          { id: "monsoon", name: "Monsoon", tone: "low", ranges: [{ from: "2026-06-01", to: "2026-09-30" }] },
        ]}
      />,
    );
    const list = screen.getByRole("list", { name: "Seasons" });
    expect(list.children).toHaveLength(2);
    expect(screen.getByText("17 nights")).toBeInTheDocument();
    expect(screen.getByText("122 nights")).toBeInTheDocument();
    expect(screen.getByText(/Overrides High/)).toBeInTheDocument();
    expect(screen.getByText(/Blackout 31 Dec – 1 Jan · New Year/)).toBeInTheDocument();
  });
});
