import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../primitives";
import { resetDevWarnings } from "../shared/dev";
import { PageHeader } from "./PageHeader";

describe("PageHeader", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetDevWarnings();
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it("renders one h1, the count, actions and at most one description line", () => {
    const { container } = render(
      <PageHeader
        title="Vendors"
        count={1234}
        description="Suppliers you book services from."
        actions={
          <>
            <Button variant="brand" leadingIcon="import">Import</Button>
            <Button variant="primary" leadingIcon="plus">Add vendor</Button>
          </>
        }
      />,
    );
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Vendors" })).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Add vendor" })).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalled();
  });

  it("keeps reading order title → description → actions so phones never split title and description", () => {
    const { container } = render(
      <PageHeader title="Home" description="27 Sep 2026 · 4 departures this week" actions={<Button variant="primary">New query</Button>} />,
    );
    const children = Array.from(container.querySelector(".pt-page-header")!.children).map((node) => node.className);
    expect(children).toEqual(["pt-page-header__heading", "pt-page-header__description", "pt-page-header__actions"]);
  });

  it("renders only the title row without a description", () => {
    const { container } = render(<PageHeader title="Bookings" />);
    expect(container.querySelector(".pt-page-header__description")).toBeNull();
    expect(container.querySelectorAll(".pt-page-header > *")).toHaveLength(1);
  });

  it("warns in development when there is more than one primary action", () => {
    render(
      <PageHeader
        title="Vendors"
        actions={
          <>
            <Button variant="primary">Import</Button>
            <Button variant="primary">Add vendor</Button>
          </>
        }
      />,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("2 primary buttons"));
  });

  it("warns in development when there are more than three actions", () => {
    render(
      <PageHeader
        title="Vendors"
        actions={[
          <Button key="a">Export</Button>,
          <Button key="b">Import</Button>,
          <Button key="c">Archive</Button>,
          <Button key="d" variant="primary">Add vendor</Button>,
        ]}
      />,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("4 actions"));
  });

  it("greeting variant: centred h1 with a generated date caption above and a quick-actions group", () => {
    const { container } = render(
      <PageHeader
        variant="greeting"
        title="Good morning, Asha"
        date="2026-10-05T10:30:00+05:30"
        actions={
          <>
            <Button size="md">New customer</Button>
            <Button size="md" variant="primary">
              New query
            </Button>
          </>
        }
      />,
    );
    const header = container.querySelector("header")!;
    expect(header).toHaveClass("pt-page-header--greeting");
    expect(screen.getByRole("heading", { level: 1, name: "Good morning, Asha" })).toBeInTheDocument();
    const caption = container.querySelector(".pt-page-header__date")!;
    expect(caption.textContent).toBe("Monday 5 October · 10:30");
    expect(caption.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("group", { name: "Quick actions" }).querySelectorAll("button")).toHaveLength(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it("greeting caption for a civil date has no time", () => {
    const { container } = render(<PageHeader variant="greeting" title="Good afternoon, Ravi" date="2026-10-06" />);
    expect(container.querySelector(".pt-page-header__date")!.textContent).toBe("Tuesday 6 October");
  });
});

