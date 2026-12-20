import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../../primitives";
import { Checklist } from "./Checklist";
import { Steps } from "../Steps/Steps";
import { KpiStrip } from "../KpiStrip/KpiStrip";
import { Panel } from "../Panel/Panel";

describe("Checklist", () => {
  it("shows progress and actions only for open items", () => {
    render(
      <Checklist
        title="Finish setup"
        items={[
          { id: "profile", label: "Complete vendor profile", done: true, action: <Button>Edit vendor</Button> },
          { id: "service", label: "Add a service", done: false, action: <Button>Open</Button> },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: "Finish setup" })).toBeInTheDocument();
    expect(screen.getByText("1 of 2 done")).toBeInTheDocument();
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuetext", "1 of 2 done");
    expect(screen.getByRole("img", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "To do" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit vendor" })).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();
  });

  it("puts the count in the header row, the meter under it, and frames itself unless framed={false}", () => {
    const items = [{ id: "a", label: "Add a service", done: false }];
    const { container, rerender } = render(<Checklist title="Finish setup" items={items} />);
    const root = container.querySelector(".pt-checklist")!;
    expect(root).toHaveClass("pt-checklist--framed");
    const head = root.querySelector(".pt-checklist__head")!;
    expect(head.querySelector(".pt-checklist__count")).toHaveTextContent("0 of 1 done");
    expect(head.nextElementSibling).toHaveClass("pt-checklist__meter");
    rerender(<Checklist title="Finish setup" items={items} framed={false} />);
    expect(container.querySelector(".pt-checklist")).not.toHaveClass("pt-checklist--framed");
  });
});

describe("Steps", () => {
  it("renders an ordered list with step numbers for assistive tech", () => {
    render(<Steps steps={[{ title: "Download a sample template" }, { title: "Upload the completed file", description: "XLSX or CSV" }]} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent("Step 2: Upload the completed file");
  });
});

describe("KpiStrip", () => {
  it("formats numbers in mono and applies tones", () => {
    const { container } = render(
      <KpiStrip
        title="Operating history"
        items={[
          { href: "/vendors?tab=activity", label: "Recent activity", value: 12345, icon: "clock" },
          { href: "/finance?status=overdue", label: "Overdue", value: "₹30,000", tone: "danger" },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: "Operating history" })).toBeInTheDocument();
    expect(screen.getByText("12,345")).toHaveClass("pt-kpi-strip__value--mono");
    expect(screen.getByText("₹30,000")).toHaveAttribute("data-tone", "danger");
    expect(container.querySelectorAll(".pt-kpi-strip__icon")).toHaveLength(1);
  });
});

describe("Panel", () => {
  it("names the section by its title and renders meta, actions and footer", () => {
    render(
      <Panel title="Vendor contacts" meta="3 contacts" actions={<Button>Add</Button>} footer={<span>Footer</span>} padding="none">
        <p>Body</p>
      </Panel>,
    );
    expect(screen.getByRole("region", { name: "Vendor contacts" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Vendor contacts" })).toBeInTheDocument();
    expect(screen.getByText("3 contacts")).toBeInTheDocument();
    expect(screen.getByText("Footer")).toBeInTheDocument();
  });
});
