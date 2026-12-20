import { render, screen } from "@testing-library/react";
import { Sparkline, sparklineSummary } from "./Sparkline";

describe("Sparkline", () => {
  it("is a non-focusable image named by label + first → last summary", () => {
    render(<Sparkline data={[3_800_000, 4_100_000, 5_300_000]} label="Revenue, last 3 months" valueFormat="money" />);
    const img = screen.getByRole("img", { name: "Revenue, last 3 months: ₹38,00,000 to ₹53,00,000, up 39%" });
    expect(img).toHaveAttribute("tabindex", "-1");
  });

  it("summarises gaps, flat and single values", () => {
    expect(sparklineSummary([null, 10, null, 10], "number")).toBe("10 to 10, flat");
    expect(sparklineSummary([7], "number")).toBe("7");
    expect(sparklineSummary([], "number")).toBe("no data");
  });

  it("uses the tone token for the line", () => {
    const { container } = render(<Sparkline data={[1, 2, 3]} label="Overdue" tone="danger" size="sm" />);
    expect(container.querySelector(".pt-sparkline--sm")).toBeInTheDocument();
    expect([...container.querySelectorAll("path[stroke]")].map((p) => p.getAttribute("stroke"))).toContain("var(--pt-color-status-danger-text)");
  });

  it("maskValues replaces the spoken amounts and percentage with \"values hidden\"", () => {
    render(<Sparkline data={[3_800_000, 4_100_000, 5_300_000]} label="Revenue, last 3 months" valueFormat="money" maskValues />);
    expect(screen.getByRole("img", { name: "Revenue, last 3 months: values hidden" })).toBeInTheDocument();
  });
});
