import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PageHeader, RecordHeader, KpiStrip } from "../content";
import { DashboardPageTemplate } from "./DashboardPageTemplate/DashboardPageTemplate";
import { FormPageTemplate } from "./FormPageTemplate/FormPageTemplate";
import { ListPageTemplate } from "./ListPageTemplate/ListPageTemplate";
import { RecordOverviewLayout } from "./RecordOverviewLayout/RecordOverviewLayout";
import { RecordPageTemplate } from "./RecordPageTemplate/RecordPageTemplate";
import { SettingsPageTemplate } from "./SettingsPageTemplate/SettingsPageTemplate";

const regions = (root: Element) =>
  Array.from(root.querySelectorAll("[data-region]")).map((node) => node.getAttribute("data-region"));

describe("ListPageTemplate", () => {
  it("keeps pagination and bulk actions in natural page flow only when requested", () => {
    const { container, rerender } = render(<ListPageTemplate scroll="page" header={<PageHeader title="Invoices" />} table={<div>Invoice rows</div>} bulkBar={<div>2 selected</div>} footer={<div>Next page</div>} />);
    const root = container.querySelector("[data-template='list']")!;
    expect(root).toHaveClass("pt-list-page--page");
    expect(regions(root)).toEqual(["header", "table", "bulk-bar", "footer"]);
    expect(screen.getByText("Next page")).toBeInTheDocument();
    rerender(<ListPageTemplate header={<PageHeader title="Invoices" />} table={<div>Invoice rows</div>} />);
    expect(root).not.toHaveClass("pt-list-page--page");
  });

  it("renders regions in order with the bulk bar docked above the footer", () => {
    const { container } = render(
      <ListPageTemplate
        header={<PageHeader title="Vendors" />}
        banner={<div>Saved</div>}
        tabs={<div>Tabs</div>}
        toolbar={<div>Toolbar</div>}
        table={<div>Table</div>}
        bulkBar={<div>2 selected</div>}
        footer={<div>Showing 1–12 of 12 vendors</div>}
      />,
    );
    const root = container.querySelector("[data-template='list']")!;
    expect(regions(root)).toEqual(["header", "banner", "tabs", "toolbar", "table", "bulk-bar", "footer"]);
    const dock = root.querySelector(".pt-list-page__dock")!;
    expect(dock.children).toHaveLength(2);
    expect(root).not.toHaveClass("pt-list-page--undocked");
  });

  it("renders a second tab row (subTabs) between tabs and toolbar", () => {
    const { container } = render(
      <ListPageTemplate
        header={<PageHeader title="Vendors" />}
        tabs={<div>Vendors · Services</div>}
        subTabs={<div>All services · Accommodation</div>}
        toolbar={<div>Toolbar</div>}
        table={<div>Table</div>}
      />,
    );
    const root = container.querySelector("[data-template='list']")!;
    expect(regions(root)).toEqual(["header", "tabs", "sub-tabs", "toolbar", "table"]);
    expect(root.querySelector("[data-region='sub-tabs']")).not.toHaveClass("pt-list-page__sub-tabs--first");
  });

  it("omits optional regions and the dock", () => {
    const { container } = render(<ListPageTemplate header={<PageHeader title="Vendors" />} table={<div>Table</div>} />);
    const root = container.querySelector("[data-template='list']")!;
    expect(regions(root)).toEqual(["header", "table"]);
    expect(root.querySelector(".pt-list-page__dock")).toBeNull();
    expect(root).toHaveClass("pt-list-page--undocked");
  });
});

describe("RecordPageTemplate + RecordOverviewLayout", () => {
  it("orders header, tabs and a labelled content section; overview has summary, main and rail", () => {
    const { container } = render(
      <RecordPageTemplate header={<RecordHeader title="Trailmakers Experiences" />} tabs={<div>Tabs</div>} contentLabel="Overview">
        <RecordOverviewLayout
          summary={<KpiStrip items={[{ label: "Recent activity", value: 6, href: "/vendors/v1?tab=activity" }]} />}
          main={<div>Profile</div>}
          rail={<div>Contacts</div>}
        />
      </RecordPageTemplate>,
    );
    const root = container.querySelector("[data-template='record']")!;
    expect(regions(root)).toEqual(["header", "tabs", "content", "summary", "main", "rail"]);
    expect(screen.getByRole("region", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("complementary")).toHaveTextContent("Contacts");
  });
});

describe("FormPageTemplate", () => {
  it("renders header, sections and footer and submits through the form", async () => {
    const onSubmit = vi.fn();
    const { container } = render(
      <FormPageTemplate
        header={<PageHeader title="Add vendor" />}
        footer={<button type="submit">Create draft vendor</button>}
        onSubmit={onSubmit}
        formLabel="Add vendor"
      >
        <div>Identity</div>
      </FormPageTemplate>,
    );
    expect(regions(container.querySelector("[data-template='form']")!)).toEqual(["header", "sections", "footer"]);
    await userEvent.click(screen.getByRole("button", { name: "Create draft vendor" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("form", { name: "Add vendor" })).toBeInTheDocument();
  });
});

describe("SettingsPageTemplate", () => {
  it("marks the active section and navigates", async () => {
    const onNavigate = vi.fn();
    render(
      <SettingsPageTemplate
        header={<PageHeader title="Settings" />}
        nav={[
          { id: "organization", label: "Organization", icon: "building", description: "Identity and defaults" },
          { id: "team", label: "Team & permissions", icon: "team" },
        ]}
        activeId="organization"
        onNavigate={onNavigate}
      >
        <div>Organization settings</div>
      </SettingsPageTemplate>,
    );
    expect(screen.getByRole("navigation", { name: "Settings sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Organization/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("region", { name: "Organization" })).toHaveTextContent("Organization settings");
    await userEvent.click(screen.getByRole("button", { name: /Team & permissions/ }));
    expect(onNavigate).toHaveBeenCalledWith("team");
  });
});

describe("DashboardPageTemplate", () => {
  it("renders header, kpis, main and rail in order", () => {
    const { container } = render(
      <DashboardPageTemplate header={<PageHeader title="Home" />} kpis={<div>KPIs</div>} main={<div>Main</div>} rail={<div>Rail</div>} />,
    );
    expect(regions(container.querySelector("[data-template='dashboard']")!)).toEqual(["header", "kpis", "main", "rail"]);
  });
});

describe("FormPageTemplate banner", () => {
  it("places the banner between the header band and the sections", () => {
    const { container } = render(
      <FormPageTemplate header={<PageHeader title="New vendor" />} banner={<div role="status">Draft restored</div>} footer={<div>Footer</div>}>
        <div>Identity</div>
      </FormPageTemplate>,
    );
    expect(regions(container.querySelector("[data-template='form']")!)).toEqual(["header", "banner", "sections", "footer"]);
    expect(screen.getByRole("status")).toHaveTextContent("Draft restored");
  });
});
